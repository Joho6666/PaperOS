import sys,unittest,tempfile
from pathlib import Path
from docx import Document
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'paperos/skills/paperos-audit'))
from batch import references
class Citations(unittest.TestCase):
 def read(self,marks,ids):
    with tempfile.TemporaryDirectory() as t:
        p=Path(t)/'paper.docx';d=Document();d.add_paragraph('证据'+marks);d.add_heading('参考文献',1)
        for i in ids:d.add_paragraph('[%s] 数据源'%i)
        d.save(p);return references(p)
 def test_range(self):self.assertEqual(self.read('[1-3, 5][4]',range(1,6)),[])
 def test_missing(self):self.assertIn('有引文无条目',self.read('[1-3]',[1,2])[0])
 def test_unused(self):self.assertIn('有条目未引用',self.read('[1]',[1,2])[0])
 def test_duplicate(self):self.assertIn('重复',self.read('[1]',[1,1])[0])
