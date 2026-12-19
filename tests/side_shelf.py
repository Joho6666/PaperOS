from playwright.sync_api import sync_playwright
from pathlib import Path
import json
root=Path('paperos');state={}
def route(r):
 req=r.request;k=req.url.split('/')[-1]
 if k=='kv':
  if req.method=='PUT':state.update(req.post_data_json)
  r.fulfill(json=state)
 elif k=='wake':r.fulfill(json={})
 elif k=='secrets':r.fulfill(json=[{'key':'originality_api_key','saved':True}])
 else:r.fulfill(path=root/k)
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome');t=b.new_page(viewport={'width':380,'height':920});t.route('**/*',route);t.on('pageerror',lambda e: print(e));t.set_default_timeout(4000)
 t.add_init_script(script="""window.sent=[];window.cindy={onHostMessage(){},tasks:{capabilities:async()=>({operations:['send','create','getRun','open'],messageAttachments:{kinds:['file'],maxBytes:10000,maxItemBytes:10000,maxCount:2}}),create:async()=>({taskId:'demo',revision:1}),send:async a=>{sent.push(a);return {runId:'test',status:'running'}},getRun:async()=>({status:'completed'})}};"""+(root/'main.js').read_text(encoding='utf-8'));t.goto('https://localhost/index.html');t.wait_for_selector('#kind option',state='attached');t.click('#quick');print(t.locator('#count').inner_text());t.click('#shelfBox summary');t.wait_for_selector('#saveBooks:enabled',state='attached')
 f=lambda name,v:dict(name=name,mimeType='text/plain',buffer=v)
 t.set_input_files('#saveBooks',[f('a.txt',b'abc'),f('b.txt',b'abc'),f('a.txt',b'xyz')]);t.wait_for_function('document.querySelectorAll("#books input").length===2');t.reload();t.wait_for_selector('#kind option',state='attached');t.click('#quick');t.click('#shelfBox summary');t.wait_for_selector('#books input');assert t.locator('#books input').count()==2 and not t.locator('#books input:checked').count()
 t.fill('#findBook','none');assert not t.locator('#books input').count();t.fill('#findBook','');t.click('#sample');t.locator('#books input').first.check();t.locator('#books input').last.check();t.click('#start');t.wait_for_timeout(200);assert '同名' in t.inner_text('#notice') and t.evaluate('sent.length')==0
 t.locator('#books input').first.uncheck();t.click('#start');t.wait_for_selector('#runs button');assert t.evaluate('sent.length===1 && sent[0].attachments.length===1');assert not t.locator('#books input:checked').count();t.locator('#books button').first.click();t.locator('#books button').first.click();t.wait_for_function('document.querySelectorAll("#books input").length===1');print('PASS: dedup, reload, search, filename conflict, opt-in, reset and removal');b.close()
