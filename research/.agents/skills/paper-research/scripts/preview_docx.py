"""Render a local DOCX copy with a per-run LibreOffice profile and macOS CJK fonts."""
import argparse, os, shutil, subprocess, tempfile
from pathlib import Path
from xml.sax.saxutils import escape


def render(source, output):
    source,output=Path(source).resolve(),Path(output)
    if source.suffix.lower()!='.docx' or output.suffix.lower()!='.pdf' or output.exists():
        raise ValueError('请选择 DOCX 输入和未使用的 PDF 输出路径')
    binary=shutil.which('soffice') or '/Applications/LibreOffice.app/Contents/MacOS/soffice'
    with tempfile.TemporaryDirectory() as folder:
        root=Path(folder).resolve()
        env=os.environ.copy()
        paths=[Path(p).expanduser() for p in ('/System/Library/Fonts','/Library/Fonts','~/Library/Fonts')]
        if paths[0].is_dir():
            config=root/'fonts.conf'
            dirs=''.join('<dir>'+escape(str(p))+'</dir>' for p in paths if p.is_dir())
            config.write_text('<fontconfig>'+dirs+'<cachedir>'+escape(str(root/'cache'))+'</cachedir></fontconfig>')
            env['FONTCONFIG_FILE']=str(config)
        shutil.copyfile(source,root/'preview.docx')
        subprocess.run([binary,'-env:UserInstallation='+(root/'profile').as_uri(),'--headless','--convert-to','pdf','--outdir',str(root),str(root/'preview.docx')],env=env,timeout=120,check=True)
        pdf=(root/'preview.pdf').read_bytes()
        if not pdf.startswith(b'%PDF-'):
            raise ValueError('PDF 转换失败')
        with output.open('xb') as f:
            f.write(pdf)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source')
    parser.add_argument('output')
    render(**vars(parser.parse_args()))
