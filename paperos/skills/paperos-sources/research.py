"""Build a per-job reading list and check the evidence matrix locally."""
import sys,json,csv,re,unicodedata
from pathlib import Path
from urllib.parse import urlsplit

def norm(v):return re.sub(r'[^a-z0-9一-龥]','',unicodedata.normalize('NFKC',v).lower())
def prepare(jobs):
    examples=json.loads(Path(__file__).with_name('examples.json').read_text(encoding='utf8'))
    output=[]
    for j in jobs:
        t=j['type']+' '+j['title']+' '+j.get('requirement','');topics=[]
        for pattern,topic in [('课程|结课','课程'),('答辩|毕业|开题','答辩'),('赛|挑战杯|路演','竞赛'),('库存|补货|订货','库存'),('情绪劳动|倦怠|扮演','情绪劳动')]:
            if re.search(pattern,t):topics.append(topic)
        if j.get('research')=='local':
            output.append(dict(id=j['id'],title=j['title'],mode='local',directions=[],examples=[]));continue
        if '竞赛' in topics and '答辩' in topics:topics.remove('答辩')
        queries=['研究综述 分歧','研究方法 样本 变量','实证 局限 对照']
        if j.get('ppt_review'):
            stage={'proposal':'开题答辩 研究计划 拟写章节','final':'毕业答辩 研究结果 证据和局限'}.get(j['ppt_review']['phase'],'同类演示')
            queries[:0]=['本校 本专业 '+stage+' 评分标准 学校母版','同专业 相近课题 '+stage+' 优秀 PPT 完整实稿','高校 优秀展示 评优公示 '+stage+' 答辩课件']
        if j.get('benchmark'):queries[:0]=['研究对象 核心问题 本科毕业论文 全文','相邻主题 研究方法 硕士学位论文 高校机构库']
        if re.search(r'实训报告|实验报告|实习报告', t) and not re.search(r'毕业论文|学位论文', t):
            queries[:0]=['同专业 优秀实训报告 评分标准 完整样例','实训报告 结构 原始记录 复盘 示范']
        elif re.search(r'调研报告|调查报告|社会实践', t) and not re.search(r'毕业论文|学位论文', t):
            queries[:0]=['同类型 真实调研报告 样本 问卷 统计分析 范文','高校 社会实践 优秀调研报告 公示全文']
        elif re.search(r'外文翻译|英文翻译', t):
            queries[:0]=['学校 外文翻译 模板 往届优秀译稿 对照']
        elif re.search(r'课程作业|结课作业|课程论文|案例分析', t) and not re.search(r'毕业论文|学位论文', t):
            queries[:0]=['同课程 高分作业 教师示例 评分点 对照范文']
        elif re.search(r'工科毕业设计|单片机|STM32|FPGA|控制系统|嵌入式', t, re.I) and re.search(r'毕业|毕设|设计', t):
            queries[:0]=['相近 工科毕业设计 原理图 程序流程图 测试记录 全文']
        if '竞赛' in topics:queries+=['赛事全称 年份 赛道 组别 官方评审细则','同赛道 公示 获奖项目 演示']
        if '答辩' in topics:queries+=['本学院 届次 答辩通知 陈述时间 评分表']
        output.append(dict(id=j['id'],title=j['title'],mode=j.get('research','standard'),directions=queries,examples=[x for x in examples if x['topic'] in topics]))
    return output
fields='id title author year source url doi level location method limit use'.split()
def check(jobs,rows,out):
    seen={j['id']:set() for j in jobs};counts={k:0 for k in seen};errors=[];accepted=[]
    for i,r in enumerate(rows,1):
        try:
            if not isinstance(r,dict) or any(not isinstance(r.get(f),str) or not r[f].strip() for f in fields if f!='doi'):raise ValueError('字段缺失')
            k=r['id'];u=urlsplit(r['url']);doi=re.sub(r'^https?://doi.org/','',str(r.get('doi','')).strip().lower())
            if k not in seen or u.scheme not in ['http','https'] or not u.hostname or u.username or not re.fullmatch(r'\d{4}',r['year']):raise ValueError('编号、年份或链接不合法')
            if doi and not re.fullmatch(r'10\.\d{4,9}/\S+',doi):raise ValueError('DOI 格式异常')
            if r['level'] not in ['全文','摘要','官方规则','公开案例']:raise ValueError('搜索片段、仅题录和未读资料不计入')
            keys={'t:'+norm(r['title']),'u:'+r['url'].split('#')[0].rstrip('/')}
            if doi:keys.add('d:'+doi)
            if keys&seen[k]:raise ValueError('同题重复来源')
            seen[k]|=keys;counts[k]+=1;accepted.append(r)
        except ValueError as e:errors.append([i,str(e)])
    for k,n in counts.items():
        if not n:errors.append([k,'尚无可列入对照表的来源'])
    def cell(v):
        s=str(v);return "'"+s if s.lstrip().startswith(('=','+','-','@')) else s
    with out.open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f);w.writerow('题号 题名 作者或机构 年份 刊物或发布方 链接 DOI 阅读范围 定位 方法或评分点 局限 用于哪一段或哪一页'.split())
        for r in accepted:w.writerow([cell(r.get(x,'')) for x in fields])
    return dict(counts=counts,issues=errors,notice='仅校验记录结构和重复项，原文及适用性须另核。')
if __name__=='__main__':
    jobs=json.loads(Path(sys.argv[1]).read_text(encoding='utf-8-sig'))
    if len(sys.argv)==2:Path('调研路线.json').write_text(json.dumps(prepare(jobs),ensure_ascii=False,indent=2),encoding='utf8')
    else:
        r=check(jobs,json.loads(Path(sys.argv[2]).read_text(encoding='utf-8-sig')),Path('文献与方法对照.csv'));print(json.dumps(r,ensure_ascii=False));sys.exit(bool(r['issues']))
