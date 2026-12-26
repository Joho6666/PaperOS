#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PaperOS Word 原稿批注、修订痕迹与高亮标注拆解工具。
支持全量解包 comments.xml / commentsExtended.xml / w:ins / w:del / 彩色与高亮提示，
并自动生成《导师视角复核记录.md》标准骨架。
"""
import argparse
import datetime
import hashlib
import json
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
W14_NS = "http://schemas.microsoft.com/office/word/2010/wordml"
W15_NS = "http://schemas.microsoft.com/office/word/2012/wordml"
W = f"{{{W_NS}}}"
W14 = f"{{{W14_NS}}}"
W15 = f"{{{W15_NS}}}"

PLACEHOLDER_RE = re.compile(r"(……|\.\.\.|TODO|XXX|待补|待核实|待补充|【待补】)")
SUSPECT_NUM_RE = re.compile(r"\d+(?:\.\d+)?\s*(?:%|％|万|亿)")
CITE_OR_SOURCE_RE = re.compile(r"(\[\d+\]|统计局|公报|年鉴|报告|官网|TRC|DataReportal|IDC|StatCounter|Canalys|调查|根据|来源)")


def _plain_text(elem):
    return "".join(t.text or "" for t in elem.iter(W + "t")).strip()


def _render_with_markers(elem, state):
    parts = []

    def walk(node):
        tag = node.tag
        if tag == W + "commentRangeStart":
            cid = node.get(W + "id")
            parts.append(f"[[C{cid}:START]]")
            state["active_comments"].add(cid)
        elif tag == W + "commentRangeEnd":
            cid = node.get(W + "id")
            parts.append(f"[[C{cid}:END]]")
            state["active_comments"].discard(cid)
        elif tag == W + "commentReference":
            cid = node.get(W + "id")
            parts.append(f"[[C{cid}:REF]]")
        elif tag == W + "ins":
            author = node.get(W + "author", "")
            date = node.get(W + "date", "")
            inner = []
            for ch in node:
                inner.append(_plain_text(ch) if ch.tag != W + "t" else (ch.text or ""))
            ins_txt = "".join(inner)
            if ins_txt.strip():
                state["revisions"].append({"type": "ins", "author": author, "date": date, "text": ins_txt.strip()})
            parts.append(f"[[INS({author}):{ins_txt}]]")
            return
        elif tag == W + "del":
            author = node.get(W + "author", "")
            date = node.get(W + "date", "")
            del_txt = "".join(t.text or "" for t in node.iter(W + "delText"))
            if del_txt.strip():
                state["revisions"].append({"type": "del", "author": author, "date": date, "text": del_txt.strip()})
            parts.append(f"[[DEL({author}):{del_txt}]]")
            return
        elif tag == W + "t":
            if node.text:
                parts.append(node.text)
                for cid in state["active_comments"]:
                    state["comment_anchors"].setdefault(cid, []).append(node.text)
            return
        elif tag == W + "delText":
            if node.text:
                parts.append(node.text)
            return
        elif tag == W + "tab":
            parts.append("\t")
            return
        elif tag == W + "br":
            parts.append("\n")
            return
        elif tag == W + "r":
            rpr = node.find(W + "rPr")
            prefix, suffix = "", ""
            marks = []
            if rpr is not None:
                va = rpr.find(W + "vertAlign")
                if va is not None and va.get(W + "val") == "superscript":
                    prefix = "^"
                elif va is not None and va.get(W + "val") == "subscript":
                    prefix = "_"
                col = rpr.find(W + "color")
                if col is not None:
                    cv = (col.get(W + "val") or "").strip()
                    if cv and cv.lower() not in ("auto", "000000"):
                        marks.append(f"color={cv}")
                hl = rpr.find(W + "highlight")
                if hl is not None:
                    hv = (hl.get(W + "val") or "").strip()
                    if hv and hv != "none":
                        marks.append(f"hl={hv}")
            run_txt = "".join(t.text or "" for t in node.iter(W + "t"))
            if marks and run_txt.strip():
                state["highlights"].append({"marks": marks, "text": run_txt.strip()[:160]})
                prefix = "{" + ",".join(marks) + ":" + prefix
                suffix = "}"
            parts.append(prefix)
            for ch in node:
                walk(ch)
            parts.append(suffix)
            return
        for ch in node:
            walk(ch)

    walk(elem)
    return "".join(parts)


def extract_docx_review(docx_path, out_dir=None):
    p = Path(docx_path)
    raw_bytes = p.read_bytes()
    sha256 = hashlib.sha256(raw_bytes).hexdigest()

    state = {"active_comments": set(), "comment_anchors": {}, "revisions": [], "highlights": []}
    comments = []
    lines = []
    placeholders = []
    unverified_numbers = []

    with zipfile.ZipFile(p) as z:
        names = z.namelist()
        if "word/comments.xml" in names:
            croot = ET.fromstring(z.read("word/comments.xml"))
            ext_map = {}
            if "word/commentsExtended.xml" in names:
                eroot = ET.fromstring(z.read("word/commentsExtended.xml"))
                for ex in eroot.findall(W15 + "commentEx"):
                    ext_map[ex.get(W15 + "paraId")] = {
                        "done": ex.get(W15 + "done") == "1",
                        "parent": ex.get(W15 + "paraIdParent"),
                    }
            for c in croot.findall(W + "comment"):
                cid = c.get(W + "id")
                paras = []
                first_pid = None
                for cp in c.findall(W + "p"):
                    if first_pid is None:
                        first_pid = cp.get(W14 + "paraId")
                    paras.append(_plain_text(cp))
                comments.append({
                    "id": cid,
                    "author": c.get(W + "author", ""),
                    "date": c.get(W + "date", ""),
                    "paraId": first_pid,
                    "ext": ext_map.get(first_pid),
                    "text": "\n".join(x for x in paras if x),
                })

        doc = ET.fromstring(z.read("word/document.xml"))
        body = doc.find(W + "body")
        pi = 0
        ti = 0
        for child in body:
            if child.tag == W + "p":
                txt = _render_with_markers(child, state)
                plain = _plain_text(child)
                ppr = child.find(W + "pPr")
                pstyle = ""
                if ppr is not None:
                    ps = ppr.find(W + "pStyle")
                    if ps is not None:
                        pstyle = ps.get(W + "val", "")
                lines.append(f"[P{pi}|{pstyle}] {txt if txt.strip() else '<EMPTY>'}")
                _collect_flags(f"P{pi}", plain, placeholders, unverified_numbers)
                pi += 1
            elif child.tag == W + "tbl":
                lines.append(f"\n=== TABLE {ti} START ===")
                for ri, tr in enumerate(child.findall(W + "tr")):
                    lines.append(f"  ROW {ri}:")
                    for ci, tc in enumerate(tr.findall(W + "tc")):
                        cell_parts = []
                        for el in tc:
                            if el.tag == W + "p":
                                t = _render_with_markers(el, state)
                                plain = _plain_text(el)
                                if t.strip():
                                    cell_parts.append(t)
                                _collect_flags(f"T{ti}R{ri}C{ci}", plain, placeholders, unverified_numbers)
                            elif el.tag == W + "tbl":
                                cell_parts.append("[NESTED_TABLE]")
                                for ntr in el.findall(W + "tr"):
                                    nc = [
                                        " / ".join(_render_with_markers(np, state).strip() for np in ntc.findall(W + "p") if _plain_text(np))
                                        for ntc in ntr.findall(W + "tc")
                                    ]
                                    cell_parts.append("  | " + " || ".join(nc) + " |")
                        lines.append(f"    C{ci}: " + "\n    ".join(cell_parts))
                lines.append(f"=== TABLE {ti} END ===\n")
                ti += 1

        headers_footers = []
        for n in sorted(names):
            if n.startswith(("word/header", "word/footer")) and n.endswith(".xml"):
                t = _plain_text(ET.fromstring(z.read(n)))
                if t:
                    headers_footers.append({"part": n, "text": t})
        media = [n for n in names if n.startswith("word/media/")]

    for c in comments:
        anchor = "".join(state["comment_anchors"].get(c["id"], [])).strip()
        c["anchor"] = anchor[:120]

    result = {
        "source_file": str(p),
        "source_sha256": sha256,
        "summary": {
            "comments": len(comments),
            "revisions": len(state["revisions"]),
            "highlights": len(state["highlights"]),
            "placeholders": len(placeholders),
            "unverified_numbers": len(unverified_numbers),
            "tables": ti,
            "media": len(media),
        },
        "comments": comments,
        "revisions": state["revisions"],
        "highlights": state["highlights"],
        "placeholders": placeholders,
        "unverified_numbers": unverified_numbers,
        "headers_footers": headers_footers,
        "media": media,
    }

    if out_dir is not None:
        out = Path(out_dir)
        out.mkdir(parents=True, exist_ok=True)
        (out / "review_extract.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        (out / "document_annotated.txt").write_text("\n".join(lines), encoding="utf-8")

    return result


def _collect_flags(loc, text, placeholders, unverified_numbers):
    if not text:
        return
    if PLACEHOLDER_RE.search(text):
        placeholders.append({"location": loc, "text": text[:160]})
    if SUSPECT_NUM_RE.search(text) and not CITE_OR_SOURCE_RE.search(text):
        unverified_numbers.append({"location": loc, "text": text[:160]})


def build_advisor_review_markdown(extracted, *, title="", school="", author=""):
    today = datetime.date.today().isoformat()
    src_name = Path(extracted.get("source_file", "原稿.docx")).name
    sha = extracted.get("source_sha256", "")
    summary = extracted.get("summary", {})
    comments = extracted.get("comments", [])
    revisions = extracted.get("revisions", [])
    highlights = extracted.get("highlights", [])
    placeholders = extracted.get("placeholders", [])
    unverified_nums = extracted.get("unverified_numbers", [])

    md = [
        f"# 导师视角复核记录（{title or src_name}）",
        "",
        f"- **复核日期**：{today}",
        f"- **学校与模板**：{school or '【待填：学校与模板版本】'}",
        f"- **学生 / 导师**：{author or '【待填】'}",
        f"- **原稿来源**：`{src_name}`（SHA-256：`{sha}`）",
        f"- **原稿解包统计**：批注 `{summary.get('comments', 0)}` 条 · 修订痕迹 `{summary.get('revisions', 0)}` 处 · 彩色/高亮标记 `{summary.get('highlights', 0)}` 处 · 占位残留 `{summary.get('placeholders', 0)}` 处 · 待核数字 `{summary.get('unverified_numbers', 0)}` 处",
        "",
        "---",
        "",
        "## 一、导师批注与修订痕迹逐条闭环核对",
        "",
        "| 编号 / 类型 | 位置 / 锚点 | 原意见 / 修订要点 | 修订落实位置与改法 | 核验状态 |",
        "| :--- | :--- | :--- | :--- | :--- |",
    ]
    if comments:
        for c in comments:
            anchor = (c.get("anchor") or "全文/段落").replace("|", "｜").replace("\n", " ")
            text = (c.get("text") or "").replace("|", "｜").replace("\n", " ")
            md.append(f"| `C{c['id']}` ({c.get('author', '')}) | {anchor[:40]} | {text} | 【待填修订落点】 | 待落实 |")
    if revisions:
        for idx, rev in enumerate(revisions[:20], 1):
            label = "插入修订" if rev["type"] == "ins" else "删除修订"
            txt = rev["text"].replace("|", "｜").replace("\n", " ")
            md.append(f"| `REV-{idx}` ({label}) | 原稿修订痕迹 | {txt[:120]} | 【待确认接受/拒绝】 | 待落实 |")
    if not comments and not revisions:
        md.append("| 无批注/修订 | 全文 | 原稿未检出 Word 批注或修订痕迹 | 按导师口头/书面要求逐项填写 | 待核 |")

    md.extend([
        "",
        "---",
        "",
        "## 二、文献真实性与题录核验台账",
        "",
        "- 中文文献（待补核验篇数与数据库/期刊官网来源）：",
        "- 英文文献（待补 Crossref DOI / 原刊核验结果）：",
        "",
        "---",
        "",
        "## 三、数据真实性复核与待人工确认项（防盲从无出处数字）",
        "",
        "> 原则：对原稿或批注中查无单一官方出处的数字、比例或泛化口径，严禁直接写成既定事实，须改用可核验的多口径公开数据替代，并将原数字单列于此待作者/导师确认。",
        "",
    ])
    if unverified_nums:
        for item in unverified_nums[:15]:
            md.append(f"- `{item['location']}` 待核数字/比例：{item['text']}")
    else:
        md.append("- 原稿未检出明显无出处比例/数字，仍须人工复核正文全部表格与定量陈述。")

    if highlights:
        md.extend(["", "### 原稿彩色/高亮提示摘录", ""])
        for h in highlights[:15]:
            md.append(f"- `{' '.join(h['marks'])}`：{h['text']}")

    md.extend([
        "",
        "---",
        "",
        "## 四、楷体【待补】段落与缺失附件说明",
        "",
    ])
    if placeholders:
        for item in placeholders[:15]:
            md.append(f"- `{item['location']}` 原稿占位/待补：{item['text']}")
    else:
        md.append("- 如存在待补外文文献、缺失往届参考附件或未获企业授权的实测台账，请在此逐项列明并给出楷体【待补】体例示范。")

    md.extend([
        "",
        "---",
        "",
        "## 五、自动质检与本机 WPS 实机核验状态",
        "",
        "- **修订稿 DOCX SHA-256**：`【定稿后填写】`",
        "- **对应导出 PDF SHA-256**：`【每次改稿重导并绑定指纹】`",
        "- **结构验收（`batch.py` / `proposal.py`）**：待运行",
        "- **串题词 / 禁用词全量扫描（含图形文本框）**：待运行",
        "- **原生矢量图审计（`native_drawing.py audit`）**：待运行（如涉及技术路线图）",
        "- **本机 WPS Office 实机核验**：待打开确认页数、框线、字体缺失与分页（未实机核验项须如实列明）",
        "",
    ])
    return "\n".join(md)


def main():
    parser = argparse.ArgumentParser(description="PaperOS Word 原稿批注修订拆解与导师复核记录工具")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_ext = sub.add_parser("extract", help="解包 Word 原稿的批注、修订痕迹、高亮与待核数字")
    p_ext.add_argument("docx", type=Path)
    p_ext.add_argument("--out", type=Path, default=None, help="可选输出目录（写入 review_extract.json 与 document_annotated.txt）")

    p_scf = sub.add_parser("scaffold", help="基于解包结果生成标准《导师视角复核记录.md》骨架")
    p_scf.add_argument("input", type=Path, help="review_extract.json 或原始 .docx 路径")
    p_scf.add_argument("--out", type=Path, required=True, help="输出 Markdown 文件路径")
    p_scf.add_argument("--title", type=str, default="")
    p_scf.add_argument("--school", type=str, default="")
    p_scf.add_argument("--author", type=str, default="")

    args = parser.parse_args()
    if args.cmd == "extract":
        res = extract_docx_review(args.docx, out_dir=args.out)
        print(json.dumps(res["summary"], ensure_ascii=False, indent=2))
    else:
        if args.input.suffix.lower() == ".docx":
            extracted = extract_docx_review(args.input)
        else:
            extracted = json.loads(args.input.read_text(encoding="utf-8-sig"))
        md = build_advisor_review_markdown(extracted, title=args.title, school=args.school, author=args.author)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(md, encoding="utf-8")
        print(f"已生成导师视角复核记录骨架: {args.out}")


if __name__ == "__main__":
    main()
