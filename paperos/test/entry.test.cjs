// Smoke-test the actual built entry with disposable storage and no network.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const manifest=require('../ghost.json'), db=new Map(), sent=[];
let handle;
const sandbox=vm.createContext({console,URL,TextEncoder,TextDecoder,crypto,structuredClone,
  navigator:{locks:{request:(_,fn)=>fn()}},BroadcastChannel:class{postMessage(){}},setInterval(){},
  localStorage:{getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k)},
  fetch:async path=>{assert.equal(path,'/secrets');return {ok:true,json:async()=>[]}},
  cindy:{library:async()=>({ok:true,rows:[]}),onHostMessage:fn=>handle=fn,send:m=>sent.push(m),tasks:{capabilities:async()=>({operations:[]})}}
});
vm.runInContext(fs.readFileSync(__dirname+'/../main.js','utf8'),sandbox);
const project='合成测试项目',sha256='a'.repeat(64),file_name='样例.docx';
const report={project,report_type:'similarity',draft_sha256:sha256};
const args={
 project_history:{action:'list'},experience_memory:{action:'list',project},
 orchbee_review:{action:"preview",project},create_project:{title:project,discipline:'管理学'},delete_project:{title:project,confirm:true},
 set_detection_policy:{project,similarity:{platform:'PaperPass',limit:20}},
 plan_batch:{lines:project+' | 课程论文 | Word'},external_scan:{batch:'none',id:'01'},
 apply_research_template:{project,template:'管理学'},batch_create_projects:{projects:[{title:'样例二'}]},
 add_source:{project,title:'来源一'},create_outline:{project,items:[{title:'绪论'}]},
 add_data_dictionary:{project,variables:[{name:'X',definition:'示例'}]},
 register_manuscript:{project,file_name,sha256},
 import_detection_report:{...report,provider:'测试',report_url:'https://example.org/report',report_date:'2026-01-01'},
 integrity_check:{project,text:'样例'},import_sources:{project,sources:[{title:'样例来源'}]},
 register_detection_adapter:{name:'测试',report_type:'similarity',submit_url:'https://example.org/',auth_mode:'none',privacy_note:'合成测试'},
 queue_browser_detection:{...report,platform:'PaperPass',file_name},
 prepare_browser_detection:{project,task_id:'missing'},update_browser_detection:{...report,task_id:'missing',revision:1,action:'pause'},
 plan_literature_search:{jobs:[{project,queries:['库存']}]},resolve_research_skill:{discipline:'管理学'},search_research_majors:{query:'管理学'},
 production_board:{action:'preview',lines:project+' | 课程论文 | Word'},project_workspace:{action:'list'},project_knowledge:{project,action:'list'},
 exemplar_library:{action:'list'},zotero_sync:{action:'status'},refine_document:{text:'综上所述，见（张三[1]，2020）。'},create_articles:{titles:['示例']},manage_templates:{action:'list'}
};
assert.equal(sandbox.PaperOSCore.VERSION,manifest.version);
(async()=>{
 const names=manifest.tools.map(t=>t.name),order=['create_project','set_detection_policy','register_manuscript','queue_browser_detection','prepare_browser_detection','update_browser_detection'];
 const calls=[...order,...names.filter(n=>!order.includes(n)&&n!=='delete_project'),'delete_project'];
 for(const tool of calls){
   const schema=manifest.tools.find(t=>t.name===tool).parameters;
   await handle({type:'tool-call',tool,callId:tool,args:args[tool]||(schema.properties.project?{project}:{})});
   assert.equal(sent.length,1,tool);const m=sent.pop();assert.equal(m.callId,tool);
   assert.equal(m.ok,true,tool+': '+m.error);
   if(tool==='prepare_browser_detection')args.update_browser_detection.revision=m.result.task.revision;
   if(tool==='queue_browser_detection'){
     args.prepare_browser_detection.task_id=args.update_browser_detection.task_id=m.result.task.id;
     args.update_browser_detection.revision=m.result.task.revision||0;
     args.update_browser_detection.reason='login';
   }
   if(tool==='external_scan')assert.match(m.result.error,/无效批次/);
   else assert.ok(!m.result?.error,tool+': '+m.result?.error);
   if(tool==='orchbee_review'){
     assert.equal(m.result.enabled,false);
     for(const action of ['start','list','status','environment']){
       await handle({type:'tool-call',tool,callId:tool,args:{project,action,confirm:true,ai:true}});
       const blocked=sent.pop();assert.equal(blocked.ok,false);assert.match(blocked.message,/未开启/);
     }
   }
   if(tool==='production_board')assert.equal(m.result.jobs.length,1);
   if(tool==='delete_project')assert.equal(m.result.deleted,project);
   if(tool==='refine_document') assert.equal(m.result.revised,'因此，见（张三[1]，2020）。');
 }
 console.log(calls.length,'entry points checked');
})().catch(e=>{console.error(e);process.exitCode=1});
