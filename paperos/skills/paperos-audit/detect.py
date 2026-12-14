"""Originality.ai v3 synchronous scan. Default mode is offline. See https://docs.originality.ai/scan"""
import argparse,datetime,hashlib,http.client,io,json,math,os,re,sqlite3,sys,tempfile,zipfile
from pathlib import Path
from xml.etree import ElementTree as ET
from check import check

MODEL='model-5.0'
PROVIDER='Originality.ai v3'
KEY='PAPEROS_ORIGINALITY_API_KEY'
def sha(b):return hashlib.sha256(b).hexdigest()
def now():return datetime.datetime.now(datetime.timezone.utc).isoformat()
def api(content,tag,key):
    payload=dict(title='PaperOS '+tag[:16],content=content,check_ai=True,check_plagiarism=True,check_facts=False,check_readability=False,check_grammar=False,storeScan=False,aiModelVersion=MODEL)
    conn=http.client.HTTPSConnection('api.originality.ai',timeout=150)
    try:
        conn.request('POST','/api/v3/scan',json.dumps(payload,ensure_ascii=False).encode(),{'Content-Type':'application/json','X-OAI-API-KEY':key,'Accept':'application/json'})
        res=conn.getresponse()
        if res.status!=200:raise RuntimeError('HTTP '+str(res.status))
        body=res.read(24*1024**2+1)
        if len(body)>24*1024**2:raise ValueError('response too large')
        return json.loads(body)
    finally:conn.close()

def metric(x):
    if type(x) not in (int,float) or not math.isfinite(x) or not 0<=x<=100:raise ValueError('invalid score')
    return x

def summary(obj):
    results=obj['results'];ai=results['ai'];plag=results['plagiarism']
    if ai.get('error') or plag.get('error') or ai['model']!=MODEL:raise ValueError('unexpected model or missing scan')
    scores=dict(plagiarism_score=metric(plag['score']),ai_assisted_percent=metric(ai['ai_assisted_percent']))
    label=ai.get('prediction_label')
    if isinstance(label,str) and re.fullmatch('[a-zA-Z _-]{1,60}',label):scores['prediction_label']=label
    credits=results.get('credits',{}).get('used')
    if type(credits) in (int,float) and math.isfinite(credits) and credits>=0:scores['credits_used']=credits
    return scores

def extract(path,expected):
    if path.is_symlink() or path.parent.is_symlink() or not path.is_file():raise ValueError('无效路径')
    if path.stat().st_size>50*1024**2:raise ValueError('文档过大')
    b=path.read_bytes()
    if sha(b)!=expected:raise ValueError('文件已改变，须重新验收')
    if check(path).get('flags'):raise ValueError('存在待复核内容')
    if path.suffix=='.docx':
        with zipfile.ZipFile(io.BytesIO(b)) as z:xml=ET.fromstring(z.read('word/document.xml'))
        lines=[''.join(t.text or '' for t in para.iterfind('.//{*}t')) for para in xml.iterfind('.//{*}p')]
    else:
        from pypdf import PdfReader
        lines=[p.extract_text() or '' for p in PdfReader(io.BytesIO(b)).pages]
    text='\n'.join(s.strip() for s in lines if s.strip())
    if len(text)<100:raise ValueError('文本过短')
    return text

def one(root,item,row):
    key=item['id'];paths=item['files']
    if item.get('status')!='structure_ok' or item.get('errors'):raise ValueError('结构验收未通过')
    for suffix in ['.docx','.pdf']:
        options=[f for f in paths if f['path'].endswith(suffix)]
        if not options:continue
        if len(options)!=1:raise ValueError('版本不明确')
        f=options[0];p=Path(f['path'])
        if p.parts!=(key,p.name) or p.name.startswith('.'):raise ValueError('文稿位置无效')
        row.update(path=str(p),sha256=f['sha256']);return extract(root/p,f['sha256'])
    row['status']='not_applicable';return None

def write(root,result):
    with tempfile.NamedTemporaryFile('w',dir=root,encoding='utf8',delete=False) as f:json.dump(result,f,ensure_ascii=False,indent=2)
    os.replace(f.name,root/'外部检测.json')

def run(root,limit=0,transport=api):
    if not 0<=limit<=40:raise ValueError('请求上限应为 0–40')
    source=root/'结构验收.json'
    if source.is_symlink():raise ValueError('清单不能是链接')
    jobs=json.loads(source.read_text(encoding='utf8'))['items']
    ids=[j['id'] for j in jobs]
    if not 1<=len(ids)<=40 or len(set(ids))!=len(ids) or not all(re.fullmatch(r'0[1-9]|[1-3][0-9]|40',k) for k in ids):raise ValueError('验收编号无效')
    result={'provider':PROVIDER,'model':MODEL,'created':now(),'limit':limit,'submitted':0,'items':[]}
    ledger=root/'.paperos-scans.sqlite'
    if ledger.is_symlink():raise ValueError('无效账本')
    db=sqlite3.connect(ledger,timeout=5)
    try:
        db.execute('CREATE TABLE IF NOT EXISTS scans (tag TEXT PRIMARY KEY, status TEXT, data TEXT, started TEXT)')
        key=os.environ.get(KEY,'') if limit else '';stop=bool(db.execute("SELECT 1 FROM scans WHERE status='unknown' LIMIT 1").fetchone())
        for item in jobs:
            row={'id':item['id']};result['items'].append(row)
            try:content=one(root,item,row)
            except Exception as e:
                row.update(status='review',reason=str(e) if type(e)==ValueError else '文稿读取失败');continue
            if not content:continue
            tag=sha((PROVIDER+'|'+MODEL+'|'+content).encode());row.update(text_sha256=sha(content.encode()),chars=len(content))
            old=db.execute('SELECT status,data,started FROM scans WHERE tag=?',(tag,)).fetchone()
            if old:
                row.update(status=old[0],cached=True,started=old[2]);row.update(json.loads(old[1]));continue
            if not limit:row.update(status='offline');continue
            if not key:row.update(status='not_configured');continue
            if stop:row.update(status='paused');continue
            if db.execute('SELECT COUNT(*) FROM scans').fetchone()[0]>=limit:row.update(status='limit_reached');continue
            start=now()
            with db:
                db.execute('BEGIN IMMEDIATE')
                if db.execute('SELECT COUNT(*) FROM scans').fetchone()[0]>=limit:row.update(status='limit_reached');continue
                if not db.execute('INSERT OR IGNORE INTO scans VALUES(?,?,?,?)',(tag,'unknown','{}',start)).rowcount:
                    row.update(status='unknown');continue
            result['submitted']+=1;row.update(status='unknown',started=start);write(root,result)
            try:
                fields=summary(transport(content,tag,key));state='reported'
            except Exception as exc:
                stop=True;state='unknown';fields={'reason':str(exc) if re.fullmatch(r'HTTP \d{3}',str(exc)) else '连接或回执异常，先核对账户记录，不自动重发'}
            with db:db.execute('UPDATE scans SET status=?,data=? WHERE tag=?',(state,json.dumps(fields),tag))
            row.update(status=state,**fields);write(root,result)
        write(root,result);return result
    finally:db.close()
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('root',type=Path);parser.add_argument('--submit-max',type=int,default=0);a=parser.parse_args()
    report=run(a.root,a.submit_max);print(json.dumps(report,ensure_ascii=False,indent=2))
    sys.exit(int(any(x['status'] not in (['reported','not_applicable']+([] if a.submit_max else ['offline'])) for x in report['items'])))
