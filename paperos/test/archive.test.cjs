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
(async()=>{
 const call=m=>vm.runInContext('action('+JSON.stringify(m)+')',sandbox);
 const rows=[];
 sandbox.cindy.library=async({sql='',params})=>{
  if(sql.startsWith('INSERT'))rows.push({seq:rows.length+1,payload:params[2]});
  return {ok:true,rows:sql.startsWith('SELECT')?rows:[]};
 };
 assert.equal((await call({op:'archive',action:'list'})).rows.length,0);
 db.set('research',JSON.stringify({projects:[{title:'test'}],cases:[]}));
 await call({op:'archiveSave'});
 await call({op:'archive',action:'retry'});
 assert.equal(rows.length,1);
 assert.equal((await call({op:'archive',action:'detail',seq:1})).projects[0].title,'test');
 console.log('archive routes passed');
})().catch(e=>{console.error(e);process.exitCode=1});
