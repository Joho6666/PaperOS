#!/usr/bin/env python3
import json, sys, re, datetime
from urllib.parse import urlsplit
from collections import Counter

def audit(data, project):
    xs=[x for x in data.get('sources',[]) if x.get('project')==project]
    titles=[''.join(str(x.get('title') or '').lower().split()) for x in xs]
    counts=Counter(titles)
    duplicates=sorted({x for x,n in counts.items() if x and n>1})
    def valid(x):
        try:
            u=urlsplit(str(x))
            return u.scheme in ('http','https') and u.hostname and not u.username and not u.password
        except ValueError: return False
    metadata=[x.get('title','') for x in xs if not str(x.get('title') or '').strip() or not str(x.get('authors') or '').strip() or type(x.get('year'))!=int or not 0<x['year']<=datetime.date.today().year+1]
    dois=Counter(re.sub(r'^https?://doi[.]org/', '', str(x['doi']).lower().strip()) for x in xs if x.get('doi'))
    duplicates.extend(k for k,v in dois.items() if v>1)
    missing=[x.get('title','') for x in xs if not (re.fullmatch(r'10\.\d{4,9}/\S+',str(x.get('doi'))) or valid(x.get('doi')) or valid(x.get('url')))]
    unverified=[x.get('title','') for x in xs if not (x.get('verified') is True and str(x.get('verifiedAt') or '').strip() and str(x.get('reviewEvidence') or '').strip())]
    return {'project':project,'total':len(xs),'duplicates':duplicates,'missingLocator':missing,'unverified':unverified,'missingMetadata':metadata,'ready':bool(xs) and not metadata and not duplicates and not missing and not unverified}
if __name__=='__main__':
    if len(sys.argv)!=3: raise SystemExit('usage: audit_sources.py data.json project')
    print(json.dumps(audit(json.load(open(sys.argv[1],encoding='utf8')),sys.argv[2]),ensure_ascii=False,indent=2))
