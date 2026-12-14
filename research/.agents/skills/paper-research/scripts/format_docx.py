#!/usr/bin/env python3
import argparse, io, json, re
from pathlib import Path
from docx import Document
from docx.shared import Pt, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn


def body_text(doc):
    tags = {qn('w:'+t) for t in ('t','instrText','delText','tab','br','cr','footnoteReference')}
    return [(e.tag,e.text) for e in doc.element.body.iter() if e.tag in tags]


def format_doc(source, output, line_spacing=1.5, start_section=1, start_paragraph=1,
               margins=None, page_numbers=False, font='宋体', size=12, heading_font='黑体', template_path=None, template_section=1):
    output = Path(output)
    if output.exists() or output.resolve()==Path(source).resolve():
        raise FileExistsError('请指定新的输出文件')
    doc = Document(source)
    before = body_text(doc)
    profile=None
    if template_path:
        from school_template import extract,apply_style
        profile=extract(Path(template_path),template_section)
        if margins is None:
            margins=profile.get('margins')
    if not (1<=start_section<=len(doc.sections) and 1<=start_paragraph<=len(doc.paragraphs)
            and 0.5<=line_spacing<=4 and 5<=size<=48):
        raise ValueError('请检查起始节、段落、行距和字号')
    if margins is not None and (len(margins)!=4 or not all(0<x<10 for x in margins)):
        raise ValueError('页边距须按上、下、左、右填写厘米数')
    if start_paragraph>1 and (margins or page_numbers) and start_section==1:
        raise ValueError('封面与正文同节时请保留页边距和页码')
    section, changed, added = 1,0,0
    for i,p in enumerate(doc.paragraphs,1):
        active = section>=start_section and i>=start_paragraph
        if p._p.xpath('./w:pPr/w:sectPr'):
            section += 1
        style = p.style.name if p.style else ''
        if not active or not p.text.strip() or style not in ('Normal','Body Text','Heading 1','Heading 2','Heading 3'):
            continue
        if p._p.xpath('.//w:fldChar|.//w:fldSimple|.//w:drawing|.//w:pict|./w:pPr/w:numPr'):
            continue
        if p.alignment not in (None,WD_ALIGN_PARAGRAPH.LEFT,WD_ALIGN_PARAGRAPH.JUSTIFY):
            continue
        if profile:
            spec=profile['styles'].get(style)
            if spec:
                apply_style(p,spec)
                changed+=1
            continue
        heading = style.startswith('Heading')
        p.paragraph_format.line_spacing = float(line_spacing)
        for r in p.runs:
            if not r.text or r.font.superscript or r.font.subscript or (r.style and r.style.name!='Default Paragraph Font'):
                continue
            name = heading_font if heading else font
            r.font.name = name
            r._element.rPr.rFonts.set(qn('w:eastAsia'),name)
            r.font.size = Pt({'Heading 1':16,'Heading 2':14,'Heading 3':12}.get(style,size))
        changed += 1
    notes = list(profile['warnings']) if profile else []
    for n,sec in enumerate(doc.sections,1):
        if n<start_section:
            continue
        if margins:
            sec.top_margin,sec.bottom_margin,sec.left_margin,sec.right_margin = map(Cm,margins)
        if page_numbers:
            f = sec.footer
            if n>1 and f.is_linked_to_previous:
                if n==start_section:
                    notes.append('沿用前节页脚，请在 Word 中核对正文页码')
                continue
            if f._element.xpath('.//w:fldSimple|.//w:fldChar|.//w:t|.//w:drawing|.//w:tbl|.//w:pict'):
                notes.append('第%d节已有页脚，保留原内容'%n)
                continue
            p = f.paragraphs[0] if f.paragraphs else f.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            field = OxmlElement('w:fldSimple')
            field.set(qn('w:instr'),'PAGE')
            p._p.append(field)
            added += 1
    buf = io.BytesIO()
    doc.save(buf)
    if body_text(Document(buf))!=before:
        raise ValueError('正文或表格内容变化，停止输出')
    with output.open('xb') as f:
        f.write(buf.getvalue())
    return dict(template=profile,paragraphsFormatted=changed,pageFieldsAdded=added,warnings=notes)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('source')
    p.add_argument('output')
    p.add_argument('--line-spacing',type=float,default=1.5)
    p.add_argument('--start-section',type=int,default=1)
    p.add_argument('--start-paragraph',type=int,default=1)
    p.add_argument('--page-numbers',action='store_true')
    p.add_argument('--template-path')
    p.add_argument('--template-section',type=int,default=1)
    p.add_argument('--margins',type=float,nargs=4)
    print(json.dumps(format_doc(**vars(p.parse_args())),ensure_ascii=False))
