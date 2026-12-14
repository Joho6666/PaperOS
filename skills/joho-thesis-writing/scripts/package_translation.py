"""Append an original paper to a translation and verify a separate Word export."""
import argparse
from word_audit import snapshot
import io
from pathlib import Path
from tempfile import TemporaryDirectory

import docx
import fitz
from docx.shared import Mm, Pt
from docx.enum.section import WD_SECTION, WD_ORIENT


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def append_pages(word, original):
    section = word.add_section(WD_SECTION.NEW_PAGE)
    for part in (section.header, section.footer, section.first_page_header,
                 section.first_page_footer, section.even_page_header, section.even_page_footer):
        part.is_linked_to_previous = False
    section.orientation = WD_ORIENT.PORTRAIT
    section.page_width, section.page_height = Mm(210), Mm(297)
    section.left_margin = section.right_margin = Mm(1)
    section.top_margin = section.bottom_margin = Mm(1)
    section.header_distance = section.footer_distance = Mm(0)
    for element in section._sectPr.xpath('w:pgNumType|w:cols|w:docGrid|w:pgBorders'):
        section._sectPr.remove(element)
    for i, page in enumerate(original):
        p = word.add_paragraph(style='Normal')
        p.alignment = 1
        f = p.paragraph_format
        f.space_before = f.space_after = f.left_indent = f.right_indent = f.first_line_indent = Pt(0)
        f.line_spacing = 1.0
        f.page_break_before = bool(i)
        f.widow_control = f.keep_with_next = False
        run = p.add_run()
        run.font.size = Pt(1)
        width = min(205, 285 * page.rect.width / page.rect.height)
        pix = page.get_pixmap(dpi=300)
        shape = run.add_picture(io.BytesIO(pix.tobytes('png')), width=Mm(width))
        shape._inline.docPr.set('descr', f'外文原文第{i+1}页')


def verify(folder, draft, original, tables, shapes, render, source):
    before = snapshot(source)
    after = snapshot(folder / '译文及原文.docx')
    for key, items in before.items():
        if key in ('word/document.xml drawing', 'word/document.xml pict'):
            continue
        require(after.get(key) == items, f'合订 Word 与译稿不符，检查 {key}')
    w = docx.Document(folder / '译文及原文.docx')
    n = len(draft)
    require(len(w.tables) == tables, 'Word 表格数变化')
    require(len(w.inline_shapes) == shapes + len(original), 'Word 原文图像数量异常')
    with fitz.open(folder / '译文及原文.pdf') as final:
        require(len(final) == n + len(original), '成品 PDF 页数异常')
        for i, page in enumerate(final):
            src = draft[i] if i < n else original[i-n]
            require(page.read_contents() == src.read_contents() and page.get_text() == src.get_text(),
                    f'成品 PDF 第{i+1}页与来源不符')
    if render:
        from PIL import Image, ImageChops, ImageStat
        def thumb(page, clip=None):
            pix = page.get_pixmap(clip=clip)
            return Image.frombytes('RGB', (pix.width, pix.height), pix.samples).resize((165, 220))
        with fitz.open(render) as export:
            require(len(export) == n + len(original), 'Word 重导页数异常，检查分页')
            for i, page in enumerate(draft):
                require(export[i].get_text() == page.get_text(), f'译稿第{i+1}页文字或分页变化')
            for i, src in enumerate(original):
                page = export[n+i]
                images = page.get_image_info()
                require(len(images) == 1, f'原文第{i+1}页应仅有一张整页图')
                box = fitz.Rect(images[0]['bbox'])
                require(page.rect.contains(box) and max(box.width/page.rect.width, box.height/page.rect.height) > .9,
                        f'原文第{i+1}页越界或过小')
                diff = ImageStat.Stat(ImageChops.difference(thumb(page, box), thumb(src))).mean
                require(max(diff) < 12, f'原文第{i+1}页图像不符')
    print(f'译稿 {n} 页，原文 {len(original)} 页，共 {n+len(original)} 页，顶层表格 {tables} 张')
    print('Word 重导检查通过' if render else '已检查合并结果，待重导 Word 后运行 check')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['build', 'check'])
    for key in ('docx', 'pdf', 'original', 'out'):
        parser.add_argument('--' + key, type=Path, required=True)
    parser.add_argument('--tables', type=int)
    parser.add_argument('--render', type=Path)
    a = parser.parse_args()
    require((a.mode == 'check') == bool(a.render), '仅 check 模式需要 --render')
    require(not a.pdf.samefile(a.original), '译稿与原文不能是同一份 PDF')
    word = docx.Document(a.docx)
    tables, shapes = len(word.tables), len(word.inline_shapes)
    require(a.tables is None or tables == a.tables, f'译稿表格数量与预期不符，实际 {tables}')
    with fitz.open(a.pdf) as draft, fitz.open(a.original) as original:
        for src in (draft, original):
            require(src.is_pdf and not src.needs_pass and len(src), '请提供可读的非空 PDF')
        if a.mode == 'check':
            require(not a.render.samefile(a.out / '译文及原文.pdf'), '请单独重导 Word')
            require(a.render.stat().st_mtime_ns >= (a.out / '译文及原文.docx').stat().st_mtime_ns, '重导 PDF 比 Word 旧，请重导')
            verify(a.out, draft, original, tables, shapes, a.render, a.docx)
            return
        require(not a.out.exists(), '输出目录已存在，请用新目录避免覆盖')
        if len(draft) >= len(original):
            require(any(draft[len(draft)-len(original)+i].read_contents() != p.read_contents()
                        for i, p in enumerate(original)), '译稿已附原文')
        a.out.parent.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=a.out.parent) as tmp:
            folder = Path(tmp)
            append_pages(word, original)
            word.save(folder / '译文及原文.docx')
            with fitz.open(a.pdf) as combined:
                combined.insert_pdf(original)
                combined.set_toc(draft.get_toc() + [[1, '外文原文', len(draft)+1]])
                combined.save(folder / '译文及原文.pdf', deflate=True)
            verify(folder, draft, original, tables, shapes, None, a.docx)
            a.out.mkdir()
            for path in folder.iterdir():
                path.rename(a.out / path.name)


if __name__ == '__main__':
    main()
