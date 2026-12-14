"""Synthetic fixtures only. No student documents or external services."""
import json, sys, tempfile, unittest
from pathlib import Path
from docx import Document
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'.agents/skills/paper-research/scripts'))
from batch_research import run, save, digest
from analyze_data import analyze
from audit_docx import audit_doc
from format_docx import format_doc

class Batch(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = b = Path(tmp.name)
        self.csv = b/'数据.csv'
        self.csv.write_text('id,组,值,选项\n1,甲,1,是\n2,甲,3,否\n\n2,乙,NA,否\n4,乙,错,\n',encoding='utf-8-sig')
        self.options = dict(id_column='id',group='组',numeric=['值'],categorical=['选项'],missing=['NA'],cross=['组','选项'])
        self.doc = b/'原稿.docx'
        d=Document()
        d.add_paragraph('封面')
        d.add_section()
        d.add_heading('研究',1)
        d.add_paragraph('样例［1，3-5］')
        d.add_heading('跳级',3)
        d.add_table(1,1).cell(0,0).text='内容[1]'
        d.add_heading('参 考 文 献',1)
        for i in (1,2,3,3,4):
            d.add_paragraph('[%d] 示例'%i)
        d.add_heading('致谢',1)
        d.add_paragraph('结束[2]')
        d.save(self.doc)

    def test_stats(self):
        a=analyze(self.csv,**self.options)
        self.assertEqual(a['rows'],4)
        self.assertEqual(a['id']['duplicateRows'],[3,5])
        v=a['numeric']['值']
        self.assertEqual((v['n'],v['mean'],v['median'],v['missing'],v['invalidRows']),(2,2,2,1,[6]))
        self.assertAlmostEqual(v['sampleSD'],2**.5)
        self.assertIsNone(a['groups']['乙']['numeric']['值']['mean'])
        self.assertEqual(a['cross']['n'],3)
        self.assertEqual(a['categorical']['选项']['proportions']['否'],2/3)
        self.csv.write_text('数,数\n1,2',encoding='gb18030')
        with self.assertRaises(ValueError): analyze(self.csv,numeric=['数'],encoding='gb18030')

    def test_refs(self):
        a=audit_doc(self.doc)
        self.assertEqual((a['uncited'],a['missingReferences'],a['duplicateReferences']),([2],[5],[3]))
        self.assertEqual(a['citationMarkers'],2)
        self.assertTrue(any('跳级' in w for w in a['warnings']))

    def test_format(self):
        a,b=self.base/'a.docx',self.base/'b.docx'
        before=digest(self.doc)
        with self.assertRaises(FileExistsError): format_doc(self.doc,self.doc)
        self.assertEqual(format_doc(self.doc,a,page_numbers=True)['pageFieldsAdded'],1)
        self.assertEqual(format_doc(a,b,page_numbers=True)['pageFieldsAdded'],0)
        with self.assertRaises(FileExistsError): format_doc(self.doc,b)
        self.assertEqual(audit_doc(b),audit_doc(self.doc))
        out=self.base/'c.docx'
        format_doc(self.doc,out,start_section=2,margins=[2,2,3,3])
        d=Document(out)
        self.assertIsNone(d.paragraphs[0].runs[0].font.size)
        self.assertEqual(d.paragraphs[3].runs[0].font.size.pt,12)
        self.assertAlmostEqual(d.sections[1].left_margin.cm,3,places=2)
        self.assertEqual(digest(self.doc),before)

    def test_batch(self):
        b=self.base
        save(b/'packet.json',dict(packet=dict(project=dict(title='样例'),sources=[])))
        jobs=[dict(id='错',data='missing.csv',analysis=self.options,docx=self.doc.name),
              dict(id='甲',project='样例',packet='packet.json',data=self.csv.name,analysis=self.options,docx=self.doc.name,format=dict(start_section=2)),
              dict(id='../escape',docx=self.doc.name),dict(id='乙',packet='packet.json',project='错配'),
              dict(id='A',docx=self.doc.name),dict(id='a',docx=self.doc.name),dict(id='丙',docx='../原稿.docx')]
        cfg=b/'jobs.json'
        save(cfg,dict(projects=jobs))
        hashes={p:digest(p) for p in b.iterdir()}
        root,m=run(cfg,b/'out')
        self.assertEqual([r['status'] for r in m['projects']],['failed','review']+['failed']*5)
        self.assertTrue((root/'错/audit.json').exists())
        self.assertTrue((root/'甲/formatted.docx').exists())
        self.assertTrue((root/'甲/sources.json').exists())
        self.assertFalse((root/'乙/sources.json').exists())
        self.assertFalse((root.parent/'escape').exists())
        self.assertTrue(all(digest(p)==h for p,h in hashes.items()))
        (b/'missing.csv').write_bytes(self.csv.read_bytes())
        new,m=run(cfg,b/'out','错')
        self.assertNotEqual(root,new)
        self.assertEqual(len(m['projects']),1)
        self.assertEqual(m['projects'][0]['errors'],{})
        self.assertFalse((new/'甲').exists())

    def test_excel(self):
        try: from openpyxl import Workbook
        except ImportError: self.skipTest('optional openpyxl')
        book=Workbook()
        book.active.append(['值'])
        book.active.append([2])
        second=book.create_sheet('公式')
        second.append(['值'])
        second.append(['=1+1'])
        path=self.base/'样例.xlsx'
        book.save(path)
        with self.assertRaises(ValueError): analyze(path,numeric=['值'])
        with self.assertRaises(ValueError): analyze(path,numeric=['值'],sheet='公式')
        self.assertEqual(analyze(path,numeric=['值'],sheet=book.active.title)['numeric']['值']['mean'],2)

if __name__=='__main__': unittest.main(verbosity=2)
