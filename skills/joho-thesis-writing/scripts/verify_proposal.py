#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
开题报告 Word (.docx) 综合自动质检脚本
检查项：
1. 各栏汉字数（对照通用高校开题手册基准）
2. 参考文献：总篇数、先中后英分组、正文首次引用严格 [1]..[N] 顺排、零漏引/越界
3. 正文全部 [n] 角标是否为 Word 原生上标 (vertAlign="superscript")
4. 矢量技术路线图方框内容提取
5. 去 AI 味与标点/句长指标（可选对照往届真人范文 .docx/.txt 基线）
6. 可选自定义禁用词/已删内容残留检测 (--forbid)
"""

import argparse
import os
import re
import sys
import zipfile
from collections import Counter
from lxml import etree

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
WPS_NS = "http://schemas.microsoft.com/office/word/2010/wordprocessingShape"
W = f"{{{W_NS}}}"
WPS = f"{{{WPS_NS}}}"

CITE_PAT = re.compile(r"\[(\d+)\]")
CN_PAT = re.compile(r"[\u4e00-\u9fff]")

DEFAULT_AI_TELLS = [
    "；", "——", "—",
    "综上所述", "由此可见", "值得注意的是", "总体来看", "与此同时",
    "日益凸显", "加速融入", "亟待", "赋能", "深刻重塑",
    "不仅", "并非", "而是", "而非", "与其说",
    "仅作初步尝试", "只能提供有限参考", "保持严谨的推断边界",
]

SECTION_HINTS = [
    ("目的及意义", "一、目的及意义"),
    ("国内外研究现状", "二、国内外研究现状"),
    ("研究的主要内容", "三、主要内容"),
    ("研究思路", "四、研究思路与方法"),
    ("工作安排", "五、研究进度"),
    ("参考文献", "六、参考文献目录"),
]


def extract_text_from_elem(elem):
    return "".join(t.text or "" for t in elem.iter(f"{W}t"))


def is_ref_heading(text):
    t = text.strip()
    return ("参考文献" in t) and len(t) <= 20


def is_review_table(tbl):
    rows = tbl.findall(f"{W}tr")
    if not rows:
        return False
    first_txt = extract_text_from_elem(rows[0]).strip()
    return first_txt.startswith("指导教师意见") or first_txt.startswith("教研室审查意见")


def load_docx_sections(path):
    """Extract body sections, reference entries, superscript stats, and drawing boxes from a .docx."""
    with zipfile.ZipFile(path, "r") as z:
        root = etree.fromstring(z.read("word/document.xml"))

    body = root.find(f"{W}body")
    tables = body.findall(f"{W}tbl")

    # Find cover title
    cover_title = ""
    for p in body.findall(f"{W}p"):
        t = extract_text_from_elem(p).strip()
        if "目" in t and ("：" in t or ":" in t) and len(t) > 6:
            cover_title = t
            break

    sections = []
    refs = []
    body_cells = []
    ref_cells = []
    roadmap_boxes = []

    for tbl in tables:
        if is_review_table(tbl):
            continue
        rows = tbl.findall(f"{W}tr")
        idx = 0
        while idx < len(rows):
            cells = rows[idx].findall(f"{W}tc")
            if len(cells) == 1:
                heading_txt = extract_text_from_elem(cells[0]).strip()
                matched_label = None
                for hint, label in SECTION_HINTS:
                    if hint in heading_txt and len(heading_txt) <= 35:
                        matched_label = label
                        break
                if matched_label and idx + 1 < len(rows):
                    content_cell = rows[idx + 1].findall(f"{W}tc")[0]
                    paras = [extract_text_from_elem(p).strip() for p in content_cell.findall(f"{W}p")]
                    paras = [p for p in paras if p]
                    if is_ref_heading(heading_txt):
                        refs.extend(paras)
                        ref_cells.append(content_cell)
                    else:
                        sections.append((matched_label, paras))
                        body_cells.append(content_cell)
                    idx += 2
                    continue
            idx += 1

    # Extract roadmap boxes from body cells
    for cell in body_cells:
        for wsp in cell.iter(f"{WPS}wsp"):
            lines = [extract_text_from_elem(p).strip() for p in wsp.iter(f"{W}p")]
            lines = [l for l in lines if l]
            if lines:
                roadmap_boxes.append(" / ".join(lines))

    # Superscript check across all body cells
    sup_ok = 0
    non_sup = []
    for cell in body_cells:
        for p in cell.findall(f"{W}p"):
            for r in p.findall(f"{W}r"):
                t = r.find(f"{W}t")
                if t is not None and t.text and CITE_PAT.search(t.text):
                    va = r.find(f"{W}rPr/{W}vertAlign")
                    if va is not None and va.get(f"{W}val") == "superscript":
                        sup_ok += len(CITE_PAT.findall(t.text))
                    else:
                        non_sup.append(t.text)

    body_text = "\n\n".join("\n".join(ps) for _, ps in sections)
    return {
        "cover_title": cover_title,
        "sections": sections,
        "body_text": body_text,
        "refs": refs,
        "sup_ok": sup_ok,
        "non_sup": non_sup,
        "roadmap_boxes": roadmap_boxes,
    }


def load_plain_text(path):
    if path.lower().endswith(".docx"):
        data = load_docx_sections(path)
        return data["body_text"]
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def stylometric_stats(text):
    clean = CITE_PAT.sub("", text)
    sents = [s.strip() for s in re.split(r"[。！？]", clean) if len(CN_PAT.findall(s)) >= 4]
    clauses = [c.strip() for c in re.split(r"[，。；！？：]", clean) if len(CN_PAT.findall(c)) >= 2]
    commas = clean.count("，")
    comma_per_sent = round(commas / max(len(sents), 1), 2)
    avg_clause = round(sum(len(CN_PAT.findall(c)) for c in clauses) / max(len(clauses), 1), 1)
    return {
        "cn_chars": len(CN_PAT.findall(clean)),
        "semicolons": clean.count("；"),
        "dashes": clean.count("——") + clean.count("—"),
        "comma_per_sent": comma_per_sent,
        "avg_clause_len": avg_clause,
    }


def main():
    parser = argparse.ArgumentParser(description="开题报告 Word (.docx) 自动质检脚本")
    parser.add_argument("docx_path", help="待检开题报告 .docx 文件路径")
    parser.add_argument("--baseline", help="可选：往届真人范文 (.docx 或 .txt) 路径，用于风格基线对比")
    parser.add_argument("--forbid", default="", help="可选：逗号分隔的自定义禁用词/已删残留词")
    parser.add_argument("--min-refs", type=int, default=12, help="参考文献最低篇数（经管文默认12，理工可传10）")
    args = parser.parse_args()

    if not os.path.exists(args.docx_path):
        print(f"[ERROR] File not found: {args.docx_path}", file=sys.stderr)
        sys.exit(2)

    data = load_docx_sections(args.docx_path)
    hard_failures = []

    print(f"================ 开题报告自动质检报告 ================")
    print(f"文件: {os.path.basename(args.docx_path)}")
    if data["cover_title"]:
        print(f"封面: {data['cover_title']}")

    # 1. Word counts
    print("\n[1] 各栏汉字数")
    total_cn = 0
    for label, ps in data["sections"]:
        cnt = len(CN_PAT.findall("\n".join(ps)))
        total_cn += cnt
        print(f"  - {label}: {cnt} 汉字")
    print(f"  - 正文合计: {total_cn} 汉字")

    # 2. References & citation ordering
    print("\n[2] 参考文献与引用顺序校验")
    refs = data["refs"]
    n_refs = len(refs)
    lang_seq = ["CN" if CN_PAT.search(r[:12]) else "EN" for r in refs]
    cn_cnt = lang_seq.count("CN")
    en_cnt = lang_seq.count("EN")
    cn_first_ok = (lang_seq == ["CN"] * cn_cnt + ["EN"] * en_cnt)

    first_order = []
    for m in CITE_PAT.finditer(data["body_text"]):
        num = int(m.group(1))
        if num not in first_order:
            first_order.append(num)
    expected = list(range(1, n_refs + 1))
    seq_ok = (first_order == expected)
    uncited = sorted(set(expected) - set(first_order))
    out_of_range = sorted(set(first_order) - set(expected))

    print(f"  - 参考文献篇数: {n_refs}（中文 {cn_cnt}，英文 {en_cnt}，最低要求 {args.min_refs}）")
    print(f"  - 先中后英分组: {'PASS' if cn_first_ok else 'FAIL'}")
    print(f"  - 正文首次出现严格 1..{n_refs} 顺排: {'PASS' if seq_ok else 'FAIL'}")
    if not seq_ok:
        print(f"    实际首次顺序: {first_order}")
    if uncited:
        print(f"    [FAIL] 文末未在正文引用的条目: {uncited}")
    if out_of_range:
        print(f"    [FAIL] 正文越界引用编号: {out_of_range}")

    if n_refs < args.min_refs:
        hard_failures.append(f"参考文献少于 {args.min_refs} 篇 (实际 {n_refs})")
    if not cn_first_ok:
        hard_failures.append("参考文献未严格按先中后英分组")
    if not seq_ok or uncited or out_of_range:
        hard_failures.append("正文引用首次出现顺序与文末 1..N 不一致")

    # 3. Superscript check
    print("\n[3] 正文角标原生上标校验")
    sup_pass = (len(data["non_sup"]) == 0 and data["sup_ok"] > 0)
    print(f"  - 原生上标角标: {data['sup_ok']} 处 | 未设上标: {len(data['non_sup'])} 处 -> {'PASS' if sup_pass else 'FAIL'}")
    if data["non_sup"]:
        print(f"    未设上标片段: {data['non_sup'][:10]}")
        hard_failures.append(f"存在 {len(data['non_sup'])} 处正文引用未设原生上标")

    # 4. Roadmap boxes
    print("\n[4] 矢量技术路线图方框")
    if data["roadmap_boxes"]:
        for b in data["roadmap_boxes"]:
            print(f"  - {b}")
    else:
        print("  - (未检测到矢量技术路线图文本框，如为图片形式请人工目视核对)")

    # 5. De-AI & stylometric check
    print("\n[5] 去 AI 味与风格指标检测")
    stats = stylometric_stats(data["body_text"])
    print(f"  - 分号: {stats['semicolons']} | 破折号: {stats['dashes']} | 逗号/句: {stats['comma_per_sent']} | 片段均长: {stats['avg_clause_len']} 字")
    tells_hit = {t: data["body_text"].count(t) for t in DEFAULT_AI_TELLS if data["body_text"].count(t) > 0}
    if tells_hit:
        print(f"  - [WARN] 检出 AI 痕迹/标点项: {tells_hit}")
    else:
        print("  - AI 高频模板词与分号/破折号: 0 处 (PASS)")

    if args.baseline and os.path.exists(args.baseline):
        b_stats = stylometric_stats(load_plain_text(args.baseline))
        print(f"  - 真人范文基线 ({os.path.basename(args.baseline)}): 分号 {b_stats['semicolons']} | 破折号 {b_stats['dashes']} | 逗号/句 {b_stats['comma_per_sent']} | 片段均长 {b_stats['avg_clause_len']} 字")

    # 6. Custom forbidden terms
    if args.forbid.strip():
        print("\n[6] 自定义禁用词 / 删改残留检测")
        for kw in [x.strip() for x in args.forbid.split(",") if x.strip()]:
            c = data["body_text"].count(kw) + sum(r.count(kw) for r in refs)
            status = "PASS" if c == 0 else "FAIL"
            print(f"  - {kw!r}: {c} 处 ({status})")
            if c > 0:
                hard_failures.append(f"残留禁用词 {kw!r} ({c} 处)")

    print("\n================ 最终结论 ================")
    if not hard_failures:
        print("✅ 全部硬性指标校验通过！")
        sys.exit(0)
    else:
        print("❌ 未通过项：")
        for f in hard_failures:
            print(f"  - {f}")
        sys.exit(1)


if __name__ == "__main__":
    main()
