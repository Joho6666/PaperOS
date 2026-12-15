"""Structural checks for PaperOS slide reviews. Never upload slides."""
import re,json,sys,hashlib,zipfile,posixpath
from pathlib import Path
from xml.etree import ElementTree as E

def clean(s):return re.sub(r'\s+','',s)
def digest(s):return hashlib.sha256(s.encode()).hexdigest()
def read_deck(path):
    with zipfile.ZipFile(path) as f:
        if sum(i.file_size for i in f.infolist())>300*1024**2:raise ValueError('演示过大，需人工复核')
        def xml(p):return E.fromstring(f.read(p))
        def links(p):
            d,b=posixpath.split(p);r=posixpath.join(d,'_rels',b+'.rels')
            if r not in f.namelist():return {}
            return {a.get('Id'):posixpath.normpath(posixpath.join(d,a.get('Target'))).lstrip('/') for a in xml(r) if a.get('TargetMode')!='External'}
        def fields(x):
            out=[]
            for sh in x.findall('.//{*}sp')+x.findall('.//{*}tc'):
                ph=sh.find('.//{*}ph')
                if ph is not None and ph.get('type') in ('sldNum','sldImg','dt','ftr','hdr'):continue
                s=clean(''.join(t.text or '' for t in sh.findall('.//{*}t')))
                if not s:continue
                size=max([int(a.get('sz','0')) for a in sh.findall('.//{*}rPr')]+[0]);out.append((bool(ph is not None and ph.get('type') in ('title','ctrTitle')),size,s))
            return out
        rel=links('ppt/presentation.xml');pages=[]
        for node in xml('ppt/presentation.xml').findall('.//{*}sldIdLst/{*}sldId'):
            p=rel[next(v for k,v in node.attrib.items() if k.endswith('}id'))];data=fields(xml(p));visible='\n'.join(a[2] for a in data)
            notes='\n'.join(s[2] for t in links(p).values() if t.startswith('ppt/notesSlides/') for s in fields(xml(t)))
            title=max(data,key=lambda a:a[:2])[2] if data else ''
            pages.append((title,visible,notes))
        return pages

def snapshot(pages):
    return [dict(title=t,text=digest(v),notes=digest(n),numbers=sorted(re.findall(r'\d+(?:\.\d+)?(?:%RH|%|分钟|秒|周|元|次|页|年)?',v+'\n'+n))) for t,v,n in pages]

def review_slides(path,job,info):
    cfg=job['ppt_review'];phase=cfg['phase'];edit=cfg['edit'];errors=[];pages=read_deck(path)
    def read(name):
        p=path.parent/name
        if p.is_symlink() or not p.is_file() or p.stat().st_size>2000000:raise ValueError('缺失或无效 '+name)
        return json.loads(p.read_text(encoding='utf-8-sig'))
    card=read('演示复核.json')
    if card.get('phase')!=phase or card.get('title')!=job['title']:errors.append('演示题目或阶段不符')
    refs=card.get('examples',[])
    if not refs:errors.append('缺少同阶段范例，需补充或人工复核')
    for a in refs:
        if not all(str(a.get(k,'')).strip() for k in ('source','pages','lesson','apply')) or a.get('phase')!=phase:errors.append('范例缺出处、页码、借鉴说明或阶段不符')
        if a.get('award') and not a.get('proof'):errors.append('缺少评优证明')
    outline=card.get('pages',[])
    if len(outline)!=len(pages):errors.append('演示复核表与页数不一致')
    for i,((t,v,n),a) in enumerate(zip(pages,outline),1):
        if not a.get('source') or not a.get('anchor') or clean(a['anchor']) not in clean(v):errors.append(f'第{i}页缺少原文出处或正文定位')
    body='\n'.join(v+'\n'+n for _,v,n in pages)
    if phase=='proposal':
        for name,pat in [('计划','拟|计划|准备|将要|打算'),('研究问题','问题|目标|目的|方向|研究内容'),('方法','方法|对照|测量|分析法|访谈|调查'),('论文框架','章节|第[一二三四五六七八九十1-9]章|论文框架|论文提纲'),('进度','进度|安排|周|月份|阶段')]:
            if not re.search(pat,body):errors.append('开题缺少'+name)
        for i,(_,v,n) in enumerate(pages,1):
            for s in (v+'\n'+n).splitlines():
                if re.search(r'样机已|实测结果表明|已完成样机|已验证|已实现|实物照片|实测波形|样机实物',s) and not re.search('未|尚|拟|计划|预期|待测|示意|预计',s) and not card.get('evidence',{}).get(str(i)):errors.append(f'第{i}页成果表述缺少依据')
    if phase=='final' and not any(str(i) in card.get('evidence',{}) and str(card['evidence'][str(i)]).strip() for i in range(1,len(pages)+1)):errors.append('毕业答辩缺少定稿结果或证据位置')
    if edit in ('layout','polish'):
        old=read('原稿基线.json');new=snapshot(pages)
        if len(old)!=len(new):errors.append('原稿页数变化')
        for i,(a,b) in enumerate(zip(old,new),1):
            if edit=='layout' and a!=b:errors.append(f'第{i}页纯排版改变文字或备注')
            elif a['title']!=b['title'] or a['numbers']!=b['numbers']:errors.append(f'第{i}页标题、顺序或数字发生变化')
    info['slide_review']={'phase':phase,'edit':edit,'examples':len(refs),'manual':'人工核对来源、图像、语义和阶段，结构通过不代表评优或实测。'}
    return errors
if __name__=='__main__':
    print(json.dumps(snapshot(read_deck(Path(sys.argv[1]))),ensure_ascii=False,indent=2))
