"""Extract the two aligned columns of the Ministry's 2026 undergraduate catalogue."""
import json, re, pymupdf
from pathlib import Path
base=Path(__file__).resolve().parent
pdf=pymupdf.open(base/'moe2026.pdf')
result={}
for page in list(pdf)[2:]:
    rows=[(l['bbox'][1],l['bbox'][0],''.join(''.join(x['text'] for x in l['spans']).split())) for b in page.get_text('dict')['blocks'] for l in b.get('lines',[])]
    for y,x,code in sorted(rows):
        if x>190 or not re.fullmatch(r'(?:\d{2}|\d{4}|\d{6,7}[TK]*)',code):continue
        parts=sorted((u,t) for v,u,t in rows if abs(v-y)<6 and u>190 and t)
        name=''.join(t for _,t in parts).split('（注')[0].split('(注')[0].replace('学科门类：','')
        if not name or len(name)>20 or code in result:print('check',page.number+1,code,name)
        result[code]=name
(base/'names.json').write_text(json.dumps(result,ensure_ascii=False,indent=1)+'\n')
