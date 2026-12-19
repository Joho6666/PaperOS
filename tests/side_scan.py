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
 t.add_init_script(script="""window.sent=[];window.cindy={onHostMessage(){},tasks:{capabilities:async()=>({operations:['send','create','getRun','open'],messageAttachments:{kinds:['file'],maxBytes:10000,maxItemBytes:10000,maxCount:2}}),create:async()=>({taskId:'demo',revision:1}),send:async a=>{sent.push(a);return {runId:'test',status:'running'}},getRun:async()=>({status:'completed'})}};"""+(root/'main.js').read_text(encoding='utf-8'));t.goto('https://localhost/index.html');t.wait_for_selector('#kind option',state='attached');t.click('#quick');print(t.locator('#count').inner_text());t.click('#sample');t.set_input_files('#files',{'name':'test.txt','mimeType':'text/plain','buffer':b'test'});t.wait_for_selector('#start:enabled');assert t.evaluate('sent.length')==0;t.check('#external');assert t.is_disabled('#start');t.check('#authorize');assert t.is_enabled('#start');t.fill('#maximum','41');assert not t.is_checked('#authorize');t.check('#authorize');assert t.is_disabled('#start');t.fill('#maximum','2');t.check('#authorize');t.fill('#req','演示');assert not t.is_checked('#authorize');t.wait_for_timeout(200);t.check('#authorize');t.wait_for_selector('#start:enabled');t.click('#start');t.wait_for_selector('#runs button');assert t.evaluate('sent.length===1 && sent[0].text.includes("最多请求 2 次") && sent[0].attachments[0].base64==="dGVzdA==" && sent[0].text.includes("paperos-slides")');t.click('#refresh');t.wait_for_timeout(150);print(t.locator('#runs').inner_text());t.emulate_media(color_scheme='dark');t.set_viewport_size({'width':320,'height':780});t.fill('#lines','题目 | 实习报告 | 错误');t.wait_for_timeout(200);print(t.locator('#notice').inner_text());assert t.is_disabled('#start');print(t.evaluate('document.body.scrollWidth'));b.close()
