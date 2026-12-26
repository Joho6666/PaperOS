#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PaperOS 原生 WPS / Word DrawingML 流程图生成与审计工具。
基于 wpg:wgp + wps:wsp 原生矢量图形模块，0 嵌入位图，全部文字与框线可在 WPS 文字 / Word 中直接双击编辑。
"""
import argparse
import json
import re
import sys
import zipfile
from pathlib import Path
from lxml import etree

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
WP_NS = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
WPS_NS = "http://schemas.microsoft.com/office/word/2010/wordprocessingShape"
WPG_NS = "http://schemas.microsoft.com/office/word/2010/wordprocessingGroup"

W = f"{{{W_NS}}}"
WP = f"{{{WP_NS}}}"
A = f"{{{A_NS}}}"
WPS = f"{{{WPS_NS}}}"
WPG = f"{{{WPG_NS}}}"
XML_SPACE = "{http://www.w3.org/XML/1998/namespace}space"

EMU_PER_PT = 12700
NSMAP = {
    "w": W_NS,
    "wp": WP_NS,
    "a": A_NS,
    "wps": WPS_NS,
    "wpg": WPG_NS,
}


def _make_rpr(sz_hp, bold=False, color="111827", font_ea="宋体", font_en="Times New Roman"):
    rpr = etree.Element(f"{W}rPr")
    rf = etree.SubElement(rpr, f"{W}rFonts")
    rf.set(f"{W}ascii", font_en)
    rf.set(f"{W}hAnsi", font_en)
    rf.set(f"{W}eastAsia", font_ea)
    rf.set(f"{W}cs", font_en)
    rf.set(f"{W}hint", "eastAsia")
    if bold:
        etree.SubElement(rpr, f"{W}b")
        etree.SubElement(rpr, f"{W}bCs")
    c = etree.SubElement(rpr, f"{W}color")
    c.set(f"{W}val", color)
    sz = etree.SubElement(rpr, f"{W}sz")
    sz.set(f"{W}val", str(sz_hp))
    szc = etree.SubElement(rpr, f"{W}szCs")
    szc.set(f"{W}val", str(sz_hp))
    return rpr


def _make_box_wsp(
    shape_id,
    name,
    x,
    y,
    w,
    h,
    lines,
    *,
    prst="roundRect",
    adj=8000,
    fill="FFFFFF",
    stroke="1F2937",
    stroke_pt=0.9,
    dashed=False,
    anchor="ctr",
    pad_lr_pt=2.5,
    pad_tb_pt=1.5,
):
    wsp = etree.Element(f"{WPS}wsp")
    etree.SubElement(wsp, f"{WPS}cNvPr", id=str(shape_id), name=name)
    csp = etree.SubElement(wsp, f"{WPS}cNvSpPr")
    etree.SubElement(csp, f"{A}spLocks", noChangeArrowheads="1")

    sp_pr = etree.SubElement(wsp, f"{WPS}spPr", bwMode="auto")
    xfrm = etree.SubElement(sp_pr, f"{A}xfrm")
    etree.SubElement(xfrm, f"{A}off", x=str(int(round(x))), y=str(int(round(y))))
    etree.SubElement(xfrm, f"{A}ext", cx=str(int(round(w))), cy=str(int(round(h))))

    pg = etree.SubElement(sp_pr, f"{A}prstGeom", prst=prst)
    av = etree.SubElement(pg, f"{A}avLst")
    if prst == "roundRect" and adj is not None:
        etree.SubElement(av, f"{A}gd", name="adj", fmla=f"val {adj}")

    if fill is None:
        etree.SubElement(sp_pr, f"{A}noFill")
    else:
        sf = etree.SubElement(sp_pr, f"{A}solidFill")
        etree.SubElement(sf, f"{A}srgbClr", val=fill)

    ln = etree.SubElement(sp_pr, f"{A}ln", w=str(int(round(stroke_pt * EMU_PER_PT))))
    if stroke is None:
        etree.SubElement(ln, f"{A}noFill")
    else:
        lsf = etree.SubElement(ln, f"{A}solidFill")
        etree.SubElement(lsf, f"{A}srgbClr", val=stroke)
        if dashed:
            etree.SubElement(ln, f"{A}prstDash", val="dash")
        etree.SubElement(ln, f"{A}round")
        etree.SubElement(ln, f"{A}headEnd")
        etree.SubElement(ln, f"{A}tailEnd")

    if lines is not None:
        txbx = etree.SubElement(wsp, f"{WPS}txbx")
        tc = etree.SubElement(txbx, f"{W}txbxContent")
        for text, sz_hp, bold, color, line_hp in lines:
            p = etree.SubElement(tc, f"{W}p")
            ppr = etree.SubElement(p, f"{W}pPr")
            sp = etree.SubElement(ppr, f"{W}spacing")
            sp.set(f"{W}before", "0")
            sp.set(f"{W}after", "0")
            sp.set(f"{W}line", str(line_hp))
            sp.set(f"{W}lineRule", "exact")
            jc = etree.SubElement(ppr, f"{W}jc")
            jc.set(f"{W}val", "center")
            r = etree.SubElement(p, f"{W}r")
            r.append(_make_rpr(sz_hp, bold=bold, color=color))
            t = etree.SubElement(r, f"{W}t")
            t.set(XML_SPACE, "preserve")
            t.text = str(text)

    l_ins = str(int(round(pad_lr_pt * EMU_PER_PT)))
    t_ins = str(int(round(pad_tb_pt * EMU_PER_PT)))
    bpr = etree.SubElement(
        wsp,
        f"{WPS}bodyPr",
        rot="0",
        vert="horz",
        wrap="square",
        lIns=l_ins,
        tIns=t_ins,
        rIns=l_ins,
        bIns=t_ins,
        anchor=anchor,
        anchorCtr="0",
        upright="1",
    )
    etree.SubElement(bpr, f"{A}noAutofit")
    return wsp


def _make_line_wsp(
    shape_id,
    name,
    x1,
    y1,
    x2,
    y2,
    *,
    color="1F2937",
    width_pt=1.0,
    arrow_end=False,
    dashed=False,
):
    flip_h = x2 < x1
    flip_v = y2 < y1
    ox = min(x1, x2)
    oy = min(y1, y2)
    cx = abs(x2 - x1)
    cy = abs(y2 - y1)

    wsp = etree.Element(f"{WPS}wsp")
    etree.SubElement(wsp, f"{WPS}cNvPr", id=str(shape_id), name=name)
    cn = etree.SubElement(wsp, f"{WPS}cNvCnPr")
    etree.SubElement(cn, f"{A}cxnSpLocks", noChangeShapeType="1")

    sp_pr = etree.SubElement(wsp, f"{WPS}spPr", bwMode="auto")
    xfrm_attrs = {}
    if flip_h:
        xfrm_attrs["flipH"] = "1"
    if flip_v:
        xfrm_attrs["flipV"] = "1"
    xfrm = etree.SubElement(sp_pr, f"{A}xfrm", **xfrm_attrs)
    etree.SubElement(xfrm, f"{A}off", x=str(int(round(ox))), y=str(int(round(oy))))
    etree.SubElement(xfrm, f"{A}ext", cx=str(int(round(cx))), cy=str(int(round(cy))))

    pg = etree.SubElement(sp_pr, f"{A}prstGeom", prst="line")
    etree.SubElement(pg, f"{A}avLst")
    etree.SubElement(sp_pr, f"{A}noFill")

    ln = etree.SubElement(sp_pr, f"{A}ln", w=str(int(round(width_pt * EMU_PER_PT))))
    lsf = etree.SubElement(ln, f"{A}solidFill")
    etree.SubElement(lsf, f"{A}srgbClr", val=color)
    if dashed:
        etree.SubElement(ln, f"{A}prstDash", val="dash")
    etree.SubElement(ln, f"{A}round")
    etree.SubElement(ln, f"{A}headEnd")
    if arrow_end:
        etree.SubElement(ln, f"{A}tailEnd", type="triangle", w="med", len="med")
    else:
        etree.SubElement(ln, f"{A}tailEnd")

    etree.SubElement(wsp, f"{WPS}bodyPr")
    return wsp


def _normalize_lines(items, sz_hp=14, bold=False, color="1F2937", line_hp=195):
    if isinstance(items, str):
        items = [x for x in items.split("\n") if x.strip()]
    return [(str(line), sz_hp, bold, color, line_hp) for line in (items or []) if str(line).strip()]


def build_drawing_paragraph(spec, docpr_id=101, start_shape_id=200):
    """
    依据声明式 JSON 规格构建居中 w:p（内嵌 wp:inline -> wpg:wgp 原生流程图）。
    spec 字段:
      title: 图名称（元数据用）
      headers: [左栏标题, 中栏标题, 右栏标题]
      legend: 底部图例说明（可选）
      width_pt: 画布宽度（默认 420）
      stages: [
        {
          "stage": ["选题与", "理论准备"],  # 或字符串
          "chapter": "（第一章）",          # 可选
          "title": "主步骤标题",
          "items": [{"title": "子项", "lines": ["说明1"]}],  # 可选 2-4 并列子框
          "body": ["说明行1", "说明行2"],   # 可选纯文本说明（无 items 时）
          "method": {"title": "文献分析法", "lines": ["期刊数据库", "理论梳理"]},
          "highlight": false               # 终稿/总结阶段可用浅灰底强调
        }
      ]
    """
    stages = spec.get("stages") or []
    if not stages:
        raise ValueError("流程图规格至少需要 1 个 stages 阶段")

    width_pt = int(spec.get("width_pt") or 420)
    headers = spec.get("headers") or ["研究阶段", "核心研究步骤与章节对应", "拟用方法与依据"]
    legend = spec.get("legend", "图例说明：实线箭头表示主研究流程推进方向，虚线箭头表示对应阶段拟用的研究方法与资料依据。")

    c1x, c1w = 2, 54
    c3w = 88
    c2x = c1x + c1w + 6
    c2w = width_pt - c2x - c3w - 8
    c2mid = c2x + c2w // 2
    c3x = c2x + c2w + 6

    row_gap = 14
    hdr_y, hdr_h = 6, 22
    y_cursor = hdr_y + hdr_h + 8

    # 预计算每阶段高度以得出总画布高度
    stage_heights = []
    for st in stages:
        items = st.get("items") or []
        body = st.get("body") or []
        if items:
            max_sub_lines = max(1 + len(it.get("lines") or []) for it in items)
            h = max(62, 32 + max_sub_lines * 12)
        elif body:
            h = max(48, 28 + len(body) * 13)
        else:
            h = 44
        method_lines = len((st.get("method") or {}).get("lines") or [])
        h = max(h, 24 + method_lines * 13)
        stage_heights.append(h)

    legend_h = 24 if legend else 8
    total_h = y_cursor + sum(stage_heights) + row_gap * max(0, len(stages) - 1) + legend_h + 8

    shapes = []
    sid = int(start_shape_id)

    def next_id():
        nonlocal sid
        sid += 1
        return sid

    def add_box(x, y, w, h, lines, name=None, **kw):
        i = next_id()
        shapes.append(_make_box_wsp(i, name or f"Shape_{i}", x, y, w, h, lines, **kw))

    def add_line(x1, y1, x2, y2, name=None, **kw):
        i = next_id()
        shapes.append(_make_line_wsp(i, name or f"Line_{i}", x1, y1, x2, y2, **kw))

    # 外框
    add_box(0, 0, width_pt, total_h, None, name="CanvasBorder", prst="rect", fill="FFFFFF", stroke="CBD5E1", stroke_pt=0.75)

    # 顶部三栏标题
    add_box(c1x + 2, hdr_y, c1w - 2, hdr_h, [(headers[0], 17, True, "111827", 240)], adj=10000, fill="E5E7EB", stroke="374151", stroke_pt=0.85)
    add_box(c2x, hdr_y, c2w, hdr_h, [(headers[1], 17, True, "111827", 240)], adj=5000, fill="E5E7EB", stroke="374151", stroke_pt=0.85)
    add_box(c3x, hdr_y, c3w - 2, hdr_h, [(headers[2], 17, True, "111827", 240)], adj=10000, fill="E5E7EB", stroke="374151", stroke_pt=0.85)

    y = y_cursor
    for idx, (st, h) in enumerate(zip(stages, stage_heights)):
        # 左栏：阶段标签
        stage_lines = _normalize_lines(st.get("stage") or f"阶段 {idx + 1}", sz_hp=17, bold=True, color="111827", line_hp=230)
        if st.get("chapter"):
            stage_lines.append((str(st["chapter"]), 13, False, "374151", 190))
        add_box(c1x + 2, y, c1w - 2, h, stage_lines, adj=8000, fill="F3F4F6", stroke="374151", stroke_pt=0.85)

        # 中栏：步骤主框
        items = st.get("items") or []
        body = st.get("body") or []
        title = str(st.get("title") or "").strip()
        box_fill = "E5E7EB" if st.get("highlight") else "FFFFFF"

        if items:
            add_box(c2x, y, c2w, h, None, adj=6000, fill=box_fill, stroke="1F2937", stroke_pt=1.0)
            if title:
                add_box(c2x + 6, y + 4, c2w - 12, 17, [(title, 15, True, "111827", 215)], prst="rect", fill=None, stroke=None, pad_lr_pt=1.0)
                add_line(c2x + 10, y + 22, c2x + c2w - 10, y + 22, color="CBD5E1", width_pt=0.65)
            sub_y = y + (27 if title else 6)
            sub_h = h - (33 if title else 12)
            gap = 5
            n = len(items)
            sub_w = (c2w - 12 - gap * (n - 1)) / n
            for j, it in enumerate(items):
                bx = c2x + 6 + j * (sub_w + gap)
                sub_lines = []
                if it.get("title"):
                    sub_lines.append((str(it["title"]), 13 if n >= 4 else 14, True, "111827", 185))
                sub_lines.extend(_normalize_lines(it.get("lines") or [], sz_hp=12, bold=False, color="374151", line_hp=170))
                add_box(
                    bx,
                    sub_y,
                    sub_w,
                    sub_h,
                    sub_lines,
                    adj=8000,
                    fill="F9FAFB",
                    stroke="374151",
                    stroke_pt=0.75,
                    pad_lr_pt=0.8,
                    pad_tb_pt=1.0,
                )
        else:
            main_lines = []
            if title:
                main_lines.append((title, 16, True, "111827", 225))
            main_lines.extend(_normalize_lines(body, sz_hp=13, bold=False, color="1F2937", line_hp=190))
            add_box(c2x, y, c2w, h, main_lines, adj=8000, fill=box_fill, stroke="1F2937", stroke_pt=1.0)

        # 右栏：方法与依据（虚线框 + 虚线指向中栏）
        method = st.get("method")
        if method:
            m_lines = []
            if isinstance(method, str):
                m_lines = _normalize_lines(method, sz_hp=14, bold=True, color="111827", line_hp=200)
            else:
                if method.get("title"):
                    m_lines.append((str(method["title"]), 14, True, "111827", 200))
                m_lines.extend(_normalize_lines(method.get("lines") or [], sz_hp=12, bold=False, color="374151", line_hp=175))
            mh = max(36, h - 8)
            my = y + (h - mh) / 2
            add_box(c3x, my, c3w - 2, mh, m_lines, adj=8000, fill="F9FAFB", stroke="4B5563", stroke_pt=0.8, dashed=True, pad_lr_pt=1.2)
            add_line(c3x, y + h / 2, c2x + c2w + 1, y + h / 2, color="4B5563", width_pt=0.8, arrow_end=True, dashed=True)

        # 阶段间主流程实线箭头
        if idx < len(stages) - 1:
            add_line(c2mid, y + h, c2mid, y + h + row_gap, color="1F2937", width_pt=0.95, arrow_end=True)

        y += h + row_gap

    # 底部图例
    if legend:
        ly = total_h - legend_h
        add_line(40, ly + 2, width_pt - 40, ly + 2, color="CBD5E1", width_pt=0.6)
        add_box(10, ly + 4, width_pt - 20, 18, [(legend, 13, False, "374151", 190)], prst="rect", fill=None, stroke=None)

    cx_emu = width_pt * EMU_PER_PT
    cy_emu = int(round(total_h)) * EMU_PER_PT

    p = etree.Element(f"{W}p", nsmap=NSMAP)
    ppr = etree.SubElement(p, f"{W}pPr")
    jc = etree.SubElement(ppr, f"{W}jc")
    jc.set(f"{W}val", "center")
    sp = etree.SubElement(ppr, f"{W}spacing")
    sp.set(f"{W}before", "60")
    sp.set(f"{W}after", "40")
    sp.set(f"{W}line", "240")
    sp.set(f"{W}lineRule", "auto")
    etree.SubElement(ppr, f"{W}keepNext")

    r = etree.SubElement(p, f"{W}r")
    drawing = etree.SubElement(r, f"{W}drawing")
    inline = etree.SubElement(drawing, f"{WP}inline", distT="0", distB="0", distL="0", distR="0")
    etree.SubElement(inline, f"{WP}extent", cx=str(cx_emu), cy=str(cy_emu))
    etree.SubElement(inline, f"{WP}effectExtent", l="0", t="0", r="0", b="0")
    title_attr = str(spec.get("title") or "研究技术路线图")
    etree.SubElement(inline, f"{WP}docPr", id=str(docpr_id), name=f"{title_attr}_WPS原生组合", descr=title_attr)
    cnv = etree.SubElement(inline, f"{WP}cNvGraphicFramePr")
    etree.SubElement(cnv, f"{A}graphicFrameLocks", noChangeAspect="1")

    graphic = etree.SubElement(inline, f"{A}graphic")
    gd = etree.SubElement(graphic, f"{A}graphicData", uri=WPG_NS)
    wgp = etree.SubElement(gd, f"{WPG}wgp")
    etree.SubElement(wgp, f"{WPG}cNvGrpSpPr")

    grp_sp_pr = etree.SubElement(wgp, f"{WPG}grpSpPr", bwMode="auto")
    xfrm = etree.SubElement(grp_sp_pr, f"{A}xfrm")
    etree.SubElement(xfrm, f"{A}off", x="0", y="0")
    etree.SubElement(xfrm, f"{A}ext", cx=str(cx_emu), cy=str(cy_emu))
    etree.SubElement(xfrm, f"{A}chOff", x="0", y="0")
    etree.SubElement(xfrm, f"{A}chExt", cx=str(width_pt), cy=str(int(round(total_h))))

    for sh in shapes:
        wgp.append(sh)

    return p


def _next_unique_ids(doc_root):
    existing_docpr = [int(el.get("id")) for el in doc_root.iter(f"{WP}docPr") if (el.get("id") or "").isdigit()]
    existing_shape = [int(el.get("id")) for el in doc_root.iter(f"{WPS}cNvPr") if (el.get("id") or "").isdigit()]
    return (max(existing_docpr) + 1 if existing_docpr else 101), (max(existing_shape) + 1 if existing_shape else 200)


def _make_caption_paragraph(caption):
    p = etree.Element(f"{W}p")
    ppr = etree.SubElement(p, f"{W}pPr")
    jc = etree.SubElement(ppr, f"{W}jc")
    jc.set(f"{W}val", "center")
    sp = etree.SubElement(ppr, f"{W}spacing")
    sp.set(f"{W}before", "40")
    sp.set(f"{W}after", "120")
    r = etree.SubElement(p, f"{W}r")
    r.append(_make_rpr(21, bold=False, color="000000"))
    t = etree.SubElement(r, f"{W}t")
    t.text = str(caption)
    return p


def insert_into_docx(spec, out_path, *, source_docx=None, anchor=None, table_cell=None, caption=None):
    """将原生 DrawingML 流程图写入新 DOCX，或插入到已有 DOCX 的锚点段落/指定表格单元格。"""
    from docx import Document

    doc = Document(str(source_docx)) if source_docx else Document()
    body = doc.element.body
    docpr_id, start_sid = _next_unique_ids(body)
    draw_p = build_drawing_paragraph(spec, docpr_id=docpr_id, start_shape_id=start_sid)
    cap_text = caption if caption is not None else spec.get("caption")
    cap_p = _make_caption_paragraph(cap_text) if cap_text else None

    if table_cell is not None:
        t_idx, r_idx, c_idx = table_cell
        tc = doc.tables[t_idx].rows[r_idx].cells[c_idx]._tc
        # 若原单元格仅含空占位段，保留后追加或替换首个空段
        tc.append(draw_p)
        if cap_p is not None:
            tc.append(cap_p)
    elif anchor:
        placed = False
        for p in doc.paragraphs:
            if anchor in p.text:
                p._p.addnext(draw_p)
                if cap_p is not None:
                    draw_p.addnext(cap_p)
                placed = True
                break
        if not placed:
            raise ValueError(f"未找到锚点文本: {anchor}")
    else:
        sect = body.find(f"{W}sectPr")
        if sect is not None:
            sect.addprevious(draw_p)
            if cap_p is not None:
                sect.addprevious(cap_p)
        else:
            body.append(draw_p)
            if cap_p is not None:
                body.append(cap_p)

    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(out))
    return audit_native_drawing(out)


def audit_native_drawing(docx_path):
    """审计 DOCX 中的 WPS/Word 原生 DrawingML 图模块结构。"""
    p = Path(docx_path)
    with zipfile.ZipFile(p) as z:
        root = etree.fromstring(z.read("word/document.xml"))
        media = [n for n in z.namelist() if n.startswith("word/media/")]
    groups = list(root.iter(f"{WPG}wgp"))
    shapes = list(root.iter(f"{WPS}wsp"))
    textboxes = list(root.iter(f"{WPS}txbx"))
    connectors = [s for s in shapes if s.find(f".//{A}prstGeom[@prst='line']") is not None]
    shape_ids = [el.get("id") for el in root.iter(f"{WPS}cNvPr") if el.get("id")]
    docpr_ids = [el.get("id") for el in root.iter(f"{WP}docPr") if el.get("id")]
    dup_shape_ids = sorted({x for x in shape_ids if shape_ids.count(x) > 1})
    dup_docpr_ids = sorted({x for x in docpr_ids if docpr_ids.count(x) > 1})
    txbx_text = "".join("".join(t.text or "" for t in tb.iter(f"{W}t")) for tb in textboxes)
    text_chars = len(re.sub(r"\s+", "", txbx_text))
    passed = (
        len(groups) >= 1
        and len(shapes) >= 1
        and len(media) == 0
        and not dup_shape_ids
        and not dup_docpr_ids
    )
    return {
        "file": str(p),
        "bitmap_count": len(media),
        "group_count": len(groups),
        "shape_count": len(shapes),
        "textbox_count": len(textboxes),
        "connector_count": len(connectors),
        "duplicate_shape_ids": dup_shape_ids,
        "duplicate_docpr_ids": dup_docpr_ids,
        "text_chars": text_chars,
        "passed": passed,
    }


def main():
    parser = argparse.ArgumentParser(description="PaperOS 原生 WPS/Word DrawingML 流程图工具")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_render = sub.add_parser("render", help="按 JSON 规格渲染原生 DrawingML 流程图到 DOCX")
    p_render.add_argument("spec", type=Path)
    p_render.add_argument("output", type=Path)
    p_render.add_argument("--source", type=Path, default=None, help="可选：待插入的已有 DOCX 模板")
    p_render.add_argument("--anchor", type=str, default=None, help="可选：在包含该文本的段落后插入")
    p_render.add_argument("--cell", type=str, default=None, help="可选：表格单元格位置 table,row,col (0-based)")
    p_render.add_argument("--caption", type=str, default=None, help="可选：图题文字")

    p_audit = sub.add_parser("audit", help="审计 DOCX 中的原生 DrawingML 流程图结构")
    p_audit.add_argument("docx", type=Path)

    args = parser.parse_args()
    if args.cmd == "render":
        spec = json.loads(args.spec.read_text(encoding="utf-8-sig"))
        cell = tuple(int(x) for x in args.cell.split(",")) if args.cell else None
        result = insert_into_docx(spec, args.output, source_docx=args.source, anchor=args.anchor, table_cell=cell, caption=args.caption)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        sys.exit(0 if result["passed"] else 1)
    else:
        result = audit_native_drawing(args.docx)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        sys.exit(0 if result["passed"] else 1)


if __name__ == "__main__":
    main()
