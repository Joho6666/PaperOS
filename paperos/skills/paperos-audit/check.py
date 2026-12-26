import sys, re, zipfile, json, pathlib, xml.etree.ElementTree as ET

PLACEHOLDER_RE = r'待补|待核实|TODO|XXX|#REF!|#DIV/0!'


def check(p):
    ext = p.suffix.lower()
    if ext == '.pdf':
        data = p.read_bytes()
        if not data.startswith(b'%PDF-') or b'%%EOF' not in data[-2048:]:
            raise ValueError('PDF 文件头或结尾缺失')
        from pypdf import PdfReader
        reader = PdfReader(p, strict=True)
        if not reader.pages:
            raise ValueError('空 PDF')
        text = [page.extract_text() or '' for page in reader.pages]
        flags = re.findall(r'待补|待核实|TODO|XXX', ''.join(text))[:20]
        flags.extend('第%d页无文本，检查是否扫描页或空页' % i for i, x in enumerate(text, 1) if not x.strip())
        env_warnings = []
        if re.search(r'[\u4e00-\u9fff]', ''.join(text)):
            try:
                import pymupdf
            except ImportError:
                msg = '缺少 PyMuPDF，中文字体未验证'
                env_warnings.append(msg)
                flags.append(msg)
            else:
                with pymupdf.open(p) as doc:
                    for i, page in enumerate(doc, 1):
                        missing = sum(
                            1 for span in page.get_texttrace()
                            for cp, gid, *_ in span['chars']
                            if 0x4e00 <= cp <= 0x9fff and gid == 0
                        )
                        if missing:
                            flags.append(f'第{i}页有{missing}个缺字，检查中文字体')
        out = {'parts': len(text), 'chars': sum(map(len, text)), 'flags': flags}
        if env_warnings:
            out['env_warnings'] = env_warnings
        return out

    pattern = {
        '.docx': r'word/(?:document|header\d+|footer\d+)\.xml',
        '.pptx': r'ppt/slides/slide\d+\.xml',
        '.xlsx': r'xl/worksheets/sheet\d+\.xml',
    }[ext]
    with zipfile.ZipFile(p) as z:
        if sum(x.file_size for x in z.infolist()) > 500 * 1024**2:
            raise ValueError('文件过大，请人工核验')
        if z.testzip() or '[Content_Types].xml' not in z.namelist():
            raise ValueError('Office 包损坏')
        parts = [n for n in z.namelist() if re.fullmatch(pattern, n)]
        if ext == '.docx' and 'word/document.xml' not in parts:
            raise ValueError('缺少正文、幻灯片或工作表')
        if not parts:
            raise ValueError('缺少正文、幻灯片或工作表')
        texts = []
        if ext == '.xlsx' and 'xl/sharedStrings.xml' in z.namelist():
            texts += [t.text or '' for t in ET.fromstring(z.read('xl/sharedStrings.xml')).iterfind('.//{*}t')]
        body_parts = ['word/document.xml'] if ext == '.docx' else parts
        for n in parts:
            root = ET.fromstring(z.read(n))
            texts.extend(x.text or '' for x in root.iter() if x.tag.endswith(('}t', '}v')))
        s = re.sub(r'\s+', '', ''.join(texts))
        if not s:
            raise ValueError('未识别到文本或数据，需人工检查')
        return {'parts': len(body_parts), 'chars': len(s), 'flags': re.findall(PLACEHOLDER_RE, s)[:20]}


if __name__ == '__main__':
    failed = not sys.argv[1:]
    for name in sys.argv[1:]:
        try:
            r = check(pathlib.Path(name))
            failed = failed or bool(r.get('flags'))
        except Exception as e:
            r = {'error': str(e)}
            failed = True
        print(json.dumps([name, r], ensure_ascii=False))
    sys.exit(int(failed))
