from pathlib import Path
import unittest,sys,tempfile,copy
base=Path(__file__).resolve().parents[1]/'paperos/skills'
sys.path[:0]=[str(base/x) for x in ['paperos-audit','paperos-writing']]
import render,batch
from openpyxl import load_workbook
from docx import Document
from pptx import Presentation

sample={'id':'01','title':'库存周转计算方法','type':'课堂演示','format':'WORD+PDF+PPT+EXCEL','sections':[{'heading':'计算口径','paragraphs':['示例中以三十天为计算期，平均库存为两万元，销售成本为六万元。按相同成本口径，周转天数为十天。']}], 'slides':[{'title':'示例门店的库存能周转多少天？','points':['平均库存为两万元。','月度销售成本为六万元。','三十天除以三次周转，结果为十天。']}], 'tables':[{'name':'周转演算','source':'课堂示例，非真实经营数据','rows':[['项目','数值'],['平均库存（元）',20000],['销售成本（元）',60000],['周转期（天）',10],['文本公式','=1+1']]}]}
class TestBatch(unittest.TestCase):
 def setUp(self):
    d=tempfile.TemporaryDirectory();self.addCleanup(d.cleanup);self.root=Path(d.name);self.d=copy.deepcopy(sample)
 def test_native(self):
    a=[self.d];self.assertEqual(render.batch(a,self.root),[{'id':'01','status':'rendered'}]);r=batch.audit(a,self.root);self.assertEqual(r['retry'],[],r);self.assertEqual(len(r['items'][0]['files']),4);batch.write(self.root,r)
    p=self.root/'01';self.assertIn('计算口径',[x.text for x in Document(p/'交付.docx').paragraphs]);self.assertEqual(len(Presentation(p/'交付.pptx').slides),1);self.assertEqual(load_workbook(p/'交付.xlsx').active['B5'].data_type,'s');self.assertEqual(render.batch(a,self.root)[0]['status'],'reused')
    self.d['slide_count']=2;self.assertEqual(batch.audit(a,self.root)['retry'],['01'])
 def test_partial(self):
    good=dict(self.d,format='WORD');bad=dict(self.d,id='02',format='PPT',slides=[]);a=[bad,good];report=render.batch(a,self.root);self.assertIn('error',report[0]);self.assertEqual(report[1]['status'],'rendered');self.assertEqual(batch.audit(a,self.root)['retry'],['02']);bad['slides']=self.d['slides'];self.assertEqual([r['status'] for r in render.batch(a,self.root)],['rendered','reused']);self.assertFalse(batch.audit(a,self.root)['retry'])
 def test_protect(self):
    a=[dict(self.d,format='WORD')];render.batch(a,self.root);p=self.root/'01/交付.docx';p.write_text('手动修改', encoding='utf-8');self.assertIn('error',render.batch(a,self.root)[0]);self.assertEqual(p.read_text(encoding='utf-8'),'手动修改');self.assertEqual(batch.audit(a,self.root)['retry'],['01'])
 def test_forty(self):
    a=[dict(self.d,id='%02d'%i,format='WORD+PPT') for i in range(1,41)];render.batch(a,self.root);r=batch.audit(a,self.root);self.assertEqual(r['retry'],[]);self.assertEqual(sum(len(x['files']) for x in r['items']),80)
if __name__=='__main__':unittest.main()
