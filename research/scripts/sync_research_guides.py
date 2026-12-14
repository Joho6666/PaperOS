"""Validate independent professional Skills and embed a portable copy for the sandbox."""
import csv, json, re
from pathlib import Path
from urllib.parse import urlsplit

base=Path(__file__).resolve().parents[1]
root=base/'.agents/skills'
refs=root/'paper-research/references'
router=json.loads((refs/'discipline-router.json').read_text('utf8'))
seen=set()
guides={}
for key,slug in router.items():
    if not re.fullmatch('paper-[a-z-]+',slug):
        raise ValueError(slug)
    package=root/slug
    guide=json.loads((package/'references/knowledge.json').read_text('utf8'))
    skill=(package/'SKILL.md').read_text('utf8')
    if guide['skill']!=slug or guide['discipline']!=key or f'\nname: {slug}\n' not in skill:
        raise ValueError('专业与 Skill 不匹配 '+slug)
    for term in [key]+guide['aliases']:
        if not term.strip() or term in seen:
            raise ValueError('专业别名冲突 '+term)
        seen.add(term)
    urls=[urlsplit(x['url']) for x in guide['references']]
    if len(set(urls))<2 or any(u.scheme not in ('http','https') or not u.hostname or u.username for u in urls):
        raise ValueError('来源地址异常 '+slug)
    with (package/'assets/worksheet.csv').open(encoding='utf-8-sig') as f:
        if list(csv.reader(f))!=[guide['fields']]:
            raise ValueError('底稿与知识库字段不一致 '+slug)
    guide['instructions']=skill.split('---',2)[2].strip()
    guides[key]=guide
entry=base/'joho-research/main.js'
marker='// GENERATED DISCIPLINES FROM SKILL\n'
raw=entry.read_text('utf8').split(marker)[0].rstrip()
payload=json.dumps(guides,ensure_ascii=False,indent=2)
(refs/'disciplines.json').write_text(payload+'\n',encoding='utf8')
catalog=json.loads((refs/'major-index.json').read_text('utf8'))
for code,(title,key,*_) in catalog.items():
    if key not in guides or any(title in [k]+g['aliases'] and key!=k for k,g in guides.items()):
        raise ValueError('目录映射冲突 '+title)
entry.write_text(raw+'\n'+marker+'const majorCatalog = '+json.dumps(catalog,ensure_ascii=False,separators=(',',':'))+';\nconst researchGuides = '+payload+';\n',encoding='utf8')
print(len(guides),'Skills,',len(seen),'names and aliases,',sum(len(g['references']) for g in guides.values()),'source entries')
