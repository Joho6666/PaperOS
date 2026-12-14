"""Resolve an exact discipline or alias and inventory local evidence files."""
import hashlib, json, argparse
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[1]/'references/disciplines.json'
ROUTER=json.loads((SOURCE.parent/'discipline-router.json').read_text('utf8'))
GUIDES=json.loads(SOURCE.read_text('utf8'))
for key,slug in ROUTER.items():
    folder=SOURCE.parents[2]/slug
    if folder.is_dir():
        item=json.loads((folder/'references/knowledge.json').read_text('utf8'))
        if item['skill']!=slug or item['discipline']!=key:
            raise ValueError('专业与 Skill 不匹配 '+key)
        item['instructions']=(folder/'SKILL.md').read_text('utf8').split('---',2)[2].strip()
        GUIDES[key]=item
INDEX = {term: key for key,g in GUIDES.items() for term in [key]+g['aliases']}


MAJORS=json.loads((SOURCE.parent/'major-index.json').read_text('utf8'))
CATALOG={}
for code,(title,key,family,area,level) in MAJORS.items():
    for term in (title,code,code.rstrip('TK')):
        if term in INDEX and INDEX[term]!=key:raise ValueError('专业冲突 '+term)
        INDEX[term]=key
        CATALOG[term]=dict(code=code,title=title,family=family,area=area,level=level)

def resolve(name):
    return INDEX.get((name or '').strip().upper())


def inspect(job, packet, base):
    declared = (job.get('discipline') or '').strip()
    actual = (packet.get('project',{}).get('discipline') or '').strip()
    if declared and actual and (resolve(declared) or declared)!=(resolve(actual) or actual):
        raise ValueError('清单和研究包的专业不一致，请核对')
    left,right=[CATALOG.get(x.upper()) for x in (declared,actual)]
    if left and right and left['code']!=right['code']:
        raise ValueError('同一指南下的不同专业不能混用')
    name = resolve(declared or actual)
    if not name:
        return {'discipline':declared or actual,'review':['未匹配专业，请人工选择研究方法']}
    guide = GUIDES[name]
    materials = job.get('materials',{})
    if not isinstance(materials,dict) or set(materials)-set(guide['materials']):
        raise ValueError('材料名需与所选示例的材料清单一致')
    result = dict(discipline=name,skill=guide['skill'],guide=guide,files={},review=[],missing=[],
                  notice='材料仅核对文件存在性，研究示例须按实际课题调整。')
    result['major']=right or left
    if result['major'] and result['major']['level']=='共用指南':
        result['review'].append('共用'+name+'指南，请核对实际专业的方法和底稿字段')
    for item in guide['materials']:
        if item not in materials:
            result['missing'].append(item)
            continue
        rel = Path(materials[item])
        path = (base/rel).resolve()
        if rel.is_absolute() or not path.is_relative_to(base):
            raise ValueError('材料路径超出清单目录')
        if not path.is_file() or not path.stat().st_size:
            result['missing'].append(item)
            continue
        h = hashlib.sha256()
        with path.open('rb') as stream:
            for block in iter(lambda:stream.read(1024*1024),b''):
                h.update(block)
        result['files'][item] = h.hexdigest()
    if result['missing']:
        result['review'].append('示例材料未登记或为空，请判断是否适用并补充 '+'、'.join(result['missing']))
    if len(set(result['files'].values()))<len(result['files']):
        result['review'].append('多项材料内容相同，请核对是否为同一份合并底稿')
    if packet:
        variables = {v['name'] for d in packet.get('data',[]) for v in d.get('variables',[])}
        result['unmappedTemplateVariables'] = [v for v in guide['templateVariables'] if v not in variables]
        if result['unmappedTemplateVariables']:
            result['review'].append('对照实际数据字典核查模板字段，按课题取舍')
    return result

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('discipline',nargs='?')
    args=parser.parse_args()
    if not args.discipline:
        print('、'.join(GUIDES))
    else:
        key=resolve(args.discipline)
        if not key:
            parser.error('未匹配专业，请查看可用列表')
        print(json.dumps(dict(GUIDES[key],major=CATALOG.get(args.discipline.strip().upper())),ensure_ascii=False,indent=2))
