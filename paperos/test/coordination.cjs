const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert/strict'),{execFileSync}=require('child_process');
const root=path.resolve(__dirname,'..'),db=new Map(),sent=[];let handler;
const sandbox=vm.createContext({console,URL,TextEncoder,TextDecoder,crypto,structuredClone,navigator:{locks:{request:(_,fn)=>fn()}},BroadcastChannel:class{postMessage(){}},setInterval(){},localStorage:{getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)},cindy:{onHostMessage:f=>handler=f,send:m=>sent.push(m),node:{request:q=>{const r=JSON.parse(execFileSync(process.execPath,[root+'/node/review.cjs'],{input:JSON.stringify({...q,id:1})+'\n'}));return {ok:!r.error,result:r.result,message:r.error?.message}}}}});
const env=JSON.parse(execFileSync(process.execPath,[root+'/node/review.cjs'],{input:JSON.stringify({method:'environment',id:1})+'\n'})).result;
if(!env.ready){console.log('SKIP coordination:',env.message);process.exit(0)}
vm.runInContext(fs.readFileSync(root+'/main.js','utf8'),sandbox);
async function call(tool,args,ok=true){await handler({type:'tool-call',tool,callId:'demo',args});const r=sent.pop();assert.equal(r.ok,ok,r.message);return r.result}
(async()=>{
 const project='模拟订单 A',other='模拟订单 B';for(const title of [project,other])await call('create_project',{title});
 const req=(action,extra={},ok=true)=>call('orchbee_review',{project,action,...extra},ok);
 await req('list',{},false);assert.equal((await req('preview')).enabled,false);
 db.set('paperos.orchbee.enabled','1');
 const text='测试[3]\n参考文献\n[1] 占位';await req('start',{text,ai:true},false);
 const {run,workspace}=await req('start',{text});assert(workspace);console.log('workspace',workspace);
 assert.equal((await req('start',{text})).run,run);assert.equal((await req('list')).length,1);assert.equal((await req('list',{project:other})).length,0);await req('status',{run,project:other},false);
 const r=await req('status',{run});assert.equal(r.state,'review');assert(r.report.issues.some(x=>x.text.includes('[3]')));await req('status',{run});
 const d=JSON.parse(db.get('research'));assert.equal(d.kbFiles.length,1);assert.equal(d.kbFiles[0].project,project);assert.equal(d.kbFiles[0].sha256,r.sha256);assert.equal(d.projects.find(p=>p.title===project).logs.filter(l=>l.text.includes(run)).length,2);
 console.log('OK',run,r.count,r.path);
})().catch(e=>{console.error(e);process.exitCode=1});
