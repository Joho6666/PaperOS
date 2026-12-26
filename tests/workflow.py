from playwright.sync_api import sync_playwright
from pathlib import Path
root=Path('paperos');state={'runs':[]}
def route(r):
 k=r.request.url.split('/')[-1]
 if k=='kv':
  if r.request.method=='PUT': state.update(r.request.post_data_json)
  r.fulfill(json=state)
 elif k=='wake':r.fulfill(json={})
 elif k=='secrets':r.fulfill(json=[{'key':'originality_api_key','saved':True}])
 else:r.fulfill(path=root/k)
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome');t=b.new_page(viewport={'width':390,'height':900});t.route('**/*',route);t.set_default_timeout(3500)
 t.add_init_script(script="""window.sent=[];window.cindy={onHostMessage(){},tasks:{capabilities:async()=>({operations:['send','create','getRun','open'],messageAttachments:{kinds:['file'],maxBytes:10000,maxItemBytes:10000,maxCount:2}}),create:async()=>({taskId:'demo',revision:1}),send:async a=>{sent.push(a);return {runId:'test',status:'running'}},getRun:async()=>({status:'completed'})}};"""+(root/'main.js').read_text(encoding='utf-8'))
 import json
 errors=[];t.on('pageerror',lambda e:errors.append(str(e)))
 t.goto('https://localhost/index.html');t.wait_for_selector('#kind option',state='attached');t.click('#quick');t.click('.wf summary')
 t.select_option('#wfPick','比赛与答辩 PPT');assert t.input_value('#format')=='PPT';t.click('#workflowReset');assert t.input_value('#format')=='Word'
 ns=t.locator('.workflow-node');assert ns.count()==9
 ns.nth(2).drag_to(ns.first);assert ns.first.get_attribute('data-key')=='outline',ns.all_inner_texts()
 t.click('[aria-label="下移提纲与研究问题"]');assert ns.nth(1).get_attribute('data-key')=='outline'
 t.click('[aria-label="移除去 AI 味 · 润色"]');assert ns.count()==8
 t.select_option('#workflowAdd','humanizer');t.click('#workflowAddBtn');t.fill('#wfNote','保留所有单位')
 t.select_option('#workflowAdd','external_scan');t.click('#workflowAddBtn');assert ns.count()==10
 t.check('#external');t.check('#authorize');t.fill('#wfName','混合流程');t.click('#workflowSave');t.wait_for_function("document.querySelector('#workflowState').innerText.includes('已保存')")
 assert state['workflows']['混合流程']['notes']['humanizer']=='保留所有单位'
 t.reload();t.wait_for_selector('#kind option',state='attached');t.click('#quick');t.click('.wf summary');assert ns.nth(1).get_attribute('data-key')=='outline' and not t.is_checked('#external') and not t.is_checked('#authorize')
 t.fill('#lines','库存 | 毕业论文 | Word\n比赛 | 挑战杯答辩PPT | PPT\n汇报 | 课程论文 | Word+PPT');t.wait_for_selector('#start:enabled')
 t.click('[aria-label="移除PPT 与讲稿"]');t.wait_for_function("document.querySelector('#notice').innerText.includes('请添加')");assert t.is_disabled('#start')
 t.select_option('#workflowAdd','slides');t.click('#workflowAddBtn');t.wait_for_selector('#start:enabled');t.click('#start');t.wait_for_selector('#runs button');assert t.evaluate('sent.length')==1
 txt=t.evaluate('sent[0].text');assert '保留所有单位' in txt and '仅离线检测' in txt
 jobs=json.loads(txt.split('\n清单：')[-1]);a,both,c=[x['route'] for x in jobs];assert a[0]=='benchmark' and 'benchmark' not in both+c;assert 'slides' not in a and 'chapter_writing' not in both and {'slides','chapter_writing'}<=set(c) and 'external_scan' not in c
 t.emulate_media(color_scheme='dark');t.set_viewport_size({'width':320,'height':780});assert t.evaluate('document.body.scrollWidth')<=320;assert not errors,errors
 t.evaluate('window.scrollTo(0,0)');t.screenshot(path='PaperOS-工作流.png');print('PASS exact drag order, arrows, notes, save/reload, no consent reuse, missing branch, mixed dispatch, 320px');b.close()
