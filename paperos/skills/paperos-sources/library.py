"""Project-local evidence index. No network access. Python 3.9+."""
import argparse, json, hashlib, sqlite3, re, unicodedata, zipfile, sys
from pathlib import Path
from xml.etree import ElementTree as ET
from collections import defaultdict, Counter

WIDTH=13

def norm(text):
    return ''.join(x for x in unicodedata.normalize('NFKC',text).casefold() if x.isalnum())

def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def extract(p):
    if p.stat().st_size>50*1024**2: raise ValueError('文件超过 50 MiB')
    ext=p.suffix.lower()
    if ext in ('.txt','.md','.csv','.tsv'):
        for i,s in enumerate(p.read_text(encoding='utf-8-sig').splitlines(),1):yield f'行{i}',s
    elif ext=='.pdf':
        try:from pypdf import PdfReader
        except ImportError:raise ValueError('解析 PDF 需要 pypdf')
        for i,page in enumerate(PdfReader(p).pages,1):
            text=page.extract_text() or ''
            if not text.strip():raise ValueError(f'第{i}页无文本层，需要核实或 OCR')
            yield f'页{i}',text
    elif ext in ('.docx','.pptx','.xlsx'):
        with zipfile.ZipFile(p) as z:
            if sum(x.file_size for x in z.infolist())>160*1024**2:raise ValueError('解压内容过大')
            def xml(n):return ET.fromstring(z.read(n))
            def content(node):return ''.join(t.text or '' for t in node.findall('.//{*}t'))
            if ext=='.docx':
                for i,para in enumerate(xml('word/document.xml').iterfind('.//{*}p'),1):yield f'段{i}',content(para)
            elif ext=='.pptx':
                for n in z.namelist():
                    match=re.fullmatch(r'ppt/slides/slide(\d+)\.xml',n)
                    if match:
                        for i,para in enumerate(xml(n).iterfind('.//{*}p'),1):yield f'{n} 段{i}',content(para)
            else:
                strings=[content(si) for si in xml('xl/sharedStrings.xml')] if 'xl/sharedStrings.xml' in z.namelist() else []
                for n in z.namelist():
                    if not re.fullmatch(r'xl/worksheets/sheet\d+\.xml',n):continue
                    for row in xml(n).iterfind('.//{*}row'):
                        values=[]
                        for c in row.findall('{*}c'):
                            v=c.findtext('{*}v') or '';t=c.get('t')
                            if t=='s':v=strings[int(v)]
                            if t=='inlineStr':v=content(c)
                            if c.find('{*}f') is not None and not v:v='【公式未计算】'
                            values.append(c.get('r','')+'='+v)
                        yield n+' 行'+row.get('r','?'),' '.join(values)
    else:raise ValueError('不支持的资料格式 '+ext)

def parts(p):
    rows=[(loc,x.strip()) for loc,x in extract(p) if x.strip()]
    if not any(norm(x) for _,x in rows):raise ValueError('无可用正文')
    if sum(len(x) for _,x in rows)>3000000:raise ValueError('单份文本超过 300 万字符，请拆分')
    return rows

def open_db(path):
    db=sqlite3.connect(path,timeout=15)
    db.executescript('''CREATE TABLE IF NOT EXISTS sources(path TEXT PRIMARY KEY,sha TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS passages(id INTEGER PRIMARY KEY,path TEXT,loc TEXT,body TEXT);
    CREATE INDEX IF NOT EXISTS bypath ON passages(path);''')
    return db

def ingest(db,paths):
    out=[]
    for path in paths:
        p=path.resolve();key=str(p)
        try:
            if p.stat().st_size>50*1024**2:raise ValueError('文件超过 50 MiB')
            sha=digest(p);rows=parts(p)
            if digest(p)!=sha:raise ValueError('导入时文件变化，请重新导入')
            with db:
                db.execute('DELETE FROM passages WHERE path=?',(key,))
                db.execute('INSERT OR REPLACE INTO sources VALUES(?,?)',(key,sha))
                db.executemany('INSERT INTO passages(path,loc,body) VALUES(?,?,?)',((key,l,s) for l,s in rows))
            out.append(dict(file=key,sha256=sha,passages=len(rows)))
        except Exception as e:out.append(dict(file=key,error=str(e)))
    return out

def grams(x,k):return (x[i:i+k] for i in range(len(x)-k+1))

def stale(db):
    errors=[]
    for path,sha in db.execute('SELECT path,sha FROM sources'):
        p=Path(path)
        try:valid=p.is_file() and not p.is_symlink() and p.stat().st_size<=50*1024**2 and digest(p)==sha
        except OSError:valid=False
        if not valid:errors.append(dict(file=path,error='原件缺失或已更新，请重新导入或移除'))
    return errors

def search(db,query):
    errors=stale(db)
    if errors:raise ValueError('资料库需要更新 '+json.dumps(errors,ensure_ascii=False))
    q=norm(query);keys=set(grams(q,min(len(q),2)));hits=[]
    if not q:raise ValueError('请提供检索词')
    for path,loc,body,sha in db.execute('SELECT path,loc,body,sha FROM passages JOIN sources USING(path)'):
        s=norm(body);score=len(keys.intersection(grams(s,min(2,len(q)))))
        if score:
            at=max(0,body.casefold().find(query.casefold())-90)
            hits.append(dict(file=path,loc=loc,sha256=sha,excerpt=body[at:at+460],score=score+len(keys)*(q in s)))
    return sorted(hits,key=lambda x:-x['score'])[:12]

def compare(db,paths):
    # Index only the candidate documents' shingles. Count each covered position once.
    docs={};errors=stale(db);invalid={e["file"] for e in errors};index=defaultdict(set)
    for p in dict.fromkeys(p.resolve() for p in paths):
        try:docs[str(p)]=[(l,norm(s)) for l,s in parts(p)]
        except Exception as e:errors.append(dict(file=str(p),error=str(e)));continue
        for l,s in docs[str(p)]:
            for g in grams(s,WIDTH):index[g].add((str(p),l))
    sources={path:sha for path,sha in db.execute('SELECT path,sha FROM sources') if path not in invalid}
    for path,l,s in db.execute('SELECT path,loc,body FROM passages'):
        if path in invalid:continue
        for g in grams(norm(s),WIDTH):
            if g in index:index[g].add((path,l))
    reports=[]
    for path,rows in docs.items():
        corpus=(set(sources)|set(docs))-{path};length=covered=0;examples=[];by=Counter()
        for loc,s in rows:
            length+=len(s);last=-1;start=-1;origins=set()
            def finish():
                if len(examples)<60:examples.append(dict(loc=loc,normalized_offset=start,chars=last-start,text=s[start:min(last,start+120)],matches=[dict(file=k,loc=l) for k,l in sorted(origins)[:6]]))
            for i,g in enumerate(grams(s,WIDTH)):
                other={(k,l) for k,l in index[g] if k!=path}
                if not other:continue
                if i>last:
                    if start>=0:finish()
                    start=i;origins=set()
                origins.update(other);by.update({k for k,_ in other});covered+=i+WIDTH-max(last,i);last=i+WIDTH
            if start>=0:finish()
        usable=bool(corpus) and any(len(s)>=WIDTH for _,s in rows)
        reports.append(dict(file=path,sha256=digest(Path(path)),compared=sorted(corpus),chars=length,covered=covered,local_overlap_percent=round(covered*100/length,2) if usable else None,matched_windows_by_file=dict(by),examples=examples))
    return dict(method='本地逐段连续 13 个规范化字母或数字相同，对重叠区间去重；含引用和参考文献。未比对互联网或机构库。空值表示无可比材料或正文过短。',sources=sources,documents=reports,errors=errors)

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--db',type=Path,default=Path('evidence.sqlite'));sp=ap.add_subparsers(dest='cmd',required=True)
    for name in ('add','compare','remove'):sp.add_parser(name).add_argument('files',nargs='+',type=Path)
    sp.add_parser('search').add_argument('query');sp.add_parser('list');a=ap.parse_args();db=open_db(a.db);bad=False
    if a.cmd=='add':out=ingest(db,a.files);bad=any('error' in r for r in out)
    elif a.cmd=='search':
        try:out=search(db,a.query)
        except ValueError as e:out={'error':str(e)};bad=True
    elif a.cmd=='compare':out=compare(db,a.files);bad=bool(out['errors'])
    elif a.cmd=='list':out=list(db.execute('SELECT path,sha FROM sources'))
    else:
        with db:
            for p in a.files:
                for table in ['passages','sources']:db.execute('DELETE FROM '+table+' WHERE path=?',(str(p.resolve()),))
        out=list(db.execute('SELECT path,sha FROM sources'))
    print(json.dumps(out,ensure_ascii=False,indent=2));db.close();return int(bad)
if __name__=='__main__':sys.exit(main())
