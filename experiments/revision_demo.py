"""PaperOS revision feasibility test. Run only against the generated synthetic manuscript."""
from pathlib import Path
from copy import deepcopy
from zipfile import ZipFile
from hashlib import sha256
from datetime import datetime,timezone
import re,json
from lxml import etree as E
from docx import Document
from docx.oxml.ns import qn
from openpyxl import Workbook,load_workbook
from openpyxl.styles import Font,Alignment,PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
out=Path(__file__).resolve().parent/'样例';out.mkdir(exist_ok=True)
source=out/'fixture.docx'
def make_fixture():
 d=Document()
 for i in range(42):
  v={0:'零售指标口径演示',1:'摘要',2:'从2019年到2025年，使用示例数据讨论统计口径。',4:'一、研究问题',5:'年度占比与跨期增幅有不同的分母。',6:'判断这一问题，需要先区分两个使用场景。',38:'七、结论',39:'六次直接计算中，需逐一校对统计范围。',40:'现有资料不足以量化。后续若取得可比平台样本，可重新估算。'}.get(i,'用于测试定位的段落 %d。'%i)
  if i in (1,4,38):d.add_heading(v,level=1)
  else:d.add_paragraph(v)
 for i in range(3):d.add_table(rows=1,cols=4).cell(0,3).text='公布同比（%）'
 d.save(source)
w=lambda s:qn('w:'+s)
parse=lambda b:E.fromstring(b,E.XMLParser(resolve_entities=False,no_network=True))
def package(base,new,root):
 with ZipFile(base) as z,ZipFile(new,'w') as o:
  for k in z.infolist():o.writestr(k,E.tostring(root,encoding='UTF-8',xml_declaration=True,standalone=True) if k.filename=='word/document.xml' else z.read(k))
def revision(r,tag,idx,author):
 c=E.Element(w(tag));c.set(w('id'),str(idx));c.set(w('author'),author);c.set(w('date'),datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'));c.append(r)
 if tag=='del':
  for el in r.iter(w('t')):el.tag=w('delText')
 return c
def frag(r,s):
 a=deepcopy(r);a.find(w('t')).text=s;return a

def sample():
 d=Document(source);p=d.paragraphs
 def comment(r,s):d.add_comment(r,text=s,author='模拟导师',initials='T')
 comment(p[2].runs,'摘要先讲清问题，说明为什么直接计算的增幅和公布同比不同。')
 comment([p[5].runs[0],p[6].runs[-1]],'这两段可以连起来读。请明确占比复算和跨年增速比较各用什么基数。')
 comment(d.tables[0].cell(0,3).paragraphs[0].runs,'公布同比指哪个指标？表头补全。')
 comment(p[40].runs,'加上三家门店访谈的实际结论。')
 r=p[39].runs[0]._r;v=r.find(w('t')).text;old='六次直接计算中';front,tail=v.split(old);parent=r.getparent();i=parent.index(r);parent.remove(r)
 for j,el in enumerate([frag(r,front),revision(frag(r,old),'del',10,'模拟导师'),revision(frag(r,'六次跨年比较中'),'ins',11,'模拟导师'),frag(r,tail)]):parent.insert(i+j,el)
 d.save(out/'01-模拟导师批注原稿.docx')
 text='摘要开头先提出研究问题，表1的公布同比要写清具体指标，结论中说明全国数据能否推断单店表现。'
 (out/'02-总结式意见.txt').write_text(text,encoding='utf8');return text

def inspect_doc(path):
 with ZipFile(path) as z:
  doc=parse(z.read('word/document.xml'));comments={c.get(w('id')):''.join(c.itertext()) for c in parse(z.read('word/comments.xml')).iter(w('comment'))}
 blocks={};ranges={};active={};refs={};section='';rev=[];body=doc.find(w('body'));pn=tn=0
 def read(p,k):
  nonlocal section
  blocks[k]=p
  if p.find('./w:pPr/w:pStyle',{'w':w('p')[1:-2]}) is not None and p.find(w('pPr')).find(w('pStyle')).get(w('val')).startswith('Heading'):section=''.join(t.text or '' for t in p.iter(w('t')))
  for t in p.iter():
   i=t.get(w('id'))
   if t.tag==w('commentRangeStart'):active[i]=dict(start=k,section=section,quote='')
   if t.tag==w('t'):
    for item in active.values():item['quote']+=t.text or ''
   if t.tag==w('commentRangeEnd') and i in active:ranges[i]=dict(active.pop(i),end=k)
   if t.tag==w('commentReference'):refs[i]=k
   if t.tag in [w('ins'),w('del')]:rev.append([k,t.get(w('author')),t.tag.split('}')[-1],''.join(t.itertext())])
 for a in body:
  if a.tag==w('p'):pn+=1;read(a,'P'+str(pn))
  if a.tag==w('tbl'):
   tn+=1
   for i,tr in enumerate(a.findall(w('tr')),1):
    for j,tc in enumerate(tr.findall(w('tc')),1):
     for m,p in enumerate(tc.findall(w('p')),1):read(p,f'T{tn}R{i}C{j}P{m}')
 return doc,blocks,{k:dict(text=v,**ranges.get(k,dict(start=refs.get(k),quote='',end=None))) for k,v in comments.items()},rev

def patch(root,blocks,changes,track):
 root=deepcopy(root);ids=iter(range(1000,2000));ps=list(root.iter(w('p')));assert len(ps)==len(blocks)
 for key,old,new in changes:
  p=ps[list(blocks).index(key)];hits=[r for r in p.findall(w('r')) if len(r.findall(w('t')))==1 and old in r.find(w('t')).text and all(c.tag in [w('t'),w('rPr')] for c in r)]
  if len(hits)!=1:raise ValueError('定位不唯一或含复杂格式')
  r=hits[0];s=r.find(w('t')).text
  if s.count(old)!=1:raise ValueError('同段重复')
  pre,post=s.split(old);i=p.index(r);p.remove(r);parts=[]
  if pre:parts.append(frag(r,pre))
  if track:parts.extend([revision(frag(r,old),'del',next(ids),'PaperOS'),revision(frag(r,new),'ins',next(ids),'PaperOS')])
  else:parts.append(frag(r,new))
  if post:parts.append(frag(r,post))
  for j,x in enumerate(parts):p.insert(i+j,x)
 return root

def main():
 make_fixture();summary=sample();base=out/'01-模拟导师批注原稿.docx';before=sha256(base.read_bytes()).hexdigest();doc,blocks,c,rev=inspect_doc(base)
 assert len(c)==4 and c['1']['end']=='P7' and c['1']['start']=='P6' and c['2']['start']=='T1R1C4P1' and len(rev)==2
 # Demonstration mappings deliberately reviewed by a human/agent. No claim of automatic semantic classification.
 pieces=[x for x in re.split(r'[，。]',summary) if x];assert len(pieces)==3
 changes=[('P3','从2019年到2025年，','为什么同一年公告中的占比可以复算，跨年计算的增幅却可能与公布同比不同？两种算法使用的上年基数未必一致。2019年至2025年，'),('P7','判断这一问题，需要先区分两个使用场景。','复算当年占比要用同一份公告中的社零总额作分母，比较跨年增速则需要口径一致的上年金额。'),('T1R1C4P1','公布同比（%）','实物网零公布同比（%）'),('P41','后续若取得可比平台样本，','全国汇总数据无法说明某一家门店的线上销售是否挤占线下销售。要回答这个问题，还需核对同一门店同期的分渠道销售记录。后续若取得可比平台样本，')]
 def view(t,accept):
  values=[]
  for p in t.iter(w('p')):
   values.append(''.join((x.text or '') for x in p.iter() if x.tag in (w('t'),w('delText')) and not any(a.get(w('author'))=='PaperOS' and a.tag==w('del' if accept else 'ins') for a in x.iterancestors())))
  return values
 red=patch(doc,blocks,changes,True);plain=patch(doc,blocks,changes,False)
 assert view(red,False)==view(doc,False) and view(red,True)==view(plain,True)
 for name,tree in [('03-修订留痕版',red),('04-合入本轮修改版',plain)]:
  f=out/(name+'.docx');package(base,f,tree);d=Document(f);assert len(d.comments)==4 and len(d.tables)==3
  with ZipFile(base) as a,ZipFile(f) as b:assert all(a.read(k)==b.read(k) for k in a.namelist() if k!='word/document.xml')
  _,_,comments,edits=inspect_doc(f);assert [e for e in edits if e[1]=='模拟导师']==rev and len(comments)==4
 assert sha256(base.read_bytes()).hexdigest()==before
 (out/'定位记录.json').write_text(json.dumps(dict(original=before,comments=c,existing_changes=rev,summary=pieces),ensure_ascii=False,indent=2))
 wb=Workbook();ws=wb.active;ws.title='逐条修改';ws.append(['编号','意见来源','原始意见（模拟）','原稿位置','原文片段','本轮修改或待补事项','处理状态','复核决定'])
 for i,(source,txt,loc,which) in enumerate([('总结 1 + 批注 1',pieces[0]+'。\n'+c['0']['text'],'摘要 · P3',0),('批注 2',c['1']['text'],'一、研究问题与比较对象 · P6–P7',1),('总结 2 + 批注 3',pieces[1]+'。\n'+c['2']['text'],'表 1 · 第 1 行第 4 列',2),('总结 3',pieces[2],'七、结论与适用范围 · P41',3),('批注 4',c['3']['text'],'七、结论与适用范围 · P41',None)],1):
  old,new=changes[which][1:] if which is not None else ('现有资料不足以量化。','缺三家门店的访谈记录。保留原文，取得可核实的访谈材料后再补。');ws.append([i,source,txt,loc,old,new,'待补材料' if which is None else '已拟修改','待复核'])
 dv=DataValidation(type='list',formula1='"待复核,采纳,退回,暂缓"');ws.add_data_validation(dv);dv.add('H2:H6');ws.freeze_panes='C2';ws.auto_filter.ref=ws.dimensions
 for i,width in enumerate([8,21,36,25,32,48,16,14],1):ws.column_dimensions[get_column_letter(i)].width=width
 for i,row in enumerate(ws,1):
  ws.row_dimensions[i].height=30 if i==1 else 98
  for cell in row:
   cell.font=Font(name='微软雅黑',size=11,bold=i==1 or cell.column==7,color='FFFFFF' if i==1 else '143D37');cell.fill=PatternFill('solid',fgColor='12594C' if i==1 else 'FFF0D5' if i==6 else 'EAF4F1' if i%2==0 else 'FFFFFF');cell.alignment=Alignment(wrap_text=True,vertical='center')
 wb.save(out/'05-逐条修改说明.xlsx');assert load_workbook(out/'05-逐条修改说明.xlsx').active.max_row==6
 print('PASS 4 comments incl. cross-paragraph + table, 2 earlier tracked events, 3 summary points, 5 issues, 4 edits, 1 evidence gap; original preserved; accept/reject text roundtrip')
if __name__=='__main__':main()
