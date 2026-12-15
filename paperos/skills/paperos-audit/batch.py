import sys, json, argparse, re, hashlib, tempfile, os
from pathlib import Path
from check import check
from proposal import inspect_proposal
from slides_review import review_slides

EXT={'WORD':'docx','PPT':'pptx','PDF':'pdf','EXCEL':'xlsx'}
def references(p):
    from zipfile import ZipFile
    import xml.etree.ElementTree as et
    with ZipFile(p) as z:xml=et.fromstring(z.read('word/document.xml'))
    lines=[''.join(t.text or '' for t in x.iterfind('.//{*}t')).strip() for x in xml.iterfind('.//{*}p')]
    lines=['参考文献' if re.fullmatch('(?:[一二三四五六七八九十]+、)?参考文献(?:目录)?',x) else x for x in lines]
    if '参考文献' not in lines:return []
    cut=lines.index('参考文献');refs=[];used=set()
    for line in lines[cut+1:]:
        m=re.match(r'^\[(\d+)\]',line)
        if m:refs.append(int(m[1]))
    if not refs:return []
    for text in lines[:cut]:
        for group in re.findall(r'\[([0-9,，\s–-]+)\]',text):
            for token in re.split(r'[,，]',group):
                r=re.fullmatch(r'\s*(\d{1,5})(?:\s*[-–]\s*(\d{1,5}))?\s*',token)
                if not r:continue
                left=int(r[1]);right=int(r[2] or r[1]);
                if right<left or right-left>500:return ['异常引用范围 '+token]
                used.update(range(left,right+1))
    flags=[]
    if len(set(refs))!=len(refs):flags.append('重复参考文献编号')
    if used-set(refs):flags.append('有引文无条目 '+str(sorted(used-set(refs))))
    if set(refs)-used:flags.append('有条目未引用 '+str(sorted(set(refs)-used)))
    return flags

def audit(jobs,root):
    if not 1<=len(jobs)<=40 or len(set(j['id'] for j in jobs))!=len(jobs):raise ValueError('清单编号重复或数量不合规')
    results=[]
    for job in jobs:
        key=job['id'];errors=[];files=[]
        if not re.fullmatch(r'(0[1-9]|[1-3][0-9]|40)',key):raise ValueError('编号无效')
        folder=root/key
        if job.get('benchmark'):
            try:
                card=folder/'学位论文对照.json'
                if folder.is_symlink() or card.is_symlink() or card.stat().st_size>4*1024**2:raise ValueError()
                record=json.loads(card.read_text(encoding='utf8'));primary=record['main']
                if record['status']!='matched' or record['title']!=job['title'] or record['id']!=key:raise ValueError()
                if not re.fullmatch('[0-9a-f]{64}',primary['sha256']) or not {'方法','分析','局限'}<={p['kind'] for p in primary['parts']}:raise ValueError()
                if primary['degree'] not in ('本科','硕士') or not all(primary[k] for k in ['url','author','school','year','title']):raise ValueError()
            except (OSError,ValueError,KeyError,TypeError):errors.append('学位论文对照缺失、未匹配或题目不符')
        for kind in dict.fromkeys(job['format'].upper().split('+')):
            try:
                ext=EXT[kind];paths=[p for p in folder.glob('*.'+ext) if not p.name.startswith(('~$','.'))]
                if len(paths)!=1:raise ValueError('缺少文件' if not paths else '存在多个版本，请将旧稿移入归档子目录')
                p=paths[0]
                if folder.is_symlink() or p.is_symlink() or not p.is_file():raise ValueError('不是普通交付文件')
                info=check(p);info.update(path=str(p.relative_to(root)),sha256=hashlib.sha256(p.read_bytes()).hexdigest());files.append(info)
                if info.get('flags'):errors.append(kind+' '+', '.join(info['flags'][:6]))
                if kind=='PPT' and job.get('ppt_review'):
                    errors.extend(review_slides(p,job,info))
                if kind=='PPT' and job.get('slide_count') and info['parts']!=job['slide_count']:errors.append('幻灯片页数不符')
                if kind=='WORD':
                    errors.extend(references(p))
                    if '开题报告' in job.get('type','') or job.get('proposal_rules'):errors.extend(inspect_proposal(p,job))
                if kind=='WORD' and info['chars']<job.get('min_chars',0):errors.append('字数不足')
            except Exception as e:errors.append(kind+' '+str(e))
        results.append(dict(id=key,title=job['title'],files=files,errors=errors,status='review' if errors else 'structure_ok'))
    return {'items':results,'retry':[x['id'] for x in results if x['errors']]}

def write(root,report):
    with tempfile.NamedTemporaryFile('w',dir=root,encoding='utf8',delete=False) as f:json.dump(report,f,ensure_ascii=False,indent=2)
    os.replace(f.name,root/'结构验收.json')
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('plan',type=Path);parser.add_argument('root',type=Path);args=parser.parse_args()
    report=audit(json.loads(args.plan.read_text(encoding='utf-8-sig')),args.root);write(args.root,report);print('检查',len(report['items']),'项，需复核',report['retry']);sys.exit(int(bool(report['retry'])))
