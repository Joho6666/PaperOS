import unittest,sys,tempfile,json
from pathlib import Path
sys.path[:0]=['paperos/skills/paperos-sources','paperos/skills/paperos-audit']
import benchmark,batch
from docx import Document
class Match(unittest.TestCase):
 def setUp(self):
  d=tempfile.TemporaryDirectory();self.addCleanup(d.cleanup);self.root=Path(d.name)
  self.job=dict(id='01',title='测试课题',format='WORD',benchmark=True,research='standard')
  self.r=dict(title='示例库存研究',author='甲乙',school='样例学校',degree='本科',year='2022',url='本地附件',level='全文',file='source.txt',question='问题',method='方法',boundary='范围',why='适用',fit={'对象':2,'问题':2,'方法':1},parts=[])
  lines=['样例学校 本科毕业论文 示例库存研究 甲乙 2022']
  for i,k in enumerate(['方法','分析','局限'],2):
   a='对照短语'+k;lines.append(a+'仅供单元测试'*190);self.r['parts'].append(dict(kind=k,location='行'+str(i),anchor=a,use='使用',need='数据'))
  (self.root/'source.txt').write_text('\n'.join(lines+['参考文献']), encoding='utf-8')
 def match(self,**kw):
  e=dict(title=self.job['title'],queries=['库存'],candidates=[dict(self.r,**kw)]);return benchmark.compare(self.job,e,self.root)
 def test_failures(self):
  for kw in [dict(level='摘要'),dict(file='../a'),dict(author='丙'),dict(year='2021'),dict(degree='硕士'),dict(parts=[]),dict(fit={'问题':0,'对象':2,'方法':2})]:self.assertEqual(self.match(**kw)['status'],'review')
 def test_wrong_position(self):
  self.r['parts'][0]['location']='行4';self.assertEqual(self.match()['status'],'review')
 def test_local(self):
  self.job['research']='local';self.assertEqual(self.match()['queries'],[])
 def test_audit(self):
  folder=self.root/'01';folder.mkdir();d=Document();d.add_paragraph('结构测试'*100);d.save(folder/'正文.docx');f=folder/'学位论文对照.json'
  def retry():return batch.audit([self.job],self.root)['retry']
  self.assertEqual(retry(),['01']);r=self.match();self.assertEqual(r['status'],'matched');f.write_text(json.dumps(r), encoding='utf-8');self.assertEqual(retry(),[]);self.job['title']='另一题';self.assertEqual(retry(),['01'])
