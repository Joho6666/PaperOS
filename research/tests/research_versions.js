const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
let data,handler,last
const sandbox={URL,crypto,localStorage:{getItem:()=>data??null,setItem:(_,v)=>data=v},cindy:{onHostMessage:h=>handler=h,send:m=>last=m}}
vm.runInNewContext(fs.readFileSync(__dirname+'/../joho-research/main.js','utf8'),sandbox)
async function call(tool,args,ok=true){last=null;await handler({type:'tool-call',tool,args});assert.equal(last.ok,ok,tool+' '+last.error);return last.result}
;(async()=>{
 const project='fixture',file_name='a.docx',sha256='a'.repeat(64),platform='fixture',report_type='aigc'
 await call('create_project',{title:project})
 const task={project,file_name,platform,report_type,draft_sha256:sha256}
 await call('queue_browser_detection',task,false)
 await call('register_manuscript',{project,file_name,sha256})
 const q=await call('queue_browser_detection',task)
 assert.equal((await call('queue_browser_detection',task)).task.id,q.task.id)
 const ref={project,task_id:q.task.id}
 await call('prepare_browser_detection',ref)
 await call('prepare_browser_detection',ref,false)
 const report={...ref,provider:platform,report_type,draft_sha256:sha256,report_url:'local-test-only',report_date:'2026-01-01'}
 await call('import_detection_report',{...report,report_type:'similarity'},false)
 await call('import_detection_report',{...report,report_date:'2026-02-30'},false)
 await call('import_detection_report',report)
 assert.equal((await call('import_detection_report',report)).reused,true)
 await call('register_manuscript',{project,file_name,sha256:'b'.repeat(64)})
 await call('import_detection_report',report,false)
 await call('import_detection_report',{...report,draft_sha256:'b'.repeat(64),task_id:undefined},false)
 const {packet}=await call('export_research_packet',{project})
 assert.equal(packet.reports.length,1);assert.equal(packet.browserTasks.length,1)
 assert.equal(packet.reports[0].id,packet.browserTasks[0].reportId)
 assert.equal(packet.project.history[0].sha256,sha256)
 console.log('PASS version binding, stale hash, task replay, report mismatch, date, deduplication')
})().catch(e=>{console.error(e);process.exitCode=1})
