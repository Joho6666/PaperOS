"""Assemble one version of a long draft from ordered chapter files without editing them."""
import argparse,hashlib,json,re,sys,unicodedata,os,tempfile
from pathlib import Path

def read(p):
    if p.is_symlink() or not p.is_file():raise ValueError('找不到普通文件 '+p.name)
    return json.loads(p.read_text(encoding='utf-8-sig'))

def signature(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def norm(s):return ''.join(c for c in unicodedata.normalize('NFKC',s).casefold() if c.isalnum())

def inspect(folder):
    doc=read(folder/'outline.json');outline=doc.pop('chapters');chapters=[];issues=[];seen={};total=0;report=[]
    if not re.fullmatch(r'0[1-9]|[1-3][0-9]|40',doc['id']) or not 1<=len(outline)<=99:raise ValueError('清单编号或章节数无效')
    headings=[x['heading'].strip() for x in outline]
    if len(set(headings))!=len(headings) or not all(headings):raise ValueError('大纲标题重复或为空')
    for n,spec in enumerate(outline,1):
        f=folder/('%02d.json'%n);status={'file':f.name,'heading':spec['heading'],'errors':[]};report.append(status);err=status['errors']
        try:
            ch=read(f);status['sha256']=signature(f)
            if ch['heading']!=spec['heading']:err.append('标题与大纲不符')
            paras=ch['paragraphs']
            if not isinstance(paras,list) or not paras or not all(isinstance(x,str) and x.strip() for x in paras):raise ValueError('段落为空或格式不正确')
            count=0
            for i,p in enumerate(paras,1):
                body=norm(p);count+=len(body)
                if len(body)>=60:
                    if body in seen:err.append('段落%d重复于%s'%(i,seen[body]))
                    else:seen[body]=f.name+'#'+str(i)
                if re.search('待补|待核实|TODO',p):err.append('段落%d含待补项'%i)
            if count<spec.get('min_chars',1):err.append('本章篇幅不足')
            status['chars']=count
            if spec.get('body',True):total+=count
            for src in ch.get('sources',[]):
                rel=Path(src['path']);source=folder/rel
                if rel.is_absolute() or '..' in rel.parts or not source.resolve().is_relative_to(folder.resolve()):raise ValueError('资料路径必须位于本题目录')
                if not source.is_file() or signature(source)!=src['sha256']:err.append('资料已变或缺失 '+str(rel))
            if spec.get('evidence') and not ch.get('sources'):err.append('未提供章节证据')
            chapters.append(dict(heading=ch['heading'],paragraphs=paras))
        except (KeyError,ValueError,TypeError,OSError) as e:err.append(str(e))
    if total<doc.get('min_body_chars',0):issues.append('正文篇幅不足')
    if total>doc.get('max_body_chars',10**8):issues.append('正文篇幅超限')
    doc['sections']=chapters
    return doc,dict(id=doc['id'],body_chars=total,chapters=report,issues=issues,retry=[s['file'] for s in report if s['errors']])

def assemble(folder,out):
    draft,status=inspect(folder)
    if status['retry'] or status['issues']:return status
    payload=json.dumps([draft],ensure_ascii=False,indent=2).encode()
    if out.exists() or out.is_symlink():
        if out.is_symlink() or out.read_bytes()!=payload:status['issues'].append('已有不同版本，请指定新输出文件')
        else:status['result']='reused'
        return status
    with tempfile.NamedTemporaryFile(dir=out.parent,delete=False) as tmp:tmp.write(payload)
    try:os.link(tmp.name,out)
    finally:os.unlink(tmp.name)
    status['result']='created';return status
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('folder',type=Path);p.add_argument('--out',type=Path);a=p.parse_args()
    r=assemble(a.folder,a.out) if a.out else inspect(a.folder)[1];print(json.dumps(r,ensure_ascii=False,indent=2));sys.exit(int(bool(r['issues'] or r['retry'])))
