from pathlib import Path
import sys,unittest,tempfile,json
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'paperos/skills/paperos-writing'))
import chapters
class TestChapters(unittest.TestCase):
 def setUp(self):
    tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup);self.root=Path(tmp.name);self.out=self.root/'合稿.json';self.src=self.root/'原表.txt';self.src.write_text('原始记录', encoding='utf-8')
    self.outline=[dict(heading='章节%d'%i,min_chars=1000,evidence=True) for i in range(1,11)]
    self.save('outline.json',dict(id='01',title='长度压力测试',type='课程论文',format='WORD',chapters=self.outline,min_body_chars=10000))
    for i,row in enumerate(self.outline,1):
        self.save('%02d.json'%i,dict(heading=row['heading'],paragraphs=['仅测分章保存与恢复，编号%d，段落%d。'%(i,j)+'甲乙丙丁戊己庚辛壬癸'*9 for j in range(10)],sources=[dict(path=self.src.name,sha256=chapters.signature(self.src))]))
 def save(self,k,v): (self.root/k).write_text(json.dumps(v,ensure_ascii=False), encoding='utf-8')
 def run_batch(self):return chapters.assemble(self.root,self.out)
 def test_resume(self):
    p=self.root/'06.json';b=p.read_bytes();p.unlink();self.assertEqual(self.run_batch()['retry'],['06.json']);self.assertFalse(self.out.exists());p.write_bytes(b);self.assertEqual(self.run_batch()['result'],'created');self.assertGreaterEqual(self.run_batch()['body_chars'],10000);self.assertEqual(self.run_batch()['result'],'reused');self.out.write_text('人工修改', encoding='utf-8');self.assertTrue(self.run_batch()['issues']);self.assertEqual(self.out.read_text(encoding='utf-8'),'人工修改')
 def test_source_changed(self):
    self.src.write_text('更正', encoding='utf-8');self.assertEqual(len(self.run_batch()['retry']),10);self.assertFalse(self.out.exists())
 def test_repeat(self):
    f=self.root/'03.json';d=chapters.read(f);d['paragraphs'][0]=d['paragraphs'][1];self.save(f.name,d);self.assertEqual(self.run_batch()['retry'],[f.name])
