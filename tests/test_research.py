import unittest,sys,tempfile
from pathlib import Path
sys.path.insert(0,'paperos/skills/paperos-sources')
import research
class Research(unittest.TestCase):
 def test_routes(self):
  jobs=[dict(id='01',title='库存',type='结课作业'),dict(id='02',title='情绪劳动',type='毕业论文'),dict(id='03',title='新品',type='挑战杯答辩PPT')]
  a,b,c=research.prepare(jobs)
  self.assertEqual({x['topic'] for x in a['examples']},{'库存','课程'})
  self.assertEqual({x['topic'] for x in b['examples']},{'情绪劳动','答辩'})
  self.assertEqual(research.prepare([dict(jobs[0],research='local')])[0]['examples'],[])
  self.assertNotIn('答辩',{x['topic'] for x in c['examples']})
  self.assertIn('竞赛',{x['topic'] for x in c['examples']})
 def test_matrix(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d)/'test.csv';r=dict(id='01',title='情绪劳动',author='示例',year='2024',source='示例',url='https://example.org/a',level='摘要',location='摘要',method='=1+2',limit='样本局限',use='讨论')
   report=research.check([dict(id='01'),dict(id='02')],[r,r,dict(r,id='02'),dict(r,level='搜索片段')],p)
   self.assertEqual(report['counts'],{'01':1,'02':1});self.assertEqual(len(report['issues']),2);self.assertIn("'=1+2",p.read_text(encoding='utf-8'))
