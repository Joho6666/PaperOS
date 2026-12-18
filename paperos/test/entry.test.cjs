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
  route_paper_task:{task:'只改语言，把这一段改得更自然',title:'测试题目',type:'毕业论文',format:'Word'},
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
   if(tool==='production_board'){
     assert.equal(m.result.jobs.length,1);
     assert.equal(m.result.route.mode,'section_draft');
   }
   if(tool==='route_paper_task'){
     assert.equal(m.result.mode,'fast_edit');
     assert.equal(m.result.research,'local');
     assert.equal(Array.from(m.result.graph.nodes,n=>n.kind).join(','),'humanizer');
     assert.equal(m.result.graph.needsDraft,true);
   }
   if(tool==='delete_project')assert.equal(m.result.deleted,project);
   if(tool==='refine_document') assert.equal(m.result.revised,'因此，见（张三[1]，2020）。');
 }
 const routeCases=[
   {task:'查近五年中文文献，补研究现状并增加引用',title:'研究现状',type:'毕业论文',format:'Word',expect:'research_draft'},
   {task:'按学校模板完整流程生成最终 Word 并验收',title:'最终稿',type:'毕业论文',format:'Word',expect:'final_delivery'},
   {task:'把这一节补写 800 字',title:'局部章节',type:'毕业论文',format:'Word',expect:'section_draft'},
   {task:'论文修改',title:'附件修改',type:'毕业论文',format:'Word',override:'只用附件',expect:'section_draft'}
 ];
 for(const item of routeCases){
   await handle({type:'tool-call',tool:'route_paper_task',callId:'route-'+item.expect,args:item});
   const routed=sent.pop();assert.equal(routed.ok,true,item.expect);assert.equal(routed.result.mode,item.expect);
   if(item.override==='只用附件')assert.equal(routed.result.research,'local');
   assert.ok(routed.result.graph.nodes.length>=1,item.expect+' should have nodes');
 }
 const boardCases=[
   {lines:'只改语言 | 毕业论文 | Word | 只改语言',expect:'fast_edit',nodes:['humanizer']},
   {lines:'补写 2.1 小节 | 毕业论文 | Word | 按已有资料补写一节',expect:'section_draft',nodes:['outline','chapter_writing','humanizer']},
   {lines:'研究现状 | 毕业论文 | Word | 查近五年文献并增加引用',expect:'research_draft',nodes:['benchmark','source_research','evidence','outline','chapter_writing','humanizer']},
   {lines:'最终稿 | 毕业论文 | Word | 按学校模板完整流程生成最终 Word 并验收',expect:'final_delivery',nodes:['benchmark','source_research','evidence','outline','chapter_writing','humanizer','review','render','audit','local_scan','delivery']},
   {lines:'开题答辩 | 开题答辩PPT | PPT | 完整流程制作并验收',expect:'final_delivery',nodes:['source_research','evidence','outline','slides','humanizer','review','render','audit','delivery']}
 ];
 for(const item of boardCases){
   await handle({type:'tool-call',tool:'production_board',callId:'board-'+item.expect,args:{action:'preview',...item}});
   const board=sent.pop();assert.equal(board.ok,true,item.expect);assert.equal(board.result.route.mode,item.expect);
   assert.deepEqual(Array.from(board.result.steps.filter(s=>s.items.length),s=>s.id),item.nodes,item.expect+' route');
 }
 console.log(calls.length,'entry points checked');
})().catch(e=>{console.error(e);process.exitCode=1});
