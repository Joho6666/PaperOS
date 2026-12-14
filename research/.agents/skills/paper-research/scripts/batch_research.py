"""Run independent, local-only checks. No report submission or remote requests."""
import argparse, hashlib, json, re, tempfile
from pathlib import Path
from collections import Counter
from analyze_data import analyze
from audit_sources import audit
from discipline import inspect
from normalize_sources import normalize


def save(path, obj):
    data = json.dumps(obj,ensure_ascii=False,indent=2,allow_nan=False)
    tmp = path.with_suffix('.part')
    tmp.write_text(data,encoding='utf8')
    tmp.replace(path)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def process(job, base, target, record):
    unknown=set(job)-{'id','project','data','analysis','packet','docx','format','discipline','materials','searches'}
    if unknown or not any(k in job for k in ('data','packet','docx','discipline','searches')):
        raise ValueError('检查任务字段 '+str(sorted(unknown)))
    if ('analysis' in job)!=('data' in job) or ('format' in job and 'docx' not in job):
        raise ValueError('数据与分析配置需成对，排版需有文档')
    if 'searches' in job:
        receipts=[]
        entries=job['searches']
        if not isinstance(entries,list) or not entries or not job.get('project'):
            raise ValueError('searches 需非空回执路径列表和 project 名称')
        for i,entry in enumerate(entries,1):
            key='search-'+str(i)
            try:
                rel=Path(entry)
                path=(base/rel).resolve()
                if rel.is_absolute() or not path.is_relative_to(base) or not path.is_file():
                    raise ValueError('检索回执超出目录或不存在')
                raw=path.read_bytes()
                record['inputs'][key]=hashlib.sha256(raw).hexdigest()
                obj=json.loads(raw.decode('utf-8-sig'))
                normalize([obj],job['project'])
                receipts.append(obj)
            except Exception as e:
                record['errors'][key]=str(e)
        if receipts:
            candidates=normalize(receipts,job['project'])
            candidates['files']=[name for i,name in enumerate(entries,1) if 'search-'+str(i) not in record['errors']]
            save(target/'candidates.json',candidates)
            record['review'].append('待核对候选书目 '+str(candidates['count'])+' 条，查看检索回执与跳过记录')
    packet = {}
    for key in ('data','packet','docx'):
        if key not in job:
            continue
        try:
            rel = Path(job[key])
            path = (base/rel).resolve()
            if rel.is_absolute() or not path.is_relative_to(base) or not path.is_file():
                raise ValueError('文件不存在或超出清单目录')
            record['inputs'][key] = digest(path)
            if key=='data':
                result = analyze(path,**job['analysis'])
                result['options'] = job['analysis']
                record['review'].extend(result['warnings'])
                save(target/'analysis.json',result)
            if key=='packet':
                obj = json.loads(path.read_text('utf-8-sig'))
                packet = obj.get('packet',obj)
                name = job['project']
                if not name or packet['project']['title']!=name or any(x['project']!=name for field in ('sources','data') for x in packet.get(field,[])):
                    raise ValueError('研究包与项目不匹配')
                result = audit(packet,name)
                if not result['ready']:
                    record['review'].append('来源需复核')
                save(target/'sources.json',result)
            if key=='docx':
                from audit_docx import audit_doc
                result = audit_doc(path)
                save(target/'audit.json',result)
                if any(result[k] for k in ('warnings','uncited','missingReferences','duplicateReferences')):
                    record['review'].append('请查看 audit.json 中的引用或结构问题')
                if 'format' in job:
                    from format_docx import format_doc
                    out = target/'formatted.docx'
                    opts=dict(job['format'])
                    if 'template_path' in opts:
                        rel=Path(opts['template_path'])
                        template=(base/rel).resolve()
                        if rel.is_absolute() or not template.is_relative_to(base) or not template.is_file() or template==path:
                            raise ValueError('模板须为清单目录内独立的学校文件')
                        opts['template_path']=template
                        if set(opts)&{'line_spacing','font','size','heading_font'}:
                            raise ValueError('模板模式请移除通用字体、字号、行距参数')
                    info = format_doc(path,out,**opts)
                    if info['template']:
                        record['inputs']['template']=info['template']['sha256']
                        record['review'].append('请人工核对学校规范、封面、目录和分页')
                    info['options'] = job['format']
                    if audit_doc(out)!=result:
                        raise ValueError('排版前后审计不一致')
                    record['review'].extend(info['warnings'])
                    save(target/'format.json',info)
            if digest(path)!=record['inputs'][key]:
                raise ValueError('处理期间输入发生变化，需重新运行')
        except Exception as e:
            record['errors'][key] = f'{type(e).__name__} {e}'
            if key=='docx':
                (target/'formatted.docx').unlink(missing_ok=True)
    if 'packet' not in record['errors'] and ('discipline' in job or 'materials' in job or packet.get('project',{}).get('discipline')):
        try:
            guide = inspect(job,packet,base)
            save(target/'discipline.json',guide)
            if 'guide' in guide:
                import csv
                with (target/'worksheet.csv').open('x',encoding='utf-8-sig',newline='') as f:
                    csv.writer(f).writerow(guide['guide']['fields'])
                record['skill']=guide['skill']
            record['review'].extend(guide['review'])
        except Exception as e:
            record['errors']['discipline'] = str(e)
    if 'packet' not in record['errors'] and 'docx' in record['inputs'] and 'docx' not in record['errors']:
        active=packet.get('project',{}).get('draft') or {}
        selected=target/'formatted.docx'
        name=selected.name if selected.exists() else Path(job['docx']).name
        sha=digest(selected) if selected.exists() else record['inputs']['docx']
        record['manuscript']=dict(file_name=name,sha256=sha)
        if packet and active.get('sha256')!=sha:
            record['review'].append('研究包未绑定本次输出稿件，请重新登记，勿沿用旧报告')
    record['outputs'] = {p.name:digest(p) for p in target.iterdir() if p.is_file()}


def run(config, output, only=None):
    config = Path(config).resolve()
    jobs = json.loads(config.read_text('utf-8-sig'))['projects']
    if not isinstance(jobs,list) or not jobs:
        raise ValueError('projects 不能为空')
    ids = [j.get('id','') if isinstance(j,dict) and isinstance(j.get('id'),str) else '' for j in jobs]
    counts = Counter(k.casefold() for k in ids)
    if only is not None and only not in ids:
        raise ValueError('指定的项目不存在')
    output = Path(output).resolve()
    output.mkdir(parents=True,exist_ok=True)
    root = Path(tempfile.mkdtemp(prefix='run-',dir=output))
    manifest = dict(configSHA256=digest(config),projects=[])
    for i,(key,job) in enumerate(zip(ids,jobs),1):
        if only is not None and key!=only:
            continue
        record = dict(index=i,id=key,inputs={},review=[],errors={})
        manifest['projects'].append(record)
        try:
            if not re.fullmatch(r'[A-Za-z0-9_\-\u4e00-\u9fff]{1,64}',key) or counts[key.casefold()]!=1:
                raise ValueError('项目 ID 无效或重复')
            target = root/key
            target.mkdir()
            process(job,config.parent,target,record)
        except Exception as e:
            record['errors']['project'] = str(e)
        record['status'] = 'failed' if record['errors'] else 'review' if record['review'] else 'processed'
        save(root/'manifest.json',manifest)
    return root,manifest

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('config',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--only')
    root,manifest=run(**vars(parser.parse_args()))
    print(root/'manifest.json')
    for row in manifest['projects']:
        print(row['index'],repr(row['id']),row['status'],row['errors'])
    raise SystemExit(int(any(r['errors'] for r in manifest['projects'])))
