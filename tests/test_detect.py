import json,sys,os,unittest,tempfile
from pathlib import Path
from unittest.mock import patch,Mock
from docx import Document
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'paperos/skills/paperos-audit'))
import batch,detect
SUCCESS={'results':{'ai':{'model':'model-5.0','ai_assisted_percent':4,'prediction_label':'human'},'credits':{'used':7},'plagiarism':{'score':60},'properties':{'content':'not-for-log'}}}
class TestScan(unittest.TestCase):
 def setUp(self):
    d=tempfile.TemporaryDirectory();self.addCleanup(d.cleanup);self.root=Path(d.name);self.jobs=[]
    for i in ['01','02','03']:
        (self.root/i).mkdir();w=Document();w.add_paragraph('仅用于测试的模拟资料，不得作为实测数据。'*10+('02' if i=='03' else i));w.save(self.root/i/'正文.docx');self.jobs.append(dict(id=i,title=i,format='WORD'))
    batch.write(self.root,batch.audit(self.jobs,self.root));self.post=Mock(return_value=SUCCESS);p=patch.dict(os.environ,{detect.KEY:'dummy-for-unit-test'});p.start();self.addCleanup(p.stop)
 def states(self,n):return [r['status'] for r in detect.run(self.root,n,self.post)['items']]
 def test_default_offline(self):
    self.assertEqual(self.states(0),['offline']*3);self.post.assert_not_called()
 def test_missing(self):
    del os.environ[detect.KEY];self.assertEqual(self.states(2),['not_configured']*3);self.post.assert_not_called()
 def test_limit_cache_dedupe(self):
    self.assertEqual(self.states(1),['reported','limit_reached','limit_reached']);self.assertEqual(self.states(3),['reported']*3);self.assertEqual(self.post.call_count,2);self.assertEqual(self.states(3),['reported']*3);self.assertEqual(self.post.call_count,2)
    data=(self.root/'外部检测.json').read_text(encoding='utf-8');self.assertNotIn('not-for-log',data);self.assertNotIn('dummy-for-unit-test',data);self.assertEqual(json.loads(data)['items'][0]['ai_assisted_percent'],4)
 def test_cumulative_limit(self):
    self.states(1);self.states(1);self.assertEqual(self.post.call_count,1)
 def test_unknown(self):
    self.post.side_effect=TimeoutError('private');self.assertEqual(self.states(3),['unknown','paused','paused']);self.assertEqual(self.states(3),['unknown','paused','paused']);self.assertEqual(self.states(0)[0],'unknown');self.assertNotIn('private',(self.root/'外部检测.json').read_text(encoding='utf-8'));self.assertEqual(self.post.call_count,1)
 def test_changed(self):
    (self.root/'01/正文.docx').write_bytes(b'new');self.assertEqual(self.states(1),['review','reported','reported']);self.assertEqual(self.post.call_count,1)
 def test_invalid_report(self):
    self.post.return_value={'results':{'ai':{},'plagiarism':{'score':0}}};self.assertEqual(self.states(1)[0],'unknown');self.assertNotIn('plagiarism_score',(self.root/'外部检测.json').read_text(encoding='utf-8'));self.assertEqual(self.states(0)[0],'unknown')
 def test_request(self):
    with patch('detect.http.client.HTTPSConnection') as c:
        res=c.return_value.getresponse.return_value;res.status=200;res.read.return_value=json.dumps(SUCCESS).encode();out=detect.api('测试','abc','placeholder');self.assertEqual(out,SUCCESS);args=c.return_value.request.call_args.args;self.assertEqual(args[:2],('POST','/api/v3/scan'));body=json.loads(args[2]);self.assertTrue(body['check_ai'] and body['check_plagiarism']);self.assertFalse(body['storeScan']);self.assertNotIn('placeholder',args[2].decode())
if __name__=='__main__':unittest.main()
