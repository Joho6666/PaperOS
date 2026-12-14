"""Read-only DOCX checks. Changes and unresolved checks exit 1."""
import argparse
from collections import Counter
import hashlib
import json
import re
from zipfile import ZipFile
from lxml import etree as ET

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
M = '{http://schemas.openxmlformats.org/officeDocument/2006/math}'


def xml(blob):
    return ET.fromstring(blob, ET.XMLParser(resolve_entities=False, no_network=True))


def visible(node):
    return ''.join(t.text or '' for t in node.iter(W+'t', M+'t'))


def snapshot(path):
    with ZipFile(path) as z:
        data = {}
        for name in sorted(z.namelist()):
            if re.fullmatch(r'word/(document|footnotes|endnotes|header\d+|footer\d+)\.xml', name):
                root = xml(z.read(name))
                data[name] = [visible(p) for p in root.iter(W+'p') if visible(p)]
                data[name+' 表格'] = [[[visible(c) for c in row.findall(W+'tc')]
                                        for row in tbl.findall(W+'tr')] for tbl in root.iter(W+'tbl')]
                for tag in ('drawing','pict','footnoteReference','endnoteReference'):
                    data[name+' '+tag] = [x.get(W+'id') for x in root.iter(W+tag)]
            if name.startswith(('word/media/', 'word/embeddings/')):
                data[name] = [hashlib.sha256(z.read(name)).hexdigest()]
        return data


def compare(before, after):
    a, b = snapshot(before), snapshot(after)
    changes = []
    for key in sorted(a.keys() | b.keys()):
        x, y = a.get(key, []), b.get(key, [])
        if x != y:
            first = next((i for i, pair in enumerate(zip(x,y)) if pair[0]!=pair[1]), min(len(x),len(y)))
            changes.append(f'{key} 第 {first+1} 项起有差异，数量 {len(x)} → {len(y)}')
    return changes


def fields(root, issues):
    stack = []
    for e in root.iter():
        if e.tag == W+'fldSimple':
            yield e.get(W+'instr',''), visible(e)
        elif e.tag == W+'fldChar':
            kind = e.get(W+'fldCharType')
            if kind == 'begin':
                stack.append(['','',False])
            elif not stack:
                issues.append('域缺少起点')
            elif kind == 'separate':
                stack[-1][2] = True
            elif kind == 'end':
                code, result, _ = stack.pop()
                yield code, result
        elif stack and e.tag == W+'instrText':
            stack[-1][0] += e.text or ''
        elif stack and e.tag == W+'t':
            for entry in stack:
                if entry[2]:
                    entry[1] += e.text or ''
    if stack:
        issues.append('域未闭合')


def audit(path, thesis=False, footnotes=False, dynamic=False):
    issues = []
    with ZipFile(path) as z:
        root = xml(z.read('word/document.xml'))
        settings = xml(z.read('word/settings.xml')) if 'word/settings.xml' in z.namelist() else ET.Element('empty')
        notes = xml(z.read('word/footnotes.xml')) if 'word/footnotes.xml' in z.namelist() else ET.Element('empty')
    starts = list(root.iter(W+'bookmarkStart'))
    ends = Counter(e.get(W+'id') for e in root.iter(W+'bookmarkEnd'))
    names = {x.get(W+'name'):x for x in starts}
    if len(names)!=len(starts) or Counter(x.get(W+'id') for x in starts)!=ends or any(v!=1 for v in ends.values()):
        issues.append('书签名称或 ID 重复，或起止不配对')
    refs = []
    for code, result in fields(root, issues):
        m = re.match(r'\s*(REF|PAGEREF|NOTEREF)\s+"?([^"\s\\]+)', code, re.I)
        if not m:
            continue
        name = m[2]
        if name not in names:
            issues.append('找不到书签 '+name)
        if not result.strip() or re.search(r'错误[!！]|Error!|未找到引用源', result, re.I):
            issues.append('域显示异常 '+name)
        if m[1].upper() == 'REF':
            refs.append((name,result.strip()))
    ids = [n.get(W+'id') for n in root.iter(W+'footnoteReference')]
    bodies = [n for n in notes.iter(W+'footnote') if n.get(W+'type','normal')=='normal' and n.get(W+'id') != '-1']
    if Counter(ids)!=Counter(n.get(W+'id') for n in bodies) or any(not visible(n).strip() for n in bodies):
        issues.append('脚注标记与内容不对应或脚注为空')
    if footnotes:
        if not ids:
            issues.append('未找到 Word 原生脚注')
        for section in list(root.iter(W+'sectPr')) or [root]:
            for tag, val in [('numRestart','eachPage'),('numFmt','decimalEnclosedCircle')]:
                key = W+'footnotePr/'+W+tag
                elem = section.find(key)
                if elem is None:
                    elem = settings.find(key)
                if elem is None or elem.get(W+'val') != val:
                    issues.append('需核查脚注设置 '+val)
    count = 0
    if thesis or dynamic:
        cited, nums, targets = [], [], {}
        inside = english = False
        for p in root.iter(W+'p'):
            line = visible(p).strip()
            if re.sub(r'\s','',line)=='参考文献':
                inside = True
                continue
            if inside:
                if re.match(r'^(致\s*谢|附\s*录|攻读)',line):
                    break
                if not line:
                    continue
                match = re.match(r'^\[(\d+)\]\s*(.*)',line)
                if not match:
                    issues.append('书目非显式 [n] 编号，需另核自动列表或续段')
                    continue
                num = int(match[1])
                nums.append(num)
                for b in p.iter(W+'bookmarkStart'):
                    targets[b.get(W+'name')] = num
                if re.search('[一-鿿]',match[2]):
                    if english:
                        issues.append(f'疑似中英文混排 [{num}]，核对原文语种')
                else:
                    english = True
            else:
                cited.extend(int(i) for i in re.findall(r'\[(\d+)\]',line))
                if re.search(r'\[\d+\s*[,，–-]',line):
                    issues.append('组合引用须逐项复核')
                if dynamic:
                    shown = ''.join(visible(r) for r in p.iter(W+'r') if r.find(W+'rPr/'+W+'vertAlign') is not None and r.find(W+'rPr/'+W+'vertAlign').get(W+'val')=='superscript')
                    if len(re.findall(r'\[\d+\]',shown)) != len(re.findall(r'\[\d+\]',line)):
                        issues.append('引用缺少直接上标格式，检查样式继承')
        count = len(nums)
        if not nums or nums!=list(range(1,count+1)) or list(dict.fromkeys(cited))!=nums:
            issues.append('检查参考文献标题、编号、首次引用顺序、未引与越界')
        if dynamic:
            resolved = []
            for name, value in refs:
                if name in targets:
                    n = targets[name]
                    if value not in (str(n),f'[{n}]'):
                        issues.append('引用显示值与书目不符 '+name)
                    resolved.append(n)
            if not cited or resolved!=cited:
                issues.append('正文 [n] 与指向书目的 REF 域序列不一致')
    return {'REF':len(refs),'脚注':len(ids),'书目':count if thesis or dynamic else '未检查','待复核':list(dict.fromkeys(issues))}


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('docx')
    ap.add_argument('--before',help='排版前的 DOCX')
    ap.add_argument('--thesis',action='store_true',help='显式 [n] 书目和首次引用顺序')
    ap.add_argument('--dynamic',action='store_true',help='同时核对 REF 域和直接上标')
    ap.add_argument('--footnotes',action='store_true',help='要求原生圈码脚注每页重编')
    args = ap.parse_args()
    report = audit(args.docx,args.thesis,args.footnotes,args.dynamic)
    if args.before:
        report['版本差异'] = compare(args.before,args.docx)
    print(json.dumps(report,ensure_ascii=False,indent=2))
    raise SystemExit(int(bool(report['待复核'] or report.get('版本差异'))))
