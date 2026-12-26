import json,sys,unittest,tempfile,shutil
from pathlib import Path
sys.path.insert(0,'paperos/skills/paperos-audit')
import bridge,batch
from docx import Document
class Bridge(unittest.TestCase):
 def test_prepare_merge(self):
  with tempfile.TemporaryDirectory() as d:
   root=Path(d)/'交付';(root/'01').mkdir(parents=True);doc=Document();doc.add_paragraph('仅用于离线测试的模拟正文。'*400);doc.save(root/'01/sample.docx');batch.write(root,batch.audit([dict(id='01',title='模拟案例',format='WORD')],root))
   r=bridge.bridge(root,'prepare','test');self.assertEqual(r['items'][0]['status'],'ready')
   p=root.parent/'paperos_scan/text-01.json';data=json.loads(p.read_text(encoding='utf-8'));self.assertGreater(len(data.pop('content')),4000)
   data.update(status='reported',model=bridge.MODEL,provider=bridge.PROVIDER,attempts=1,limit=1,ai_assisted_percent=11,plagiarism_score=3)
   receipt=root.parent/'paperos_scan/receipt-01.json';receipt.write_text(json.dumps(data), encoding='utf-8')
   r=bridge.bridge(root,'merge','test');self.assertFalse(p.exists());self.assertEqual(r['items'][0]['plagiarism_score'],3)
   self.assertEqual(bridge.bridge(root,'merge','other')['items'][0]['status'],'review')
   data['ai_assisted_percent']=None;receipt.write_text(json.dumps(data), encoding='utf-8');self.assertEqual(bridge.bridge(root,'merge','test')['items'][0]['status'],'review')
 def test_manifest(self):
  g=json.loads(Path('paperos/ghost.json').read_text(encoding='utf-8'));self.assertEqual(g['setup']['requires'],[]);self.assertEqual(g['network']['hosts'],['api.originality.ai','api.zotero.org','http://127.0.0.1:23119','api.tikhub.io']);self.assertEqual(g['network']['secrets'][0]['inject']['header'],'X-OAI-API-KEY')
