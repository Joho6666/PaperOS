import csv, json, sys, tempfile, unittest, subprocess
from pathlib import Path
base=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(base/'.agents/skills/paper-research/scripts'))
from discipline import GUIDES, resolve
from batch_research import run, save

class Guides(unittest.TestCase):
    def test_catalog(self):
        from discipline import MAJORS,inspect
        self.assertEqual(len(MAJORS),883)
        self.assertEqual(len(set(c[:4] for c in MAJORS)-{'1400'}),92)
        self.assertEqual(len(set(c[:2] for c in MAJORS)),13)
        for code,(title,key,family,area,level) in MAJORS.items():
            for term in (title,code,code.lower(),code.rstrip('TK')):self.assertEqual(resolve(term),key)
            self.assertIn(key,GUIDES)
        self.assertEqual(resolve('0502107TK'),'语言学')
        self.assertEqual(resolve('080803T'),'机器人工程')
        self.assertIsNone(resolve('0502107T'))
        with self.assertRaises(ValueError):inspect({'discipline':'日语'},{'project':{'discipline':'法语'}},base)

    def test_cli(self):
        script=base/'.agents/skills/paper-research/scripts/discipline.py'
        for name,g in GUIDES.items():
            item=json.loads(subprocess.check_output([sys.executable,str(script),g['aliases'][0]]))
            self.assertEqual((item['discipline'],item['skill']),(name,g['skill']))
    def test_sandbox(self):
        script=(base/'joho-research/main.js').read_text()
        source="""const localStorage={getItem:()=>null};let respond;const cindy={onHostMessage:f=>respond=f,send:m=>console.log(JSON.stringify(m.result))};\n"""+script+"\nrespond({type:'tool-call',tool:'list_research_templates',args:{discipline:'护理学'}})"
        result=json.loads(subprocess.check_output(['node'],input=source.encode()))
        self.assertEqual(set(result['templates']),set(GUIDES))
        self.assertEqual(result['guide'],GUIDES['护理'])
        self.assertEqual(json.loads(script.split('const researchGuides = ')[1].strip().rstrip(';')),GUIDES)
        for k,g in GUIDES.items():
            for name in g['aliases']+[k]:
                self.assertEqual(resolve(name),k)
    def test_batches(self):
        with tempfile.TemporaryDirectory() as t:
            b=Path(t)
            jobs=[]
            for k,g in GUIDES.items():
                save(b/(k+'.json'),{'project':dict(title=k,discipline=g['aliases'][0]),'sources':[], 'data':[dict(project=k,variables=[dict(name=g['templateVariables'][0])])]})
                jobs.append(dict(id=k,project=k,packet=k+'.json'))
            (b/'empty').touch()
            (b/'file').write_text('fixture')
            jobs.extend([dict(jobs[0],id='冲突',discipline='会计'),dict(id='未知',discipline='不明'),dict(id='越界',discipline='法学',materials={'争点对照表':'../file'}),dict(id='复用',discipline='软件工程',materials=dict(zip(GUIDES['计算机']['materials'],['file','file','empty'])))])
            save(b/'jobs.json',dict(projects=jobs))
            root,m=run(b/'jobs.json',b/'results')
            for k,g in GUIDES.items():
                d=json.loads((root/k/'discipline.json').read_text())
                self.assertEqual(d['discipline'],k)
                pack=base/'.agents/skills'/d['skill']
                self.assertEqual(d['skill'],g['skill'])
                self.assertIn('name: '+d['skill'],(pack/'SKILL.md').read_text())
                self.assertEqual(json.loads((pack/'references/knowledge.json').read_text())['discipline'],k)
                with (root/k/'worksheet.csv').open(encoding='utf-8-sig') as f: self.assertEqual(list(csv.reader(f)),[g['fields']])
                self.assertEqual(len({r['url'] for r in g['references']}),2)
                self.assertEqual(d['missing'],g['materials'])
                self.assertEqual(d['unmappedTemplateVariables'],g['templateVariables'][1:])
            self.assertEqual([x['status'] for x in m['projects'][-4:]],['failed','review','failed','review'])
            self.assertFalse((root/'冲突/discipline.json').exists())
            d=json.loads((root/'复用/discipline.json').read_text())
            self.assertEqual(d['missing'],['原始测试日志'])
            self.assertEqual(len(d['review']),2)

if __name__=='__main__':unittest.main(verbosity=2)
