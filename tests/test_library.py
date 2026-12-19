import sys, unittest, tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'paperos/skills/paperos-sources'))
import library as lib
from docx import Document
from pptx import Presentation
from openpyxl import Workbook

class Library(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.root=Path(self.tmp.name).resolve();self.db=lib.open_db(self.root/'kb.sqlite');self.addCleanup(self.db.close);self.s='库存周转天数由平均库存余额和同期销售成本计算'
    def file(self,name,s):
        p=self.root/name;p.write_text(s, encoding='utf-8');return p
    def test_null(self):
        p=self.file('a.txt',self.s);self.assertIsNone(lib.compare(self.db,[p])['documents'][0]['local_overlap_percent']);lib.ingest(self.db,[p]);self.assertIsNone(lib.compare(self.db,[p])['documents'][0]['local_overlap_percent'])
    def test_reindex(self):
        p=self.file('a.txt','标题\n'+self.s);lib.ingest(self.db,[p,p]);hits=lib.search(self.db,'周转天数');self.assertEqual(len(hits),1);self.assertEqual(hits[0]['loc'],'行2');p.write_text('另一份资料', encoding='utf-8');lib.ingest(self.db,[p]);self.assertFalse(lib.search(self.db,'周转天数'))
    def test_stale_source(self):
        p=self.file('old.txt',self.s);q=self.file('new.txt',self.s);lib.ingest(self.db,[p]);p.write_text('已更正', encoding='utf-8')
        with self.assertRaises(ValueError):lib.search(self.db,'周转')
        out=lib.compare(self.db,[q]);self.assertEqual(len(out['errors']),1);self.assertIsNone(out['documents'][0]['local_overlap_percent']);self.assertFalse(out['sources'])
        lib.ingest(self.db,[p]);self.assertFalse(lib.search(self.db,'周转'));p.unlink()
        with self.assertRaises(ValueError):lib.search(self.db,'已更正')
    def test_overlap(self):
        p=self.file('a.md',self.s+'。');q=self.file('b.md',self.s);r=self.file('c.md','与主题不同的内容不会被识别为重复的内容');docs=lib.compare(self.db,[p,q,r])['documents'];self.assertEqual([x['local_overlap_percent'] for x in docs],[100,100,0]);self.assertEqual(docs[0]['covered'],len(self.s));self.assertEqual(docs[0]['examples'][0]['matches'][0]['file'],str(q))
    def test_failure(self):
        p=self.file('bad.docx','oops');q=self.file('b.md',self.s);res=lib.compare(self.db,[p,q]);self.assertEqual(len(res['errors']),1);self.assertEqual(len(res['documents']),1);self.assertIsNone(res['documents'][0]['local_overlap_percent'])
    def test_office(self):
        w=Document();w.add_paragraph(self.s);w.save(self.root/'a.docx');ppt=Presentation();ppt.slides.add_slide(ppt.slide_layouts[0]).shapes.title.text=self.s;ppt.save(self.root/'b.pptx');wb=Workbook();wb.active.append([self.s,35]);wb.save(self.root/'c.xlsx');files=[self.root/f for f in ['a.docx','b.pptx','c.xlsx']];lib.ingest(self.db,files);hits=lib.search(self.db,'平均库存');self.assertEqual(len(hits),3);self.assertTrue(any('B1=35' in h['excerpt'] for h in hits));self.assertEqual(lib.compare(self.db,[files[0]])['documents'][0]['local_overlap_percent'],100)
    def test_40(self):
        docs=lib.compare(self.db,[self.file(str(i)+'.txt',self.s+str(i)) for i in range(40)])['documents'];self.assertEqual(len(docs),40);self.assertTrue(all(len(x['compared'])==39 for x in docs))
if __name__=='__main__':unittest.main()
