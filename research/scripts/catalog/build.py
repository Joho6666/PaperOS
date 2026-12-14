"""Build field-specific local packages and route the MOE 2026 name/code index."""
import csv, json, re
from pathlib import Path
base=Path(__file__).resolve().parent
root=base.parents[1]/'.agents/skills'
refs=root/'paper-research/references'
read=lambda p: json.loads(p.read_text('utf8'))
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
names=read(base/'names.json'); sources=read(base/'sources.json')
old=read(refs/'discipline-router.json');router={k:v for k,v in old.items() if k in '犯罪学 法学 国际商务 管理学 经济学 教育学 计算机 护理 医学 新闻传播 会计 金融 市场营销'.split()}
routes={'0201':'经济学','0203':'金融','0204':'国际商务','0301':'法学','0401':'教育学','0503':'新闻传播','0809':'计算机','1002':'医学','1011':'护理','1202':'管理学'}
rows=[]
for file in ['engineering','science','humanities','specialties']:
    for line in (base/(file+'.txt')).read_text().splitlines():
        code,k,slug,alias,focus,raw,method,risk,links=line.split('|')
        fields=raw.split(',');name='paper-'+slug;folder=root/name
        assert k not in router and name not in router.values() and re.fullmatch('[a-z-]+',name)
        if folder.exists() and old.get(k)!=name:raise ValueError('目录已存在 '+name)
        routes[code]=k;router[k]=name
        rows.append((code,k,name,alias,focus,fields,method,risk,links))
for k,name in list(router.items())[:13]:
    p=root/name/'references/knowledge.json';g=read(p)
    if k=='计算机' and '软件工程' in g['aliases']:
        g['aliases'].remove('软件工程');dump(p,g)
    for a in [k]+g['aliases']:
        for code,v in names.items():
            if v==a and len(code)>5:routes[code.rstrip('TK')]=k
routes.update({'030303':'民族学','050106':'语言学','071203':'数据科学','071004':'生态学','080706':'电子信息','080907':'人工智能','080911':'信息安全','080807':'人工智能','080214':'车辆工程','080216':'车辆工程','080220':'农业工程','120108':'数据科学','120109':'审计学','120110':'金融','120208':'会计','120213':'会计','120214':'市场营销','120218':'审计学','140001':'机器人工程','140003':'航空航天','140004':'集成电路','140007':'生物医学工程','140008':'数据科学','140009':'医学技术','140010':'生物医学工程','140011':'生物医学工程','140013':'生物医学工程','140014':'物联网','140015':'地质工程','0502106':'语言学','0502107':'语言学','0502105':'翻译','0502104':'政治学','050262':'英语','060104':'考古学','030611':'犯罪学','080303':'仪器科学'})
applied={line.split('|')[0]:line.split('|')[1:] for line in (base/'applied.txt').read_text().splitlines()}
assert set(applied)<=set(router)
for code,k,name,alias,focus,fields,method,risk,links in rows:
    folder=root/name
    for sub in ['references','agents','assets']:(folder/sub).mkdir(parents=True,exist_ok=True)
    pairs=[dict(sources[int(i)],use='按题目核查资料的定义、适用范围与版本。',basis='公开检索摘要与入口，正式引用前须回查原文',checked='2026-12-14') for i in links.split(',')]
    a,b=fields[0],fields[-1]
    layout=f'以{a}为索引，单列{b}和出处。'
    layout+=('图表注明单位、版本与工况，原始记录和派生量分列。' if code[:2] in ('07','08','09','10','14') else '引文保留页码或时间码，分开记录材料与解释。')
    deliverable=focus+'底稿'
    g=dict(aliases=[alias],discipline=k,skill=name,focus=focus,fields=fields,deliverable=deliverable,
      question=f'研究{focus}时，如何从{a}追溯到{b}，哪些记录不能直接比较？',queries=[f'{k} AND {focus}',f'{focus} AND {b}'],
      method=method+'。',risk=risk+'。',layout=layout,materials=[a+'来源记录',focus+'工作表',b+'复核说明'],
      templateVariables=fields,scenarios=[dict(topic='整理'+focus+'的证据',procedure=method+'。'),dict(topic='检查结论适用条件',procedure=risk+'。')],
      checks=[f'{a}与{fields[1]}能否定位到同一份原始材料？',f'调整{fields[2]}的口径后，{b}的解释是否仍然成立？'],
      example=f'抽取一条{a}记录，沿“'+ ' → '.join(fields)+'”回查。遇到无法核实的环节就标明缺口。',references=pairs)
    if k in applied:
        topic,question,procedure,example,mats,c1,c2,en=applied[k]
        g.update(question=question,example=example,materials=mats.split(','),checks=[c1,c2],queries=[g['queries'][0],en])
        g['scenarios'].append(dict(topic=topic,procedure=procedure))
    if k=='软件工程':g['materials']=['环境与版本清单','可复现实验脚本','原始测试日志']
    dump(folder/'references/knowledge.json',g)
    with (folder/'assets/worksheet.csv').open('w',encoding='utf-8-sig',newline='') as f:csv.writer(f).writerow(fields)
    (folder/'SKILL.md').write_text(f'''---
name: {name}
description: {k}论文与课程设计中的{focus}，适用于研究设计、证据整理和{b}复核。
---

# {k} · {focus}

先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。

## 整理{deliverable}

{method}。用[空白表格](assets/worksheet.csv)记录{'、'.join(fields)}。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。

## 练习问题

{g['question']} {g['example']}

## 复核

{risk}。{layout}先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。
''',encoding='utf8')
    (folder/'agents/openai.yaml').write_text(f'interface:\n  display_name: "{k}研究"\n  short_description: "{focus}的证据整理、方法选择与复核"\n  default_prompt: "使用 ${name} 复核{focus}并整理底稿。"\n'.replace(chr(0),'$'))
index={}
for code,title in names.items():
    if len(code)<6:continue
    c=code.rstrip('TK');family=c[:4];key=routes.get(c,routes[family]);assert key in router
    index[code]=[title,key,names.get(family,'交叉学科'),names[c[:2]],'同名指南' if title==key else '共用指南']
assert len(index)==883 and len(set(v[0] for v in index.values()))==883
assert set(router)==set(x[1] for x in index.values()),set(router)-set(x[1] for x in index.values())
dump(refs/'discipline-router.json',router);dump(refs/'major-index.json',index)
print('Skill count',len(router),'MOE majors',len(index))
