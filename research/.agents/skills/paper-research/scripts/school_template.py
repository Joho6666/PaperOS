"""Read explicit named style settings only. Do not copy template content or relationships."""
import hashlib, io
from docx import Document
from docx.oxml.ns import qn
from docx.shared import Pt, Cm

STYLES=('Normal','Body Text','Heading 1','Heading 2','Heading 3')
MARGINS=('top_margin','bottom_margin','left_margin','right_margin')


def extract(path, section=1):
    raw=path.read_bytes()
    doc=Document(io.BytesIO(raw))
    if type(section)!=int or not 1<=section<=len(doc.sections):
        raise ValueError('模板节号不存在')
    sec=doc.sections[section-1]
    margins=[getattr(sec,k) for k in MARGINS]
    info=dict(sha256=hashlib.sha256(raw).hexdigest(),section=section,styles={},warnings=[])
    if all(v is not None and 0<v.cm<10 for v in margins):
        info['margins']=[v.cm for v in margins]
    else:
        info['warnings'].append('模板页边距未完整定义，保留稿件设置')
    for name in STYLES:
        if name not in doc.styles:
            continue
        st=doc.styles[name]
        fonts=st.element.xpath('./w:rPr/w:rFonts')
        east=fonts[0].get(qn('w:eastAsia')) if fonts else None
        fmt=st.paragraph_format
        spec=dict(latin=st.font.name,east=east,size=st.font.size.pt if st.font.size else None,bold=st.font.bold)
        for field in ('first_line_indent','space_before','space_after'):
            val=getattr(fmt,field)
            if val is not None:
                spec[field]=val.pt
        if fmt.alignment is not None:
            spec['alignment']=int(fmt.alignment)
        line=fmt.line_spacing
        if isinstance(line,float):
            spec['multiple']=line
        elif line is not None:
            spec['points']=line.pt
            spec['rule']=int(fmt.line_spacing_rule)
        info['styles'][name]={k:v for k,v in spec.items() if v is not None}
        if not east or not st.font.size:
            info['warnings'].append(name+' 未显式指定中文字体或字号，保留原稿相应属性')
    if not any(info['styles'].values()) and 'margins' not in info:
        raise ValueError('模板无可应用的显式规则')
    return info


def apply_style(p,spec):
    from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
    fmt=p.paragraph_format
    for field in ('first_line_indent','space_before','space_after'):
        if field in spec:
            setattr(fmt,field,Pt(spec[field]))
    if 'alignment' in spec:
        p.alignment=WD_ALIGN_PARAGRAPH(spec['alignment'])
    if 'multiple' in spec:
        fmt.line_spacing=spec['multiple']
    if 'points' in spec:
        fmt.line_spacing=Pt(spec['points'])
        fmt.line_spacing_rule=WD_LINE_SPACING(spec['rule'])
    for r in p.runs:
        if not r.text or r.font.superscript or r.font.subscript or (r.style and r.style.name!='Default Paragraph Font'):
            continue
        if 'size' in spec:
            r.font.size=Pt(spec['size'])
        if 'latin' in spec:
            r.font.name=spec['latin']
        if 'east' in spec:
            r._element.get_or_add_rPr().get_or_add_rFonts().set(qn('w:eastAsia'),spec['east'])
        if 'bold' in spec and r.bold is None:
            r.bold=spec['bold']
