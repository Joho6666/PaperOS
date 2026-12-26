import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from docx import Document
from lxml import etree

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [
    str(ROOT / "paperos/skills/paperos-audit"),
    str(ROOT / "paperos/skills/paperos-writing"),
]

import batch
import docx_review
import native_drawing
import proposal

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
W = f"{{{W_NS}}}"


class TestPaperOS390(unittest.TestCase):
    def setUp(self):
        td = tempfile.TemporaryDirectory()
        self.addCleanup(td.cleanup)
        self.tmp = Path(td.name)

    def test_math_interval_not_flagged_as_citation(self):
        p = self.tmp / "math.docx"
        d = Document()
        d.add_paragraph("归一化权重取值在区间 [0, 1] 内，且参数 x ∈ [1, 5]，参考已有方法[1]。")
        d.add_heading("参考文献", 1)
        d.add_paragraph("[1] 张三. 空间可达性分析[J]. 测绘学报, 2025.")
        d.save(p)
        self.assertEqual(batch.references(p), [])

    def test_translation_dual_bibliography(self):
        p = self.tmp / "trans.docx"
        d = Document()
        d.add_paragraph("附件1 外文译文")
        d.add_paragraph("本文提出分层算法[1]，并对装配线平衡率进行优化[2]，权重范围 [0, 1]。")
        d.add_paragraph("参考文献")
        d.add_paragraph("[1] Li H. Multi-objective optimization[J]. Modelling, 2026.")
        d.add_paragraph("[2] Zhang X. Assembly line balancing[J]. JME, 2025.")
        d.add_paragraph("附件2 外文原文")
        d.add_paragraph("We propose a hierarchical hybrid algorithm [1] and optimize balance [2] in [0, 1].")
        d.add_paragraph("References")
        d.add_paragraph("[1] Li H. Multi-objective optimization. Modelling, 2026.")
        d.add_paragraph("[2] Zhang X. Assembly line balancing. JME, 2025.")
        d.save(p)
        self.assertEqual(batch.references(p, mode="translation"), [])
        self.assertEqual(batch.infer_audit_mode({"type": "外文翻译", "title": "航空组件译文"}), "translation")

        # Missing entry in the original paper section should be reported accurately.
        p2 = self.tmp / "trans_bad.docx"
        d.paragraphs[6].text = "We propose a hierarchical hybrid algorithm [1], [2], [3]."
        d.save(p2)
        flags = batch.references(p2, mode="translation")
        self.assertTrue(any("原文部分: 有引文无条目 [3]" in f for f in flags), flags)

    def test_thesis_toc_integrity_gate(self):
        p = self.tmp / "thesis_incomplete.docx"
        d = Document()
        d.add_paragraph("目录")
        for i in range(1, 6):
            d.add_paragraph(f"第{i}章 章节标题\t{i * 3}")
        for i in range(1, 4):
            d.add_paragraph(f"第{i}章 章节标题")
            d.add_paragraph("正文内容。")
        d.save(p)
        flags = batch.inspect_thesis_integrity(p, {"type": "毕业论文"})
        self.assertTrue(any("第4章" in f and "第5章" in f for f in flags), flags)
        self.assertTrue(any("结论" in f for f in flags), flags)
        # Stage drafts explicitly opt out of full-thesis gate.
        self.assertEqual(batch.inspect_thesis_integrity(p, {"type": "毕业论文", "stage_draft": True}), [])

        # Complete thesis passes.
        d.add_paragraph("第4章 问题分析")
        d.add_paragraph("第5章 优化对策")
        d.add_paragraph("结论")
        d.save(p)
        self.assertEqual(batch.inspect_thesis_integrity(p, {"type": "毕业论文"}), [])

    def test_native_drawing_render_audit_and_proposal_table_cell(self):
        spec = json.loads((ROOT / "paperos/skills/paperos-writing/roadmap_example.json").read_text(encoding="utf-8"))
        # Build a mock proposal template with a standalone flowchart table cell.
        tpl = self.tmp / "proposal_tpl.docx"
        doc = Document()
        tbl = doc.add_table(rows=2, cols=1)
        tbl.cell(0, 0).text = "四、拟采用的研究思路"
        tbl.cell(1, 0).text = ""
        doc.save(tpl)

        out = self.tmp / "proposal_with_drawing.docx"
        audit_res = native_drawing.insert_into_docx(spec, out, source_docx=tpl, table_cell=(0, 1, 0))
        self.assertTrue(audit_res["passed"], audit_res)
        self.assertEqual(audit_res["bitmap_count"], 0)
        self.assertEqual(audit_res["group_count"], 1)
        self.assertGreaterEqual(audit_res["shape_count"], 15)
        self.assertEqual(audit_res["duplicate_shape_ids"], [])
        self.assertEqual(audit_res["duplicate_docpr_ids"], [])

        # proposal.py must detect the native drawing inside the standalone table cell.
        flags = proposal.inspect_proposal(
            out,
            {
                "type": "本科开题报告",
                "proposal_rules": {
                    "figures": 1,
                    "require_native_drawing": True,
                    "forbid_bitmap": True,
                    "tables": 1,
                    "min_refs": 0,
                    "named_citations": False,
                    "black": False,
                    "superscript": False,
                },
            },
        )
        self.assertEqual(flags, [], flags)

        # Forbidden term scan must detect text inside wps:txbx graphic textboxes.
        self.assertTrue(batch.scan_forbidden_terms(out, ["文献分析法"]))
        self.assertEqual(batch.scan_forbidden_terms(out, ["速卖通", "4I"]), [])

    def test_docx_review_extract_and_scaffold(self):
        src = self.tmp / "reviewed.docx"
        d = Document()
        p = d.add_paragraph("市场份额由31%下滑至20.3%，详见……")
        # Inject commentRangeStart/End, w:ins, w:del, and yellow highlight into paragraph XML.
        pe = p._p
        c_start = etree.Element(f"{W}commentRangeStart")
        c_start.set(f"{W}id", "2")
        c_end = etree.Element(f"{W}commentRangeEnd")
        c_end.set(f"{W}id", "2")
        pe.insert(0, c_start)
        pe.append(c_end)
        ins = etree.SubElement(pe, f"{W}ins")
        ins.set(f"{W}id", "10")
        ins.set(f"{W}author", "陈老师")
        ins_r = etree.SubElement(ins, f"{W}r")
        ins_t = etree.SubElement(ins_r, f"{W}t")
        ins_t.text = "按4P框架改写"
        hl_r = etree.SubElement(pe, f"{W}r")
        hl_rpr = etree.SubElement(hl_r, f"{W}rPr")
        hl = etree.SubElement(hl_rpr, f"{W}highlight")
        hl.set(f"{W}val", "yellow")
        hl_t = etree.SubElement(hl_r, f"{W}t")
        hl_t.text = "待补国外研究现状"
        d.save(src)

        # Attach a minimal word/comments.xml inside the DOCX zip.
        patched = self.tmp / "reviewed_with_comments.docx"
        comments_xml = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            '<w:comment w:id="2" w:author="陈老师" w:date="2026-12-23T10:00:00Z">'
            '<w:p><w:r><w:t>请核实31%到20.3%的原始出处并补齐省略号</w:t></w:r></w:p>'
            '</w:comment></w:comments>'
        ).encode("utf-8")
        with zipfile.ZipFile(src, "r") as zin, zipfile.ZipFile(patched, "w") as zout:
            for item in zin.infolist():
                zout.writestr(item, zin.read(item.filename))
            zout.writestr("word/comments.xml", comments_xml)

        out_dir = self.tmp / "review_out"
        extracted = docx_review.extract_docx_review(patched, out_dir=out_dir)
        self.assertEqual(extracted["summary"]["comments"], 1)
        self.assertEqual(extracted["summary"]["revisions"], 1)
        self.assertGreaterEqual(extracted["summary"]["highlights"], 1)
        self.assertGreaterEqual(extracted["summary"]["placeholders"], 1)
        self.assertGreaterEqual(extracted["summary"]["unverified_numbers"], 1)
        self.assertTrue((out_dir / "review_extract.json").exists())
        self.assertTrue((out_dir / "document_annotated.txt").exists())

        md = docx_review.build_advisor_review_markdown(extracted, title="测试开题报告")
        self.assertIn("`C2` (陈老师)", md)
        self.assertIn("按4P框架改写", md)
        self.assertIn("31%下滑至20.3%", md)
        self.assertIn("待补国外研究现状", md)
        self.assertIn("修订稿 DOCX SHA-256", md)


if __name__ == "__main__":
    unittest.main()
