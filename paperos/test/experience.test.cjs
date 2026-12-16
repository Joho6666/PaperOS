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
 await log('已交付，尚未通过审核');assert.equal((await mem('list')).entries.length,0);
 const feedback='导师要求表题与表格同页，甲方内部编号888';await log(feedback);await log(feedback);
 const [entry]=(await mem('list')).entries;assert.equal(entry.count,2);assert.equal(entry.kind,'导师意见');
 assert.match((await call('plan_batch',{project:A})).text,/经验复核.*888/);
 const other=await mem('recall',{project:B});assert.ok(other.similar.length);assert.doesNotMatch(JSON.stringify(other),/888/);assert.equal((await mem('recall',{project:C})).similar.length,0);
 await mem('disable',{id:entry.id});assert.equal((await mem('recall')).local.length,0);assert.equal((await mem('recall',{project:B})).similar.length,0);
 await mem('enable',{id:entry.id});assert.equal((await mem('recall')).local.length,1);await mem('delete',{id:entry.id});assert.equal((await mem('list')).entries.length,0);
 const {note}=await call('project_knowledge',{project:A,action:'add_note',title:'导师意见',content:'行距改为固定值'});
 await call('project_knowledge',{project:A,action:'update_note',note_id:note.id,content:'字号改为小四'});
 assert.equal((await mem('list')).entries.length,1);assert.match((await mem('list')).entries[0].text,/小四/);
 await call('project_knowledge',{project:A,action:'delete_note',note_id:note.id});assert.equal((await mem('list')).entries.length,0);
 await log('论文审核通过');assert.equal((await mem('list')).entries[0].kind,'审核通过');
 await mem('record',{text:'引用必须核对出处',kind:'advisor'});assert.match(JSON.stringify((await call('project_workspace',{project:A,action:'stage_handoff'})).experience),/核对出处/);
 await call('exemplar_library',{action:'promote_from_project',project:A,review_status:'passed',strengths:'图表规范完整'});assert.match(JSON.stringify((await mem('recall')).local),/图表规范完整/);
})().catch(e=>{console.error(e);process.exitCode=1});
