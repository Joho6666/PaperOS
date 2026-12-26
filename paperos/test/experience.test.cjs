// Smoke-test the actual built entry with disposable storage and no network.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const manifest=require('../ghost.json'), db=new Map(), sent=[];
let handle;
const sandbox=vm.createContext({console,URL,TextEncoder,TextDecoder,crypto,structuredClone,
  navigator:{locks:{request:(_,fn)=>fn()}},BroadcastChannel:class{postMessage(){}},setInterval(){},
  localStorage:{getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k)},
  fetch:async path=>{assert.equal(path,'/secrets');return {ok:true,json:async()=>[]}},
  cindy:{onHostMessage:fn=>handle=fn,send:m=>sent.push(m),tasks:{capabilities:async()=>({operations:[]})}}
});
vm.runInContext(fs.readFileSync(__dirname+'/../main.js','utf8'),sandbox);
const A='合成项目甲',B='合成项目乙',C='合成报告';
async function call(tool,args){
 await handle({type:'tool-call',tool,callId:tool,args});const m=sent.pop();assert.ok(m.ok,JSON.stringify(m));assert.ok(!m.result?.error,m.result?.error);return m.result;
}
const mem=(action,opts={})=>call('experience_memory',{project:A,action,...opts});
(async()=>{
 for(const title of [A,B,C])await call('create_project',{title,category:title===C?'report':'thesis',discipline:'工业工程'});
 const log=text=>call('project_workspace',{action:'log_progress',project:A,text});
 // Routine status / PASS summary lines must not pollute experience memory.
 await log('已交付，尚未通过审核');
 await log('已完成18处Word原生上标修复，verify_proposal.py 全部 PASS');
 await log('freefall-desk 版面检查无孤立标题与空白页');
 assert.equal((await mem('list')).entries.length,0);
 // Updating delivery stage without recorded experience surfaces an opt-in reflection hint.
 const staged=await call('project_workspace',{action:'update_stage',project:A,stage_name:'答辩与归档',status:'doing',note:'已归档交付包'});
 assert.match(staged.experience_hint||'',/experience_memory/);
 // Single sentence hitting multiple topics stays one deduplicated entry with merged topics.
 const multi='导师要求表题与表格同页，正文引文改为原生上标，排版目录页码核对一致，甲方内部编号888';
 await log(multi);await log(multi);
 const entries=(await mem('list')).entries;
 assert.equal(entries.length,1);
 const [entry]=entries;
 assert.equal(entry.count,2);
 assert.equal(entry.kind,'导师意见');
 assert.ok(entry.topics.includes('表格')&&entry.topics.includes('引文')&&entry.topics.includes('排版'));
 assert.match((await call('plan_batch',{project:A})).text,/经验复核.*888/);
 const other=await mem('recall',{project:B});
 assert.ok(other.similar.length>=3);
 assert.doesNotMatch(JSON.stringify(other),/888/);
 assert.equal((await mem('recall',{project:C})).similar.length,0);
 await mem('disable',{id:entry.id});assert.equal((await mem('recall')).local.length,0);assert.equal((await mem('recall',{project:B})).similar.length,0);
 await mem('enable',{id:entry.id});assert.equal((await mem('recall')).local.length,1);await mem('delete',{id:entry.id});assert.equal((await mem('list')).entries.length,0);
 const {note}=await call('project_knowledge',{project:A,action:'add_note',title:'导师意见',content:'行距改为固定值'});
 await call('project_knowledge',{project:A,action:'update_note',note_id:note.id,content:'字号改为小四'});
 assert.equal((await mem('list')).entries.length,1);assert.match((await mem('list')).entries[0].text,/小四/);
 await call('project_knowledge',{project:A,action:'delete_note',note_id:note.id});assert.equal((await mem('list')).entries.length,0);
 await log('论文审核通过');assert.equal((await mem('list')).entries[0].kind,'审核通过');
 await mem('record',{text:'引用必须核对出处',kind:'advisor'});assert.match(JSON.stringify((await call('project_workspace',{project:A,action:'stage_handoff'})).experience),/核对出处/);
 // Once experience exists, delivery stage hint is suppressed.
 const staged2=await call('project_workspace',{action:'update_stage',project:A,stage_name:'答辩与归档',status:'done',note:'已归档终稿'});
 assert.equal(staged2.experience_hint,undefined);
 await call('exemplar_library',{action:'promote_from_project',project:A,review_status:'passed',strengths:'图表规范完整'});assert.match(JSON.stringify((await mem('recall')).local),/图表规范完整/);
 // Legacy per-topic split records coalesce cleanly under list() and delete together.
 const legacyProj={experience:[
  {id:'old-1',topic:'排版',kind:'导师意见',text:'目录与正文五章一致',key:'note/1',at:'2026-12-17T00:00:00Z'},
  {id:'old-2',topic:'引文',kind:'导师意见',text:'目录与正文五章一致',key:'note/1',at:'2026-12-17T00:00:00Z'}
 ]};
 const merged=sandbox.PaperExperience.list(legacyProj);
 assert.equal(merged.length,1);
 assert.equal(merged[0].count,1);
 assert.deepEqual(Array.from(merged[0].topics),['排版','引文']);
 sandbox.PaperExperience.change(legacyProj,'old-1','delete');
 assert.equal(legacyProj.experience.length,0);
 console.log('experience.test.cjs OK');
})().catch(e=>{console.error(e);process.exitCode=1});
