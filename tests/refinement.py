"""Exercise the built entry and real workbench with disposable browser storage."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from playwright.sync_api import sync_playwright

root = Path('paperos')

def route(r):
    key = r.request.url.split('/')[-1]
    if key in ('kv', 'wake', 'secrets'):
        r.fulfill(json=[] if key == 'secrets' else {})
    else:
        r.fulfill(path=root / key)

with sync_playwright() as p, TemporaryDirectory() as d:
    browser = p.chromium.launch(channel='chrome')
    t = browser.new_page()
    t.set_default_timeout(5000)
    errors = []
    t.on('pageerror', lambda e: errors.append(str(e)))
    t.route('**/*', route)
    t.add_init_script(script="""window.cindy={onHostMessage(){},tasks:{capabilities:async()=>({operations:[]})}};""" + (root/'main.js').read_text())
    t.goto('https://localhost/index.html')
    for theme, width in [('light', 1024), ('dark', 320)]:
        t.emulate_media(color_scheme=theme)
        t.set_viewport_size({'width':width, 'height':850})
        for tab in ['study','cases','creator','settings','write','refine']:
            t.click('#'+tab+'Tab')
            if tab=='creator':
                assert t.locator('.p3-tool-panel:visible').count()==1
            assert t.is_visible('#'+tab+'Pane'),tab
            assert t.evaluate('document.body.scrollWidth') <= width, (tab,width,t.evaluate('document.body.scrollWidth'))
    source = '综上所述，见（张三[1]，2020）。以下均为精修测试材料，正文中的数字、公式与引文不得被改写。\n$$a  b\n非常重要  c$$\n占比35%。'
    t.fill('#refineInput',source)
    t.click('#refineLocal')
    assert t.input_value('#refineResult') == source
    with t.expect_download() as export:
        t.click('#refineExportDocx')
    path=Path(d)/'review.docx'
    export.value.save_as(path)
    with ZipFile(path) as doc:
        assert '待审阅' in doc.read('word/document.xml').decode()
    t.click('#refineAcceptAll')
    assert t.input_value('#refineResult') == source.replace('综上所述','因此')
    t.click('#refineRejectAll')
    assert t.input_value('#refineResult') == source
    t.fill('#refineInput','新稿')
    assert t.is_hidden('#refineCompareWrap')
    assert not errors, errors
    browser.close()
    print('PASS navigation, review, Word export and reset')
