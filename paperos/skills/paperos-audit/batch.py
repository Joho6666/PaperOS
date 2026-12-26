import sys, json, argparse, re, hashlib, tempfile, os
from pathlib import Path
from zipfile import ZipFile
import xml.etree.ElementTree as et
from check import check
from proposal import inspect_proposal
from slides_review import review_slides

EXT = {'WORD': 'docx', 'PPT': 'pptx', 'PDF': 'pdf', 'EXCEL': 'xlsx'}
REF_HEADING_RE = re.compile(r'^(?:(?:[一二三四五六七八九十]+、|\d+(?:\.\d+)*\s*)?参考文献(?:目录)?|References|REFERENCES)$')
MATH_CTX_RE = re.compile(r'(?:[∈∉=<>≤≥⊂⊆]|区间|范围|取值|属于|interval|range)\s*$', re.I)
CHAPTER_CN_MAP = {'一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10}


def infer_audit_mode(job):
    explicit = str(job.get('audit_mode') or '').strip().lower()
    if explicit in ('proposal', 'thesis', 'translation', 'report'):
        return explicit
    label = f"{job.get('type', '')} {job.get('title', '')}"
    if any(k in label for k in ('外文翻译', '文献翻译', '外文译文', '译文原文')):
        return 'translation'
    if '开题' in label or job.get('proposal_rules'):
        return 'proposal'
    if any(k in label for k in ('毕业论文', '学位论文', '本科论文', '硕士论文', '博士论文')) and '任务书' not in label:
        return 'thesis'
    return 'report'


def _is_math_interval(text, match):
    group = match.group(1)
    tokens = [t.strip() for t in re.split(r'[,，]', group) if t.strip()]
    # Academic reference numbers start at 1; intervals starting with or containing 0 (e.g. [0, 1]) are mathematical.
    for tok in tokens:
        if re.fullmatch(r'0+(?:\s*[-–]\s*\d+)?', tok) or re.fullmatch(r'\d+\s*[-–]\s*0+', tok):
            return True
    before = text[max(0, match.start() - 16):match.start()]
    if len(tokens) == 2 and all(re.fullmatch(r'\d{1,5}', t) for t in tokens) and MATH_CTX_RE.search(before):
        return True
    return False


def _extract_used_citations(body_lines):
    used = set()
    for text in body_lines:
        for m in re.finditer(r'\[([0-9,，\s–-]+)\]', text):
            if _is_math_interval(text, m):
                continue
            for token in re.split(r'[,，]', m.group(1)):
                r = re.fullmatch(r'\s*(\d{1,5})(?:\s*[-–]\s*(\d{1,5}))?\s*', token)
                if not r:
                    continue
                left = int(r[1])
                right = int(r[2] or r[1])
                if left == 0 or right == 0:
                    continue
                if right < left or right - left > 500:
                    return None, f'异常引用范围 {token}'
                used.update(range(left, right + 1))
    return used, None


def _audit_ref_segment(body_lines, ref_lines, prefix=''):
    refs = []
    for line in ref_lines:
        m = re.match(r'^\[(\d+)\]', line)
        if m:
            refs.append(int(m[1]))
    if not refs:
        return []
    used, err = _extract_used_citations(body_lines)
    if err:
        return [prefix + err]
    flags = []
    if len(set(refs)) != len(refs):
        flags.append(prefix + '重复参考文献编号')
    if used - set(refs):
        flags.append(prefix + '有引文无条目 ' + str(sorted(used - set(refs))))
    if set(refs) - used:
        flags.append(prefix + '有条目未引用 ' + str(sorted(set(refs) - used)))
    return flags


def _collect_ref_block_end(lines, start_idx, stop_idx):
    end = start_idx + 1
    seen_ref = False
    for i in range(start_idx + 1, stop_idx):
        line = lines[i]
        if not line:
            continue
        if re.match(r'^\[(\d+)\]', line):
            seen_ref = True
            end = i + 1
        elif seen_ref and re.match(r'^(?:附件\s*[12一二]|外文原文|指导教师评语|致谢|附录|Appendix|Acknowledgement)', line, re.I):
            break
        elif seen_ref and REF_HEADING_RE.fullmatch(line):
            break
        elif seen_ref:
            end = i + 1
    return end


def references(p, mode='auto'):
    with ZipFile(p) as z:
        xml = et.fromstring(z.read('word/document.xml'))
    lines = [''.join(t.text or '' for t in x.iterfind('.//{*}t')).strip() for x in xml.iterfind('.//{*}p')]
    cuts = [i for i, x in enumerate(lines) if REF_HEADING_RE.fullmatch(x)]
    if not cuts:
        return []
    # Dual bibliography mode for combined translation + original paper deliverables.
    if len(cuts) >= 2 and (mode == 'translation' or any(re.match(r'^附件\s*2|^外文原文', l) for l in lines)):
        flags = []
        prev_end = 0
        for idx, cut in enumerate(cuts[:2]):
            next_limit = cuts[idx + 1] if idx + 1 < len(cuts) else len(lines)
            block_end = _collect_ref_block_end(lines, cut, next_limit)
            label = ('译文部分: ' if idx == 0 else '原文部分: ')
            flags.extend(_audit_ref_segment(lines[prev_end:cut], lines[cut + 1:block_end], prefix=label))
            prev_end = block_end
        return flags
    cut = cuts[0]
    return _audit_ref_segment(lines[:cut], lines[cut + 1:])


def scan_forbidden_terms(p, terms):
    if not terms:
        return []
    clean_terms = [str(t) for t in terms if str(t).strip()]
    if not clean_terms:
        return []
    with ZipFile(p) as z:
        parts = [n for n in z.namelist() if re.fullmatch(r'word/(?:document|header\d+|footer\d+)\.xml', n)]
        chunks = []
        for name in parts:
            root = et.fromstring(z.read(name))
            # Traversing all {*}t covers body paragraphs, tables, and wps:txbx graphic textboxes.
            chunks.append(''.join(t.text or '' for t in root.iterfind('.//{*}t')))
    joined = '\n'.join(chunks)
    hits = [term for term in clean_terms if term in joined]
    return [f'禁词或串题词残留: {", ".join(hits)}'] if hits else []


def _parse_chapter_num(text):
    m = re.match(r'^第\s*([一二三四五六七八九十\d]+)\s*章', text.strip())
    if not m:
        return None
    raw = m.group(1)
    if raw.isdigit():
        return int(raw)
    return CHAPTER_CN_MAP.get(raw)


def _para_text_with_tabs(p):
    out = []
    for el in p.iter():
        if el.tag.endswith('}t') and el.text:
            out.append(el.text)
        elif el.tag.endswith('}tab'):
            out.append('\t')
    return ''.join(out).strip()


def inspect_thesis_integrity(p, job):
    if job.get('stage_draft'):
        return []
    with ZipFile(p) as z:
        xml = et.fromstring(z.read('word/document.xml'))
    lines = [_para_text_with_tabs(x) for x in xml.iterfind('.//{*}p')]
    non_empty = [l for l in lines if l]
    flags = []
    toc_idx = next((i for i, l in enumerate(non_empty) if re.fullmatch(r'目\s*录', l)), None)
    if toc_idx is not None:
        toc_chapters = []
        body_start = None
        seen_first = False
        for i in range(toc_idx + 1, len(non_empty)):
            line = non_empty[i]
            ch = _parse_chapter_num(line)
            # In a TOC block, chapter lines typically end with a page number or appear before chapter 1 repeats in body.
            if ch is not None:
                has_page_tail = bool(re.search(r'(?:\t|\.{2,}|\s)\d+\s*$', line))
                if ch == 1 and seen_first and not has_page_tail:
                    body_start = i
                    break
                if ch == 1:
                    seen_first = True
                if has_page_tail or not seen_first or (toc_chapters and ch > max(toc_chapters)):
                    toc_chapters.append(ch)
                    continue
                body_start = i
                break
        if body_start is None:
            # Fallback: find last occurrence of chapter 1 if TOC had no explicit page numbers.
            ch1_positions = [i for i in range(toc_idx + 1, len(non_empty)) if _parse_chapter_num(non_empty[i]) == 1]
            if len(ch1_positions) >= 2:
                body_start = ch1_positions[1]
        if toc_chapters and body_start is not None:
            body_chapters = {
                _parse_chapter_num(l) for l in non_empty[body_start:]
                if _parse_chapter_num(l) is not None and not re.search(r'\.{2,}\s*\d+\s*$', l)
            }
            missing = sorted(set(toc_chapters) - body_chapters)
            if missing:
                flags.append('目录与正文不完整，缺失章节: ' + ', '.join(f'第{n}章' for n in missing))
    rules = job.get('thesis_rules') or {}
    body_ch_set = {_parse_chapter_num(l) for l in non_empty if _parse_chapter_num(l) is not None and not re.search(r'\.{2,}\s*\d+\s*$', l)}
    if rules.get('require_conclusion', len(body_ch_set) >= 3):
        if not any(re.match(r'^(?:第[一二三四五六七八九十\d]+章\s*)?(?:结论|结语|总结与展望|研究结论)', l) for l in non_empty):
            flags.append('完整论文缺少结论或结语章节')
    if rules.get('require_acknowledgement', False):
        if not any(re.fullmatch(r'致\s*谢', l) for l in non_empty):
            flags.append('完整论文缺少致谢')
    return flags


def audit(jobs, root):
    if not 1 <= len(jobs) <= 40 or len(set(j['id'] for j in jobs)) != len(jobs):
        raise ValueError('清单编号重复或数量不合规')
    results = []
    for job in jobs:
        key = job['id']
        errors = []
        files = []
        mode = infer_audit_mode(job)
        if not re.fullmatch(r'(0[1-9]|[1-3][0-9]|40)', key):
            raise ValueError('编号无效')
        folder = root / key
        if job.get('benchmark'):
            try:
                card = folder / '学位论文对照.json'
                if folder.is_symlink() or card.is_symlink() or card.stat().st_size > 4 * 1024**2:
                    raise ValueError()
                record = json.loads(card.read_text(encoding='utf8'))
                primary = record['main']
                if record['status'] != 'matched' or record['title'] != job['title'] or record['id'] != key:
                    raise ValueError()
                if not re.fullmatch('[0-9a-f]{64}', primary['sha256']) or not {'方法', '分析', '局限'} <= {p['kind'] for p in primary['parts']}:
                    raise ValueError()
                if primary['degree'] not in ('本科', '硕士') or not all(primary[k] for k in ['url', 'author', 'school', 'year', 'title']):
                    raise ValueError()
            except (OSError, ValueError, KeyError, TypeError):
                errors.append('学位论文对照缺失、未匹配或题目不符')
        for kind in dict.fromkeys(job['format'].upper().split('+')):
            try:
                ext = EXT[kind]
                paths = [p for p in folder.glob('*.' + ext) if not p.name.startswith(('~$', '.'))]
                if len(paths) != 1:
                    raise ValueError('缺少文件' if not paths else '存在多个版本，请将旧稿移入归档子目录')
                p = paths[0]
                if folder.is_symlink() or p.is_symlink() or not p.is_file():
                    raise ValueError('不是普通交付文件')
                info = check(p)
                info.update(path=str(p.relative_to(root)), sha256=hashlib.sha256(p.read_bytes()).hexdigest())
                files.append(info)
                if info.get('flags'):
                    errors.append(kind + ' ' + ', '.join(info['flags'][:6]))
                if kind == 'PPT' and job.get('ppt_review'):
                    errors.extend(review_slides(p, job, info))
                if kind == 'PPT' and job.get('slide_count') and info['parts'] != job['slide_count']:
                    errors.append('幻灯片页数不符')
                if kind == 'WORD':
                    errors.extend(references(p, mode=mode))
                    if job.get('forbidden_terms'):
                        errors.extend(scan_forbidden_terms(p, job['forbidden_terms']))
                    if mode == 'proposal':
                        errors.extend(inspect_proposal(p, job))
                    if mode == 'thesis' or job.get('check_toc_integrity'):
                        errors.extend(inspect_thesis_integrity(p, job))
                if kind == 'WORD' and info['chars'] < job.get('min_chars', 0):
                    errors.append('字数不足')
            except Exception as e:
                errors.append(kind + ' ' + str(e))
        results.append(dict(id=key, title=job['title'], audit_mode=mode, files=files, errors=errors, status='review' if errors else 'structure_ok'))
    return {'items': results, 'retry': [x['id'] for x in results if x['errors']]}


def write(root, report):
    with tempfile.NamedTemporaryFile('w', dir=root, encoding='utf8', delete=False) as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    os.replace(f.name, root / '结构验收.json')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('plan', type=Path)
    parser.add_argument('root', type=Path)
    args = parser.parse_args()
    report = audit(json.loads(args.plan.read_text(encoding='utf-8-sig')), args.root)
    write(args.root, report)
    print('检查', len(report['items']), '项，需复核', report['retry'])
    sys.exit(int(bool(report['retry'])))
