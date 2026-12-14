"""Prepare validated text locally or merge Cindy receipts. No network access."""
import argparse,json,os,tempfile
from pathlib import Path
from detect import run,extract,write,metric,MODEL,PROVIDER

def bridge(root,mode,batch):
    report=run(root)
    stage=root.parent/'paperos_scan'
    if stage.is_symlink():raise ValueError('无效送检目录')
    stage.mkdir(mode=0o700,exist_ok=True)
    def save(path,body):
        with tempfile.NamedTemporaryFile('wb',dir=stage,delete=False) as f:f.write(body)
        os.replace(f.name,path)
    manifest=stage/'audit.json'
    if mode=='prepare':save(manifest,(root/'结构验收.json').read_bytes())
    else:manifest.unlink(missing_ok=True)
    for row in report['items']:
        n=row['id'];payload=stage/f'text-{n}.json';receipt=stage/f'receipt-{n}.json';doc=stage/f'doc-{n}.bin'
        doc.unlink(missing_ok=True)
        payload.unlink(missing_ok=True)
        if row['status']!='offline':continue
        if mode=='prepare':
            data=dict(row,batch=batch,content=extract(root/row['path'],row['sha256']))
            save(doc,(root/row['path']).read_bytes())
            save(payload,json.dumps(data,ensure_ascii=False).encode());row['status']='ready';continue
        row['status']='unconfirmed'
        if not receipt.is_file() or receipt.is_symlink():continue
        try:
            x=json.loads(receipt.read_text(encoding='utf8'))
            if x['batch']!=batch or any(x[k]!=row[k] for k in ('id','sha256','text_sha256','path')):raise ValueError()
            state=x['status']
            if state=='reported':
                if x['model']!=MODEL or x['provider']!=PROVIDER:raise ValueError()
                scores={k:metric(x[k]) for k in ('ai_assisted_percent','plagiarism_score')}
                row.update(scores,cached=bool(x.get('cached')),credits_used=x.get('credits_used'),receivedAt=x.get('receivedAt'))
            elif state not in ('unknown','paused','limit_reached','not_configured','review'):raise ValueError()
            row.update(status=state);report['limit']=x['limit']
            report['submitted']=max(report['submitted'],x['attempts'])
        except (KeyError,ValueError,TypeError):row.update(status='review',reason='回执无效或版本不一致')
    write(root,report);return report
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('mode',choices=['prepare','merge']);p.add_argument('batch');a=p.parse_args()
    r=bridge(Path('交付'),a.mode,a.batch);print(json.dumps(r,ensure_ascii=False,indent=2))
    raise SystemExit(int(any(i['status'] not in ('reported','not_applicable','ready') for i in r['items'])))
