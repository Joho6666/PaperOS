import json, tempfile, unittest, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'.agents/skills/paper-research/scripts'))
from normalize_sources import normalize
from batch_research import run,save

class Sources(unittest.TestCase):
    def test_records(self):
        a={'message':{'items':[{'title':['示例'],'author':[{'given':'A','family':'B'},{'name':'Group'}],'published':{'date-parts':[[2021,1]]},'DOI':'10.1234/Ex','container-title':['期刊'],'volume':'3','issue':'2','page':'1-3'}]}}
        b={'ok':True,'result':{'query':'示例','papers':[{'title':'异名','doi':'https://dx.doi.org/10.1234/ex'},{'title':'示例','doi':'10.1234/y'},{'title':'Review of sample','authors':['A','B']},{}]}}
        c={'result':{'verified':True,'doi':'10.1234/v','title':'文献','publishedYear':2020,'authors':['C']}}
        r=normalize([a,b,c],'甲')
        x,y,z,w=r['sources']
        self.assertEqual([x[k] for k in ('authors','journal','year','volume','issue','page')],['A B; Group','期刊',2021,'3','2','1-3'])
        self.assertEqual(len(r['skipped']),2)
        self.assertTrue(x['flags'] and y['flags'] and z['flags'])
        self.assertEqual(z['query'],'示例')
        self.assertEqual(w['year'],2020)
        self.assertFalse(w['verified'])
        self.assertEqual(normalize([{'papers':[]}],'甲')['count'],0)
        for obj in [{'ok':False},{'result':{}},{'sources':[{'project':'乙','title':'跨项目'}]}]:
            with self.assertRaises(ValueError): normalize([obj],'甲')

    def test_partial(self):
        with tempfile.TemporaryDirectory() as tmp:
            b=Path(tmp)
            save(b/'a.json',{'project':'甲','papers':[{'title':'A','authors':['C']}]})
            save(b/'b.json',{'ok':False,'error':'network'})
            save(b/'jobs.json',{'projects':[{'id':'一','project':'甲','searches':['a.json','b.json','../outside']},{'id':'二','project':'乙','searches':['a.json']}]})
            root,m=run(b/'jobs.json',b/'runs')
            a,c=m['projects']
            self.assertEqual(set(a['errors']),{'search-2','search-3'})
            self.assertEqual(json.loads((root/'一/candidates.json').read_text())['count'],1)
            self.assertEqual(c['status'],'failed')
            self.assertFalse((root/'二/candidates.json').exists())

if __name__=='__main__': unittest.main(verbosity=2)
