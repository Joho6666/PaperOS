const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const source=fs.readFileSync(__dirname+'/../joho-research/main.js','utf8')
let data,handler,last,ctx
function boot(){
 ctx={URL,crypto,localStorage:{getItem:()=>data??null,setItem:(_,v)=>data=v},cindy:{onHostMessage:h=>handler=h,send:m=>last=m}}
 vm.runInNewContext(source,ctx)
}
async function call(tool,args,ok=true){last=null;const old=data;await handler({type:'tool-call',tool,args});assert.equal(last.ok,ok,tool+' '+last.error);if(!ok)assert.equal(data,old);return last.result}
;(async()=>{
 boot()
 const project='A',sha256='e'.repeat(64),file_name='draft.docx',platform='PaperPass'
 await call('create_project',{title:project});await call('register_manuscript',{project,file_name,sha256})
 await call('set_detection_policy',{project,similarity:{platform,limit:20},aigc:{platform,limit:15}})
 const queue=(report_type)=>call('queue_browser_detection',{project,file_name,draft_sha256:sha256,platform,report_type})
 const q=await queue('similarity'),q2=await queue('aigc')
 const ref={project,task_id:q.task.id},read=async()=> (await call('browser_detection_progress',ref)).tasks[0]
 const change=(state,action,extra={},ok=true)=>call('update_browser_detection',{...ref,draft_sha256:sha256,revision:state.revision,action,...extra},ok)
 await call('prepare_browser_detection',{project},false)
 const start=(await call('prepare_browser_detection',ref)).task
 await change(start,'pause',{reason:'login'})
 boot();const paused=await read();assert.equal(paused.stage,'paused');assert.equal(paused.reason,'等待登录或验证码')
 await change(start,'resume',{},false)
 const resumed=await change(paused,'resume');assert.equal(resumed.plan.taskId,ref.task_id)
 await change(resumed.task,'begin',{file_name},false)
 await change(resumed.task,'begin',{file_name,confirmed:true},false)
 const auth={file_name,confirmed:true,origin:'https://www.paperpass.com',limit:20,fee_fen:0}
 await change(resumed.task,'begin',{...auth,fee_fen:100},false)
 await change(resumed.task,'begin',{...auth,origin:'https://example.org'},false)
 await change(resumed.task,'begin',auth)
 boot();const sending=await read();assert.equal(sending.stage,'sending');assert(!sending.actions.includes('begin'))
 await change(sending,'resume',{},false);await change(sending,'begin',{file_name,confirmed:true},false)
 await change(sending,'uncertain',{reason:'timeout'})
 const u=await read();await change(u,'reset_unsubmitted',{confirmed:true},false)
 await change(u,'accept',{platform_id:'https://example.org'},false)
 await change(u,'accept',{platform_id:'JOB-123'})
 boot();const a=await read();assert.equal(a.platform_id,'JOB-123');assert.equal(a.actions[0],'lookup')
 await change(a,'resume',{},false);await call('prepare_browser_detection',ref,false)
 assert.equal((await queue('similarity')).reused,true)
 const other={project,task_id:q2.task.id};await call('prepare_browser_detection',other)
 const legacy=JSON.parse(data);const pending=legacy.browserTasks.find(x=>x.id===other.task_id);delete pending.stage;delete pending.revision;delete pending.events;data=JSON.stringify(legacy)
 boot();const old=(await call('browser_detection_progress',other)).tasks[0];assert.equal(old.stage,'uncertain')
 await call('register_manuscript',{project,file_name,sha256:'f'.repeat(64)})
 assert.equal((await call('browser_detection_progress',{})).counts.stale,2)
 await change(a,'accept',{platform_id:'new'},false)
 console.log('PASS pause/resume, restart, timeout, replay prevention, legacy plan, version isolation')
})().catch(e=>{console.error(e);process.exitCode=1})
