import re,zipfile,xml.etree.ElementTree as ET
W='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
def content(p):return ''.join(t.text or '' for t in p.iter(W+'t')).strip()
def inspect_proposal(path,job):
    with zipfile.ZipFile(path) as z:
        d=ET.fromstring(z.read('word/document.xml'))
        styles={s.get(W+'styleId'):s for s in ET.fromstring(z.read('word/styles.xml')).findall(W+'style')}
    rules=job.get('proposal_rules',{})
    ps=list(d.iter(W+'p'));lines=[content(p) for p in ps];flags=[]
    school=any('桂林航天工业学院' in t for t in lines[:10]) and any('开题报告' in t for t in lines[:10])
    require=rules.get('headings',[])
    if school:
        require=require or ['一、本课题的目的及意义','二、国内外研究现状分析','三、本课题研究的主要内容','四、拟采用的研究思路（方法、技术路线、可行性论证等）','五、研究工作安排及进度','六、参考文献目录']
        if not all(any(x in l for l in lines) for x in ('指导教师意见','教研室审查意见','手写签名处')):flags.append('缺少签审栏')
        if not any('填写要求' in ''.join(l.split()) for l in lines):flags.append('缺填写要求')
        if any('需要补填与提交前核对事项' in l for l in lines):flags.append('提交核对清单混入正文')
    cursor=0
    for heading in require:
        if heading not in lines[cursor:]:flags.append('缺栏或顺序不符 '+heading)
        else:cursor=lines.index(heading,cursor)+1
    if len(list(d.iter(W+'tbl')))<rules.get('tables',2 if school else 0):flags.append('原表或附表数量不足')
    if len(list(d.iter(W+'drawing')))<rules.get('figures',0):flags.append('插图数量不足')
    if school and len(d.find(W+'body').findall(W+'tbl'))<2:flags.append('缺学校主表或审查表')
    inside=False;refs=[];cites=[]
    for p,t in zip(ps,lines):
        if re.fullmatch('(?:[一二三四五六七八九十]+、)?参考文献(?:目录)?',t):inside=True;continue
        if inside:
            m=re.match(r'\[([0-9]+)\]',t)
            if m:refs.append(int(m[1]))
            continue
        if rules.get('black',school) and (t in require or re.match('^[一二三四五六七八九十]+、',t)):
            sty=p.find(W+'pPr/'+W+'pStyle');base=styles.get(sty.get(W+'val')) if sty is not None else None
            for r in p.iter(W+'r'):
                c=r.find(W+'rPr/'+W+'color')
                if c is None and base is not None:c=base.find(W+'rPr/'+W+'color')
                if c is not None and c.get(W+'val') not in ('000000','auto'):flags.append('非黑色标题 '+t[:16]);break
        if rules.get('superscript',school):
            mask=[]
            for r in p.iter(W+'r'):
                va=r.find(W+'rPr/'+W+'vertAlign');mask.extend([va is not None and va.get(W+'val')=='superscript']*sum(len(x.text or '') for x in r.iter(W+'t')))
            raw=''.join(x.text or '' for x in p.iter(W+'t'))
            for m in re.finditer(r'\[([0-9]+)\]',raw):
                cites.append(int(m[1]))
                if not all(mask[m.start():m.end()]):flags.append('正文未上标 '+m[0])
    if len(refs)<rules.get('min_refs',10 if school else 0):flags.append('书目数量不足')
    if (school or rules.get('superscript')) and (list(dict.fromkeys(cites))!=refs or refs!=list(range(1,len(refs)+1))):flags.append('引文首引顺序与书目不一致，合并引文请人工核对')
    if rules.get('named_citations',school or '开题报告' in job.get('type','')):
        rev_start=next((i for i,l in enumerate(lines) if ('国内外研究现状' in l or '文献综述' in l) and len(l)<=30),None)
        if rev_start is not None:
            rev_end=next((i for i in range(rev_start+1,len(lines)) if re.match('^[三四五六]、',lines[i]) and len(lines[i])<=35),len(lines))
            rev_text='\n'.join(lines[rev_start+1:rev_end])
            rev_cites=list(re.finditer(r'\[([0-9]+)\]',rev_text))
            if rev_cites:
                named=sum(1 for m in rev_cites if re.search(r'(?:（|\()?(?:19|20)[0-9]{2}(?:）|\))|等人|等（|等\(|[A-Z][a-z]{2,}',rev_text[max(0,m.start()-32):m.start()]))
                if named/len(rev_cites)<0.7:flags.append(f'国内外现状具名引述不足（仅{named}/{len(rev_cites)}处含作者或年份）')
    return flags
