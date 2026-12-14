from pathlib import Path
import tempfile,sys,unittest,json
from docx import Document
from docx.shared import Pt,Cm
from docx.oxml.ns import qn
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'.agents/skills/paper-research/scripts'))
from batch_research import run,save,digest
from format_docx import body_text


def fixture(b):
    t=Document();t.add_paragraph('TEMPLATE SAMPLE')
    t.sections[0].left_margin=Cm(3.5)
    normal=t.styles['Normal'];normal.font.name='Times New Roman';normal.font.size=Pt(13)
    normal.element.rPr.rFonts.set(qn('w:eastAsia'),'宋体')
    normal.paragraph_format.line_spacing=Pt(22)
    normal.paragraph_format.first_line_indent=Pt(26)
    t.styles['Heading 1'].font.size=Pt(18)
    t.save(b/'school.docx')
    doc=Document();doc.add_paragraph('排版测试封面');doc.add_section();doc.add_heading('一、测试章节',1)
    doc.add_paragraph('这是一份用于核对样式的测试文档，原文与表格内容应当保持一致。')
    doc.add_table(1,1).cell(0,0).text='表内文字'
    doc.save(b/'draft.docx')
    save(b/'source.json',dict(project=dict(title='测试',draft=dict(sha256=digest(b/'draft.docx'))),sources=[]))
    save(b/'jobs.json',dict(projects=[dict(id='ok',project='测试',packet='source.json',docx='draft.docx',format=dict(template_path='school.docx',start_section=2)),dict(id='bad',docx='draft.docx',format=dict(template_path='../school.docx'))]))
    return run(b/'jobs.json',b/'out')

class Template(unittest.TestCase):
    def test_template(self):
        with tempfile.TemporaryDirectory() as tmp:
            b=Path(tmp);root,manifest=fixture(b)
            a,bad=manifest['projects']
            self.assertFalse(a['errors'],a)
            self.assertEqual(bad['status'],'failed')
            target=root/'ok/formatted.docx';out=Document(target)
            self.assertEqual(a['manuscript']['sha256'],digest(target))
            self.assertTrue(any('旧报告' in w for w in a['review']))
            self.assertEqual(body_text(out),body_text(Document(b/'draft.docx')))
            self.assertAlmostEqual(out.sections[1].left_margin.cm,3.5,places=2)
            self.assertIsNone(out.paragraphs[0].runs[0].font.size)
            self.assertEqual(out.paragraphs[2].runs[0].font.size.pt,18)
            body=out.paragraphs[3]
            self.assertEqual(body.runs[0].font.size.pt,13)
            self.assertEqual(body.runs[0]._r.rPr.rFonts.get(qn('w:eastAsia')),'宋体')
            self.assertEqual(body.paragraph_format.line_spacing.pt,22)
            self.assertEqual(body.paragraph_format.first_line_indent.pt,26)

if __name__=='__main__':unittest.main(verbosity=2)
