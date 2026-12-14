"""Check thesis candidates against source text and write per-job comparison cards."""
import json,re,sys,datetime
from pathlib import Path
from urllib.parse import urlsplit
from library import norm,extract,digest

def clean(v):return v.strip() if isinstance(v,str) else ''
def required(row,keys):
    for k in keys.split():
        if not clean(row.get(k)):raise ValueError('缺少 '+k)

def evaluate(row,folder):
    required(row,'title level')
    if row['level']!='全文':raise ValueError('只取得'+row['level']+'，不能拆解正文')
    required(row,'author school degree year url')
    if row['degree'] not in ['本科','硕士'] or not re.fullmatch('[12][0-9]{3}',row['year']) or int(row['year'])>datetime.date.today().year:raise ValueError('学位或年份不符')
    u=urlsplit(row['url'])
    if row['url']!='本地附件' and (u.scheme not in ('http','https') or not u.hostname or u.username):raise ValueError('缺少可回访的出处')
    required(row,'file question method boundary')
    p=folder/row['file']
    if not p.resolve().is_relative_to(folder.resolve()) or not p.is_file() or p.is_symlink():raise ValueError('原文不在候选清单所在目录内')
    if p.suffix.lower() not in ['.docx','.pdf','.txt','.md']:raise ValueError('需 PDF、Word 或文本原文')
    if p.stat().st_size>50*1024**2:raise ValueError('文件过大')
    if p.suffix.lower()=='.pdf':
        from pypdf import PdfReader
        pages={'页'+str(i):norm(x.extract_text() or '') for i,x in enumerate(PdfReader(p).pages,1)}
    else:pages={k:norm(v) for k,v in extract(p)}
    body=''.join(pages.values());front=body[:8500]
    if len(body)<3000 or not re.search('参考文献|參考文獻|references',body[-15000:]):raise ValueError('原文篇幅或参考文献不足，需核实全文')
    for k in ['title','author','year']:
        if not norm(row[k]) or norm(row[k]) not in front:raise ValueError('首页信息未匹配 '+k)
    school_key=norm(row['school'])
    if not school_key:raise ValueError('首页信息未匹配 school')
    if school_key in front:school_loc='front'
    elif school_key in body[-6000:]:school_loc='tail'
    elif school_key in body:school_loc='body'
    else:raise ValueError('正文未匹配 school')
    if not re.search('本科|学士|學士' if row['degree']=='本科' else '硕士|碩士|mba学位|master',front):raise ValueError('未匹配学位标识')
    parts=row.get('parts');locations=set();labels=set();notes=[]
    if not isinstance(parts,list):raise ValueError('缺分章对照')
    for a in parts:
        if not isinstance(a,dict):raise ValueError('章节记录格式错误')
        required(a,'kind location anchor use need')
        pos=a['location'];anchor=norm(a['anchor'])
        if len(anchor)<5 or len(anchor)>65 or anchor not in pages.get(pos,''):raise ValueError(pos+' 定位短语与原文不符')
        locations.add(pos);labels.add(a['kind']);notes.append({k:a[k] for k in ['kind','location','use','need']})
    if len(locations)<3 or not {'方法','分析','局限'}<=labels:raise ValueError('需在不同位置核对方法、分析和局限')
    fit=row.get('fit',{})
    if not isinstance(fit,dict) or set(fit)!={'对象','问题','方法'} or not all(type(v)==int and 0<=v<=2 for v in fit.values()):raise ValueError('需逐项评估对象、问题、方法')
    required(row,'why')
    if not fit['问题'] or sum(fit.values())<4:raise ValueError('相关性不足')
    return dict(**{k:row[k] for k in 'title author school year degree url question method boundary why fit'.split()},school_location=school_loc,sha256=digest(p),parts=notes,score=sum(fit.values()))

def evaluate_exemplar(row,folder):
    required(row,'title kind level award_evidence url borrow limit')
    if row['kind'] not in ('学校模板','中文开题全文','开题全文','英文工程提案','高校写作指南','优秀毕设展示','往届范文'):raise ValueError('范文类别无效')
    if row['level'] not in ('全文','模板','展示简介'):raise ValueError('范文阅读范围无效')
    if row['award_evidence'] not in ('明确评优','公开样例无评优证明'):raise ValueError('须明确标注评优证据')
    u=urlsplit(row['url'])
    if row['url']!='本地附件' and (u.scheme not in ('http','https') or not u.hostname or u.username):raise ValueError('缺少可回访范文出处')
    item={k:clean(row[k]) for k in ('title','kind','level','award_evidence','url','borrow','limit')}
    if clean(row.get('file')):
        p=folder/row['file']
        if not p.resolve().is_relative_to(folder.resolve()) or not p.is_file() or p.is_symlink():raise ValueError('范文原件不在目录内')
        item['file']=clean(row['file']);item['sha256']=digest(p)
        if clean(row.get('anchor')):
            if p.suffix.lower()=='.pdf':
                from pypdf import PdfReader
                raw=''.join(norm(x.extract_text() or '') for x in PdfReader(p).pages)
            elif p.suffix.lower()=='.docx':raw=''.join(norm(v) for _,v in extract(p))
            else:raw=norm(p.read_text(encoding='utf8',errors='ignore'))
            if norm(row['anchor']) not in raw:raise ValueError('范文定位短语未命中')
            item['anchor_ok']=True
    return item

def compare(job,entry,folder):
    result=dict(id=job['id'],title=job['title'],status='review',candidates=[],exemplars=[],queries=[],main=None)
    if not entry or entry.get('title')!=job['title']:result['reason']='清单缺失或题目不符';return result
    queries=entry.get('queries',[])
    if job.get('research')!='local' and (not isinstance(queries,list) or not any(clean(q) for q in queries)):
        result['reason']='缺少检索记录';return result
    result['queries']=[] if job.get('research')=='local' else queries
    options=[];seen=set();rows=entry.get('candidates',[])
    for r in rows if isinstance(rows,list) else []:
        if not isinstance(r,dict):continue
        info={k:clean(r.get(k)) for k in ['title','level','url']};result['candidates'].append(info)
        try:
            if job.get('research')!='local' and r.get('url')=='本地附件' and not clean(r.get('file')):raise ValueError('请提供本地原文')
            x=evaluate(r,folder);key=norm(x['title'])+norm(x['author'])
            if key in seen or x['sha256'] in seen:raise ValueError('重复来源')
            seen.update([key,x['sha256']]);options.append(x);info.update(result='定位已核对',score=x['score'],school_location=x['school_location'])
        except Exception as e:info['result']=str(e) if isinstance(e,ValueError) else '无法读取原文，需人工核对'
    for ex in entry.get('exemplars',[]) if isinstance(entry.get('exemplars'),list) else []:
        if not isinstance(ex,dict):continue
        try:
            item=evaluate_exemplar(ex,folder);item['result']='已核对'
        except Exception as e:
            item={k:clean(ex.get(k)) for k in ('title','kind','level','award_evidence','url')};item['result']=str(e) if isinstance(e,ValueError) else '范文核对失败'
        result['exemplars'].append(item)
    if options:
        result.update(status='matched',main=max(options,key=lambda x:(x['score'],x['fit']['问题'],x['year'])))
    else:result['reason']='未找到可核对的相关学位论文全文，只能列出候选与研究设计'
    return result

def render(r):
    lines=['# '+r['title']+' · 学位论文与范文对照','', '检索词：'+' / '.join(r['queries'] or ['仅检查所附资料']),'']
    x=r['main']
    if x:
        loc_note={'front':'封面/前文命中','tail':'文末履历/致谢命中（封面可能为校徽图片）','body':'正文命中'}.get(x.get('school_location','front'),'')
        lines.extend(['## 主要参考学位论文',f"{x['author']}：《{x['title']}》，{x['school']}（{loc_note}），{x['year']} 年，{x['degree']}。",x['url'],'',x['why'],'','研究问题：'+x['question'],'','研究方法：'+x['method'],'','适用边界：'+x['boundary'],''])
        for a in x['parts']:lines.extend(['### '+a['kind']+' · 原文第'+a['location'][1:]+{'页':'页','段':'段','行':'行'}[a['location'][0]],'',a['use'],'','本题需核实：'+a['need'],''])
    else:lines.append(r.get('reason','待复核'))
    lines+=['## 学位论文候选核对记录','']+['- '+v['title']+'（'+v['level']+'）'+v['result'] for v in r['candidates']]
    if r.get('exemplars'):
        cn_full=sum(1 for ex in r['exemplars'] if ex.get('kind') in ('中文开题全文','往届范文') and ex.get('level')=='全文' and ex.get('result')=='已核对')
        lines+=['','## 范文与同专业作品对照','']
        if not cn_full:lines.append('> 注意：当前未核对到中文开题报告正文全文，空白模板、作品简介或英文提案不可替代中文开题范文。')
        for ex in r['exemplars']:
            lines.append(f"- {ex.get('title','')}｜{ex.get('kind','')}｜{ex.get('level','')}｜{ex.get('award_evidence','')}｜{ex.get('result','')}")
            if ex.get('borrow'):lines.append(f"  - 借鉴点：{ex['borrow']}")
            if ex.get('limit'):lines.append(f"  - 边界与局限：{ex['limit']}")
    return '\n'.join(lines)+'\n'

def run(jobs,source,out):
    entries=json.loads(source.read_text(encoding='utf-8-sig'));issues=[]
    for j in jobs:
        if not j.get('benchmark'):continue
        key=j['id']
        if not re.fullmatch('0[1-9]|[1-3][0-9]|40',key):raise ValueError('编号无效')
        matches=[e for e in entries if isinstance(e,dict) and e.get('id')==key];r=compare(j,matches[0] if len(matches)==1 else None,source.parent)
        folder=out/key
        if folder.is_symlink():raise ValueError('无效输出目录')
        folder.mkdir(parents=True,exist_ok=True)
        for name,body in [('学位论文对照.json',json.dumps(r,ensure_ascii=False,indent=2)),('学位论文对照.md',render(r))]:
            if (folder/name).is_symlink():raise ValueError('无效文件')
            (folder/name).write_text(body,encoding='utf8')
        print(key,r['status'],r['main']['title'] if r['main'] else r['reason'])
        if not r['main']:issues.append(key)
    return issues
if __name__=='__main__':
    plan,source,out=map(Path,sys.argv[1:]);sys.exit(bool(run(json.loads(plan.read_text(encoding='utf-8-sig')),source,out)))
