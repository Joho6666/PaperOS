import sys
import tempfile
import unittest
from pathlib import Path
from zipfile import ZipFile
from lxml import etree as ET
from docx import Document
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from word_audit import audit, compare, W, xml
from link_refs import convert
from verify_refs import title_similarity, parse_ref_line, assess


class Workflow(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.src,self.dst,self.other=[Path(tmp.name)/(n+'.docx') for n in ('a','b','c')]
        d=Document()
        for number in [2,1,2]:
            d.add_paragraph('引用').add_run(f'[{number}]')
        d.add_heading('参考文献',1)
        for n,title in [(1,'Smith. Example[J].'),(2,'王某. 物流[J].')]:
            p=d.add_paragraph(f'[{n}]')
            p.add_run(' '+title)
        d.save(self.src)

    def test_link(self):
        self.assertEqual(convert(self.src,self.dst),{2:1,1:2})
        report=audit(self.dst,dynamic=True)
        self.assertEqual(report['待复核'],[])
        self.assertEqual(report['REF'],3)
        with self.assertRaises(FileExistsError):
            convert(self.src,self.dst)
        with self.assertRaises(ValueError):
            convert(self.dst,self.other)

    def test_bad_target(self):
        convert(self.src,self.dst)
        d=Document(self.dst)
        next(d.element.iter(W+'instrText')).text=' REF Missing '
        d.save(self.other)
        self.assertIn('找不到书签 Missing',audit(self.other,dynamic=True)['待复核'])

    def test_stale(self):
        convert(self.src,self.dst)
        d=Document(self.dst)
        next(t for t in d.element.iter(W+'t') if t.text=='[1]').text='[8]'
        d.save(self.other)
        self.assertTrue(any('显示值' in s for s in audit(self.other,dynamic=True)['待复核']))

    def test_table(self):
        d=Document()
        c=d.add_table(rows=1,cols=1).cell(0,0)
        c.text='1.0000'
        d.save(self.src)
        c.text='999999'
        d.save(self.dst)
        self.assertTrue(any('表格' in s for s in compare(self.src,self.dst)))

    def test_notes(self):
        def node(p,tag,**kw):
            return ET.SubElement(p,W+tag,{W+k:v for k,v in kw.items()})
        with ZipFile(self.src) as z, ZipFile(self.dst,'w') as out:
            doc=xml(z.read('word/document.xml'))
            node(next(doc.iter(W+'r')),'footnoteReference',id='1')
            settings=ET.Element(W+'settings')
            pr=node(settings,'footnotePr')
            node(pr,'numFmt',val='decimalEnclosedCircle')
            node(pr,'numRestart',val='eachPage')
            notes=ET.Element(W+'footnotes')
            node(node(node(node(notes,'footnote',id='1'),'p'),'r'),'t').text='来源'
            for name,part in [('document',doc),('settings',settings),('footnotes',notes)]:
                out.writestr('word/'+name+'.xml',ET.tostring(part))
        self.assertEqual(audit(self.dst,footnotes=True)['待复核'],[])
        with ZipFile(self.dst) as z, ZipFile(self.other,'w') as out:
            out.writestr('word/document.xml',z.read('word/document.xml'))
        self.assertEqual(len(audit(self.other,footnotes=True)['待复核']),3)

    def test_metadata(self):
        self.assertLess(title_similarity('Distribution Center Location','Optimizing Distribution Center Location for Agricultural Products Using AHP'),.78)
        p=parse_ref_line('[1] 张三. 选址研究[J]. 测试刊, 2024, 2(1): 1-7. doi:10.1234/test')
        self.assertEqual(assess(p,dict(p))[0],'metadata_match')
        for k in ['author','year','doi','volume','issue','page','title','journal']:
            self.assertEqual(assess(p,dict(p,**{k:'wrong'}))[0],'review',k)
        self.assertEqual(assess(p,dict(p,doi=''))[0],'partial')
        self.assertEqual(assess(p,None)[0],'no_match')


    def test_sources(self):
        from unittest.mock import patch
        import verify_refs as refs
        cross={'message':{'items':[{'title':['Sample'],'author':[{'family':'Li','given':'Lin'}],'DOI':'10.1234/A'}]}}
        oa={'results':[{'display_name':'Sample','authorships':[{'author':{'display_name':'Lin Li'}}],'doi':'10.1234/B'}]}
        with patch.object(refs,'http_get_json',side_effect=[(cross,None),(oa,None)]):
            a,_=refs.query_crossref_verify('Sample',None,'')
            b,_=refs.query_openalex_verify('Sample',None,'')
        self.assertEqual(a['author'],'Li Lin')
        self.assertEqual(b['author'],'Lin Li')
        self.assertEqual(len(refs.dedupe_records([a,b])),2)

    def test_location(self):
        from location import calculate,ahp
        m=[[1,2,4],[.5,1,2],[.25,.5,1]]
        r=calculate(dict(coordinates='planar',points=[[0,0,1,1],[4,8,3,1]],matrix=m,alternatives=[m]*3))
        self.assertEqual(r['centroid'],[3,6])
        self.assertAlmostEqual(r['scores'][0],4/7)
        self.assertFalse(ahp([[1,9,1/9],[1/9,1,9],[9,1/9,1]])['consistent'])
        with self.assertRaises(ValueError):
            ahp([[1,2],[1,1]])
        with self.assertRaises(ValueError):
            calculate(dict(points=[[1,2,3,4]]))


if __name__=='__main__':
    unittest.main()
