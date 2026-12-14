#!/usr/bin/env python3
import argparse, json, re, unicodedata
from collections import Counter
from docx import Document
from docx.oxml.ns import qn
from docx.text.paragraph import Paragraph


def audit_doc(path):
    doc = Document(path)
    headings, refs, warnings, captions = [], [], [], []
    cited = set()
    state, previous, markers, lines = 'body', 0, 0, 0
    paragraphs = list(doc.element.body.iter(qn('w:p')))
    for index, node in enumerate(paragraphs, 1):
        p = Paragraph(node, doc)
        s = unicodedata.normalize('NFKC', p.text).strip()
        if not s or (p.style and p.style.name.lower().startswith('toc')):
            continue
        compact = re.sub(r'\s+', '', s)
        level = re.fullmatch(r'(?:heading|标题)\s*(\d+)', p.style.name if p.style else '', re.I)
        if level:
            current = int(level[1])
            headings.append(s)
            if current > previous+1:
                warnings.append('标题跳级 '+s[:60])
            previous = current
        if re.fullmatch(r'(?:第[一二三四五六七八九十0-9]+章|\d+[.、]?)?(?:参考文献|references|bibliography):?',compact,re.I):
            state = 'refs'
            continue
        if state=='refs' and re.fullmatch(r'致谢|附录.*|后记|acknowledg[e]?ments|appendix.*',compact,re.I):
            state = 'end'
        if state=='refs':
            for line in s.splitlines():
                if line.strip():
                    lines += 1
                m = re.match(r'\s*\[\s*(\d{1,6})\s*\]', line)
                if m:
                    refs.append(int(m[1]))
            continue
        if state!='body':
            continue
        if re.match(r'^[图表]\s*\d+', s):
            captions.append((index,s[:50]))
        if re.search(r'(?:资料|数据|图片)?来源\s*:',s):
            captions = [(i,t) for i,t in captions if index-i>3]
        for match in re.finditer(r'\[([\d\s,、–—~-]+)\]',s):
            markers += 1
            for part in re.split('[,、]',match[1]):
                m = re.fullmatch(r'\s*(\d{1,6})(?:\s*[-–—~]\s*(\d{1,6}))?\s*',part)
                if not m or not 0<int(m[1])<=int(m[2] or m[1])<=int(m[1])+1000:
                    warnings.append('请核对引用 '+match[0][:50])
                    continue
                cited.update(range(int(m[1]),int(m[2] or m[1])+1))
    if not headings:
        warnings.append('未识别标题样式')
    if not lines:
        warnings.append('未识别参考文献段落')
    if lines!=len(refs):
        warnings.append('书目含未识别编号或续行，需人工核对')
    warnings.extend('题注附近未发现来源标记 '+s for _,s in captions)
    return dict(paragraphs=len(doc.paragraphs),tables=len(doc.tables),headings=len(headings),
                headingSamples=headings[:12],referenceLines=lines,citationMarkers=markers,
                cited=sorted(cited),references=sorted(set(refs)),missingReferences=sorted(cited-set(refs)),
                uncited=sorted(set(refs)-cited),duplicateReferences=sorted(k for k,v in Counter(refs).items() if v>1),
                warnings=warnings)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('input')
    print(json.dumps(audit_doc(parser.parse_args().input),ensure_ascii=False,indent=2))
