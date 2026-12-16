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
const files=new Map(),store=new Map();Object.assign(sandbox,{atob,btoa});
sandbox.cindy.fs=async({op,path,content})=>{if(op==='write')files.set(path,content);return {ok:files.has(path),content:files.get(path)}};
sandbox.cindy.library=async({op,path,content})=>{if(op==='write')store.set(path,content);return {ok:true,rows:[],content:store.get(path)}};
async function call(tool,args){await handle({type:'tool-call',tool,args,callId:tool});const r=sent.pop();assert.ok(r.ok,r.message);return r.result}
(async()=>{
 const project='毕业课题',kb=(action,args={})=>call('project_knowledge',{action,project,...args});
 await call('create_project',{title:project,category:'thesis'});
 const path='v1.docx',name='任务书.docx',save=async(data={})=>(await kb('register_file',{name,path,...data})).saved[0];
 const missing=await save();assert.equal(missing.archived,false);
 files.set(path,btoa('first'));const a=await save({file_id:missing.id});assert.equal(a.archived,true);assert.equal(a.id,missing.id);assert.equal(a.category,'任务书');assert.equal((await save()).id,a.id);
 files.set(path,btoa('second'));assert.notEqual((await save()).id,a.id);assert.equal((await kb('list')).files.length,2);
 const old=await kb('restore_file',{file_id:a.id});assert.equal(files.get(old.path),btoa('first'));
 await assert.rejects(kb('restore_file',{project:'无关项目',file_id:a.id}));
 files.set('talk.pptx',btoa('slides'));const stage=await call('project_workspace',{action:'update_stage',project,stage_id:'defense',deliverables:'talk.pptx'});assert.equal(stage.archivedFiles[0].category,'答辩 / 汇报材料');assert.ok(stage.archivedFiles[0].archived);
 const plan=await call('plan_batch',{project});assert.ok(plan.text.includes('restore_file'));
 console.log('project file lifecycle passed');
})().catch(e=>{console.error(e);process.exitCode=1});
