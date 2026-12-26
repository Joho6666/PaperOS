from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome');t=b.new_page();t.route('**/*',lambda r:r.fulfill(body='<body></body>',content_type='text/html'));t.goto('https://localhost/')
 t.evaluate('''()=>{window.configured=false;window.fetch=async()=>({ok:true,json:async()=>[{key:'originality_api_key',saved:configured}]});window.out={};window.calls=[];window.files={};window.cindy={tasks:{capabilities:async()=>({operations:['create','send']}),create:async()=>({taskId:'a'}),send:async()=>({runId:'b'})},onHostMessage:f=>window.handler=f,send:m=>out[m.callId]=m.result,fs:async a=>{if(a.op==='write')files[a.path]=a.content;return {content:files[a.path]}},fetch:async a=>{calls.push(a);if(window.fail==='timeout')throw Error();return {ok:true,status:200,body:JSON.stringify({results:{ai:{model:'model-5.0',ai_assisted_percent:fail?null:4},plagiarism:{score:21}}})}}}}''')
 t.add_script_tag(content=Path('paperos/main.js').read_text(encoding='utf-8'));print(t.evaluate('''async()=>{
 function ok(v,msg){if(!v)throw Error(msg)}
 const scan=async(batch,id='01')=>{let callId=crypto.randomUUID();await handler({type:'tool-call',callId,tool:'external_scan',args:{batch,id}});return out[callId]};
 const start=async(max)=>{let batch=crypto.randomUUID(),items=[];await action({op:'start',id:batch,scanMax:max,lines:['a','b'].join(String.fromCharCode(10))});
 for(let id of ['01','02']){let content=id.repeat(100),path=id+'/交付.docx',sha256=await digest(id);files['paperos_scan/doc-'+id+'.bin']=btoa(id);items.push({id,title:id==='01'?'a':'b',status:'structure_ok',files:[{path,sha256}]});files['paperos_scan/text-'+id+'.json']=JSON.stringify({batch,id,path,sha256,content,text_sha256:await digest(content)})}
 files['paperos_scan/audit.json']=JSON.stringify({items});return batch};
 window.fail=false;ok((await scan(await start(0))).error.includes('未授权'),'offline');let batch=await start(1);ok((await scan(batch)).status==='not_configured','key');configured=true;
 files['paperos_scan/doc-01.bin']=btoa('edited');ok((await scan(batch)).error.includes('改变'),'edited');files['paperos_scan/doc-01.bin']=btoa('01');ok(!calls.length,'no early upload');
 await Promise.all([scan(batch),scan(batch)]);ok(calls.length===1&&(await scan(batch)).cached,'duplicate');ok((await scan(batch,'02')).status==='limit_reached','limit');ok(JSON.parse(files['paperos_scan/receipt-01.json']).plagiarism_score===21,'receipt');ok(JSON.parse(calls[0].body).storeScan===false,'storage');
 for(let problem of ['timeout','malformed']){window.fail=problem;batch=await start(2);ok((await scan(batch)).status==='unknown','missing');ok((await scan(batch,'02')).status==='paused','pause');ok((await scan(batch)).cached,'retry')}
 ok(calls.length===3,'unexpected charge');return 'PASS offline, key, edits, concurrent dedup, receipt, limit, timeout, malformed, pause; 3 mock POSTs, zero network'
 }'''));b.close()
