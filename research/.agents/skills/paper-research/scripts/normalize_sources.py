#!/usr/bin/env python3
"""Convert Crossref, Cindy ARS and ordinary JSON search receipts to candidate cards."""
import argparse, datetime, json, re, sys, unicodedata
from pathlib import Path


def scalar(x):
    if isinstance(x,list):
        return next((scalar(v) for v in x if scalar(v)), '')
    return str(x).strip() if isinstance(x,(str,int)) else ''


def authors(values):
    if not isinstance(values,list):
        values=[values]
    names=[]
    for v in values:
        if isinstance(v,dict):
            v=v.get('name') or ' '.join(filter(None,[scalar(v.get(k)) for k in ('given','family','suffix')]))
        if scalar(v):
            names.append(scalar(v))
    return '; '.join(names)


def year(x):
    values=[x.get('year'),x.get('publishedYear')]
    for k in ('published','published-print','published-online','issued'):
        try:
            values.append(x[k]['date-parts'][0][0])
        except (KeyError,IndexError,TypeError):
            pass
    return next((int(y) for y in values if re.fullmatch(r'[1-9]\d{3}',str(y))),None)


def unpack(raw,project):
    meta={}
    while isinstance(raw,dict):
        if raw.get('ok') is False or raw.get('status')=='failed' or raw.get('error'):
            raise ValueError('检索服务返回错误，保留原回执后重查')
        if raw.get('project') and raw['project']!=project:
            raise ValueError('检索回执项目不一致')
        for k in ('query','source','retrievedAt'):
            if scalar(raw.get(k)):
                meta[k]=scalar(raw[k])
        if 'title' in raw and ('doi' in raw or 'DOI' in raw or 'url' in raw):
            return [raw],meta
        wrapper=next((k for k in ('papers','items','results','sources','result','message') if k in raw),None)
        if not wrapper:
            raise ValueError('未识别的检索回执结构')
        raw=raw[wrapper]
    if not isinstance(raw,list):
        raise ValueError('检索回执缺少结果列表')
    return raw,meta


def card(x,meta,project):
    title=scalar(x.get('title') or x.get('name'))
    url=scalar(x.get('url') or x.get('URL') or x.get('link'))
    doi=scalar(x.get('doi') or x.get('DOI'))
    if not doi and re.match(r'https?://(?:dx\.)?doi\.org/',url,re.I):
        doi=url.split('?',1)[0].split('#',1)[0]
    doi=re.sub(r'^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)','',doi,flags=re.I).lower()
    flags=[]
    if doi and not re.fullmatch(r'10\.\d{4,9}/\S+',doi):
        flags.append('DOI 格式待查')
    if re.match(r'^(?:review of\b|peer review\b|faculty opinions recommendation|recommendation of\b|correction to\b|erratum\b|retraction\b|撤稿|勘误)',title,re.I) or x.get('type') in ('peer-review','peer-review-report'):
        flags.append('可能为评议、推荐或更正记录，请核对原作')
    return dict(project=project,title=title,authors=authors(x.get('authors') or x.get('author')),
                year=year(x),doi=doi,url=url,journal=scalar(x.get('journal') or x.get('container-title')),
                volume=scalar(x.get('volume')),issue=scalar(x.get('issue')),page=scalar(x.get('page')),
                publisher=scalar(x.get('publisher')),sourceType=scalar(x.get('type')),
                note=scalar(x.get('note') or x.get('snippet') or x.get('abstract') or x.get('summary'))[:800],
                query=scalar(x.get('query')) or meta.get('query',''),provider=scalar(x.get('provider')) or meta.get('source',''),
                retrievedAt=scalar(x.get('retrievedAt')) or meta.get('retrievedAt',''),
                verified=False,flags=flags)


def normalize(receipts,project):
    if not isinstance(project,str) or not project.strip():
        raise ValueError('项目名不能为空')
    sources,skipped,searches=[],[],[]
    dois,titles={},{}
    for index,receipt in enumerate(receipts,1):
        rows,meta=unpack(receipt,project)
        if any(isinstance(x,dict) and x.get('project') and x['project']!=project for x in rows):
            raise ValueError('文献所属项目与目标不一致')
        searches.append(dict(meta,received=len(rows)))
        for n,x in enumerate(rows,1):
            location=dict(receipt=index,row=n)
            c=card(x,meta,project) if isinstance(x,dict) else None
            if not c or not c['title']:
                skipped.append(dict(location,reason='缺少题名'))
                continue
            key=''.join(unicodedata.normalize('NFKC',c['title']).lower().split())
            doi=c['doi']
            prior=dois.get(doi) if doi else None
            same=titles.get(key)
            if prior is not None or (same is not None and not (doi and same['doi'])):
                match=prior or same
                skipped.append(dict(location,reason='重复 DOI' if prior else '题名相同，需核对',title=c['title'],doi=doi,matched=match['title']))
                if prior and key!=''.join(unicodedata.normalize('NFKC',prior['title']).lower().split()):
                    prior['flags'].append('同 DOI 题名不同，请查原始记录')
                continue
            if same is not None:
                for item in [same,c]:
                    item['flags'].append('同名不同 DOI，请核对版本')
            if doi:
                dois[doi]=c
            titles[key]=c
            sources.append(c)
    return dict(project=project,sources=sources,count=len(sources),skipped=skipped,searches=searches,
                normalizedAt=datetime.datetime.now().astimezone().isoformat(),notice='候选书目待核对原文和出处')


def main():
    p=argparse.ArgumentParser()
    p.add_argument('input',nargs='+')
    p.add_argument('--project',required=True)
    a=p.parse_args()
    data=[json.load(sys.stdin) if s=='-' else json.loads(Path(s).read_text('utf-8-sig')) for s in a.input]
    print(json.dumps(normalize(data,a.project),ensure_ascii=False,indent=2))

if __name__=='__main__':main()
