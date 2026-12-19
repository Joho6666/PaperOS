from playwright.sync_api import sync_playwright
from pathlib import Path
root=Path('paperos');state={}
def route(r):
 k=r.request.url.split('/')[-1]
 if k=='kv':
  if r.request.method=='PUT':state.update(r.request.post_data_json)
  r.fulfill(json=state)
 elif k=='wake':r.fulfill(json={})
 elif k=='secrets':r.fulfill(json=[{'key':'originality_api_key','saved':True}])
 else:r.fulfill(path=root/k)
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome');t=b.new_page(viewport={'width':940,'height':1100});t.route('**/*',route);t.set_default_timeout(7000);t.on('pageerror',lambda e:print('ERROR',e));t.on('console',lambda m:print(m.text) if m.type=='error' else None)
 t.add_init_script(script="""window.sent=[];window.st={};window.cindy={onHostMessage(){},tasks:{capabilities:async()=>({operations:['send','create','getRun','readMessages','open']}),create:async a=>({taskId:a.requestKey,workingDir:'/tmp/'+a.requestKey,revision:1}),send:async a=>{sent.push(a);return {runId:a.taskId,status:'running'}},getRun:async a=>({status:st[a.runId]||'running',outputMessageId:'answer',preview:{text:'正在处理'}}),readMessages:async()=>({items:[{id:'answer',content:'PAPEROS_OK file.txt'}]})}};"""+(root/'main.js').read_text(encoding='utf-8'));t.goto('https://localhost/index.html');t.wait_for_selector('#kind option',state='attached');t.click('#free');t.click('#editFlow');t.click('#thesisGraph');t.fill('#lines','门店存货控制');t.wait_for_selector('#start:enabled');assert '联网查学位论文全文' in t.inner_text('#preview');t.select_option('#research','local');t.wait_for_function("document.querySelector('#preview').innerText.includes('附件对标')");t.uncheck('#benchmark');t.wait_for_selector('#start:enabled');assert '学位论文对标' not in t.inner_text('#preview');t.check('#benchmark');t.select_option('#research','standard');t.click('#exampleGraph');t.wait_for_timeout(180);t.screenshot(path='PaperOS-自由画布.png');t.click('#newGraph')
 for kind in ['outline','custom','delivery']:
  t.select_option('#gType',kind);t.click('#gAdd')
 t.click('#fit');cards=t.locator('.gCard');assert cards.count()==3
 for i in [0,1]:
  cards.nth(i).locator('.out').click();cards.nth(2).locator('.in').click()
 assert t.locator('.wire').count()==2
 cards.nth(2).locator('.out').click();cards.first.locator('.in').click();assert '循环' in t.inner_text('#gHint')
 t.fill('#gName','并行验证');t.click('#gSave');t.click('#newGraph');t.select_option('#gPick','并行验证');assert t.locator('.wire').count()==2
 rect=cards.first.bounding_box();x=rect['x']+50;y=rect['y']+20;t.mouse.move(x,y);t.mouse.down();t.mouse.move(x-100,y+30,steps=6);t.mouse.up();assert cards.first.bounding_box()['x']<rect['x']-85
 t.fill('#lines','库存管理 | 课程论文 | Word');t.wait_for_selector('#start:enabled');t.click('#start');t.wait_for_function('sent.length===2');assert len(t.evaluate('sent'))==2
 t.wait_for_selector('.nodeLine');t.click('button:text("暂停调度")');t.wait_for_selector('button:text("继续调度")');t.evaluate('window.scrollTo(0,0)');t.screenshot(path='PaperOS-并行调试.png')
 t.evaluate("st[sent[0].taskId]='completed';st[sent[1].taskId]='failed'");t.wait_for_selector('.nodeLine button:text("单独重试")');assert t.evaluate('sent.length')==2
 t.click('button:text("继续调度")');t.wait_for_selector('button:text("暂停调度")');t.click('.nodeLine button:text("单独重试")');t.wait_for_function('sent.length===3');assert t.evaluate('sent[2].taskId!==sent[1].taskId');t.evaluate("st[sent[2].taskId]='completed'");t.wait_for_function('sent.length===4');assert t.evaluate('sent[3].text.includes(sent[0].taskId)&&sent[3].text.includes(sent[2].taskId)&&!sent[3].text.includes(sent[1].taskId)');t.evaluate("st[sent[3].taskId]='completed'");t.wait_for_function("document.querySelector('progress').value===3");t.set_viewport_size({'width':320,'height':820});assert t.evaluate('document.body.scrollWidth')<=320
 print('PASS canvas drag, cycle, graph reload, parallel fan-out 2, join blocked, retry 1, routed upstream folders, complete, 320px');b.close()
