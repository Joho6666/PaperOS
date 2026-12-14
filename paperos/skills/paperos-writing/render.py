"""Render a reviewed, structured draft to native Office files. No model or network calls."""
import sys, argparse, hashlib, json, os, re, shutil, subprocess, tempfile
from pathlib import Path

def word(d,p):
    from docx import Document
    from docx.shared import Pt,Cm
    from docx.oxml.ns import qn
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    w=Document();s=w.sections[0];s.page_width=Cm(21);s.page_height=Cm(29.7)
    s.top_margin=s.bottom_margin=Cm(2.5);s.left_margin=s.right_margin=Cm(2.8)
    for key,face,size in [('Normal','宋体',12),('Heading 1','黑体',15),('Title','黑体',20)]:
        st=w.styles[key];st.font.name='Times New Roman';st.font.size=Pt(size);st.element.rPr.rFonts.set(qn('w:eastAsia'),('Songti SC' if key=='Normal' else 'Heiti SC') if sys.platform=='darwin' else face)
    s.header.paragraphs[0].text=d.get('type','');s.footer.paragraphs[0].text=d.get('footer','')
    w.add_heading(d['title'],0).alignment=WD_ALIGN_PARAGRAPH.CENTER
    for sec in d['sections']:
        w.add_heading(sec['heading'],1)
        for line in sec['paragraphs']:
            if not line.strip():raise ValueError('正文有空段')
            fmt=w.add_paragraph(line).paragraph_format;fmt.first_line_indent=Pt(24);fmt.line_spacing=1.5;fmt.space_after=Pt(3);fmt.widow_control=True
    for tab in d.get('tables',[]):
        caption=w.add_paragraph(tab['name']);caption.alignment=1;caption.paragraph_format.keep_with_next=True
        table=w.add_table(rows=0,cols=len(tab['rows'][0]));table.style='Table Grid'
        for row in tab['rows']:
            cells=table.add_row().cells
            for cell in cells:cell.paragraphs[0].paragraph_format.keep_with_next=True
            if len(row)!=len(cells):raise ValueError('表格列数不一致')
            for c,v in zip(cells,row):c.paragraphs[0].add_run(str(v)).font.size=Pt(10)
        w.add_paragraph(tab['source'])
    if d.get('references'):
        w.add_heading('参考文献',1)
        for i,r in enumerate(d['references'],1):w.add_paragraph('[%d] %s'%(i,r))
    w.save(p)

def slides(d,p):
    from pptx import Presentation
    from pptx.util import Inches,Pt
    from pptx.dml.color import RGBColor
    from pptx.enum.shapes import MSO_SHAPE
    deck=Presentation();deck.slide_width=Inches(13.333);deck.slide_height=Inches(7.5)
    def box(x,y,w,h,text,size,color='163935',bold=False):
        b=slide.shapes.add_textbox(*map(Inches,(x,y,w,h)));f=b.text_frame;f.word_wrap=True
        para=f.paragraphs[0];para.text=text;para.font.size=Pt(size);para.font.name='PingFang SC';para.font.bold=bold;para.font.color.rgb=RGBColor.from_string(color)
    for i,a in enumerate(d['slides'],1):
        slide=deck.slides.add_slide(deck.slide_layouts[6]);pts=a['points']
        if not 1<=len(pts)<=5 or any(len(t)>56 for t in pts) or len(a['title'])>42:raise ValueError('第%d页内容过密，请拆页'%i)
        box(.75,.38,11,.42,d.get('type',''),15,'15755E',True);box(11.75,.38,1,.42,'%02d'%i,15)
        box(.75,.95,11.85,1.2,a['title'],30 if len(a['title'])<=26 else 24,bold=True)
        for j,point in enumerate(pts):
            y=2.3+j*.87;box(.75,y,.75,.6,'%02d'%(j+1),17,'15755E',True);box(1.55,y,11,.86,point,19)
        box(.75,6.88,12,.46,a.get('source',''),12,'45685C');slide.notes_slide.notes_text_frame.text=a.get('notes','')
    deck.save(p)

def sheets(d,p):
    from openpyxl import Workbook
    from openpyxl.styles import PatternFill,Font
    from openpyxl.utils import get_column_letter
    wb=Workbook();wb.remove(wb.active)
    for tab in d['tables']:
        ws=wb.create_sheet(tab['name'][:31]);ws.freeze_panes='A2'
        for i,row in enumerate(tab['rows'],1):
            if len(row)!=len(tab['rows'][0]):raise ValueError('表格列数不一致')
            for j,v in enumerate(row,1):
                c=ws.cell(i,j,v)
                if isinstance(v,str):c.data_type='s'
                if i==1:c.fill=PatternFill('solid',fgColor='096C59');c.font=Font(bold=True,color='FFFFFF');ws.column_dimensions[get_column_letter(j)].width=24
        ws.auto_filter.ref=ws.dimensions;ws.cell(ws.max_row+2,1,tab['source']).data_type='s'
    wb.save(p)

def pdf(src,folder):
    exe=shutil.which('soffice') or '/Applications/LibreOffice.app/Contents/MacOS/soffice'
    with tempfile.TemporaryDirectory() as profile:
        env=os.environ.copy()
        if sys.platform=='darwin' and Path('/System/Library/Fonts').is_dir():
            cfg=Path(profile)/'fonts.conf'
            cfg.write_text('<fontconfig><dir>/System/Library/Fonts</dir><dir>/Library/Fonts</dir><dir>/Applications/LibreOffice.app/Contents/Resources/Fonts/truetype</dir><cachedir prefix="xdg">fontconfig</cachedir><alias><family>SimSun</family><prefer><family>Songti SC</family></prefer></alias></fontconfig>')
            env['FONTCONFIG_FILE']=str(cfg)
        subprocess.run([exe,'-env:UserInstallation='+Path(profile).resolve().as_uri(),'--headless','--convert-to','pdf','--outdir',str(folder),str(src)],check=True,timeout=100,capture_output=True,env=env)
    if not src.with_suffix('.pdf').exists():raise ValueError('LibreOffice 未生成 PDF')

formats={'WORD':'docx','PPT':'pptx','EXCEL':'xlsx','PDF':'pdf'}
def render(d,root):
    key=d['id'];assert_id(key);target=root/key
    if target.is_symlink():raise ValueError('输出目录不可为链接')
    target.mkdir(exist_ok=True);kinds=set(d['format'].upper().split('+'));exts=[formats[k] for k in sorted(kinds)]
    stamp=hashlib.sha256(json.dumps(d,ensure_ascii=False,sort_keys=True).encode()).hexdigest();receipt=target/'render.json'
    if receipt.exists():
        prev=json.loads(receipt.read_text());unchanged=prev.get('draft')==stamp
        for ext in exts:
            old=target/('交付.'+ext)
            if old.exists() and (not unchanged or old.is_symlink() or sha(old)!=prev['files'].get(ext)):raise ValueError('已有版本或人工改稿，请换新批次保存')
        if unchanged and all((target/('交付.'+x)).exists() for x in exts):return 'reused'
    elif any((target/('交付.'+e)).exists() for e in exts):raise ValueError('已有未登记文件，请核实')
    if not d['title'].strip():raise ValueError('标题为空')
    with tempfile.TemporaryDirectory(dir=target) as temp:
        out=Path(temp);base=out/'交付.docx';from_slides='PDF' in kinds and 'PPT' in kinds and 'WORD' not in kinds and not d.get('sections')
        if 'WORD' in kinds or ('PDF' in kinds and not from_slides):
            if not d.get('sections') or any(not sec.get('paragraphs') for sec in d['sections']):raise ValueError('缺少正文')
            word(d,base)
        if 'PPT' in kinds:
            if not d.get('slides'):raise ValueError('缺少演示内容')
            slides(d,base.with_suffix('.pptx'))
        if 'EXCEL' in kinds:
            if not d.get('tables'):raise ValueError('缺少表格')
            sheets(d,base.with_suffix('.xlsx'))
        if 'PDF' in kinds:pdf(base.with_suffix('.pptx') if from_slides else base,out)
        info={'draft':stamp,'files':{e:sha(base.with_suffix('.'+e)) for e in exts}}
        for e in exts:
            f=base.with_suffix('.'+e);dest=target/f.name
            if not dest.exists():os.link(f,dest)
            else:info['files'][e]=sha(dest)
        tmp=out/'render.json';tmp.write_text(json.dumps(info));tmp.replace(receipt)
    return 'rendered'

def assert_id(key):
    if not re.fullmatch(r'(0[1-9]|[1-3][0-9]|40)',key):raise ValueError('编号应为 01 至 40')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def batch(data,root):
    if not isinstance(data,list) or not 1<=len(data)<=40 or len({d['id'] for d in data})!=len(data):raise ValueError('清单应含 1 至 40 个不同编号')
    root.mkdir(parents=True,exist_ok=True);result=[]
    for d in data:
        try:result.append({'id':d['id'],'status':render(d,root)})
        except Exception as exc:result.append({'id':d['id'],'error':str(exc)})
    return result
if __name__=='__main__':
    a=argparse.ArgumentParser();a.add_argument('draft',type=Path);a.add_argument('output',type=Path);args=a.parse_args()
    report=batch(json.loads(args.draft.read_text(encoding='utf-8-sig')),args.output);print(json.dumps(report,ensure_ascii=False,indent=2));raise SystemExit(int(any('error' in x for x in report)))
