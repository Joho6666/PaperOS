const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),{test}=require('node:test'),{EventEmitter}=require('node:events'),{PassThrough}=require('node:stream');
for(const fail of [false,true])test('parallel review '+(fail?'failure':'success'),async()=>{
 const files={'input.json':JSON.stringify({ai:true,run:'demo',sources:[],variables:[],categories:[],text:'模拟稿'})};let active=0,max=0,total=0;
 const mockFs={constants:fs.constants,accessSync:()=>{},statSync:()=>({isFile:()=>true}),readFileSync:k=>files[k],writeFileSync:(k,v)=>files[k]=v,renameSync:(a,b)=>files[b]=files[a]};
 function spawn(bin,args){const id=++total;assert(args.includes('read-only'));assert.equal(args.at(-1),'-');if(id===3)assert.equal(active,0);max=Math.max(max,++active);const cp=new EventEmitter();cp.stdin=new PassThrough();cp.stdout=new PassThrough();setImmediate(()=>{active--;cp.stdout.write('mock'+id);cp.emit('close',fail&&id===2?1:0)});return cp}
 const env={require:k=>k==='node:fs'?mockFs:k==='node:child_process'?{...require(k),spawn}:require(k),process:{argv:[],env:{}},console:{log(){}}};
 await vm.runInNewContext(fs.readFileSync(__dirname+'/../node/review.cjs','utf8').split('if(process.argv[2]')[0]+'execute()',env);
 assert.equal(max,2);assert.equal(total,fail?2:3);assert.equal(JSON.parse(files['status.json']).state,fail?'partial':'review');assert.equal(JSON.parse(files['report.json']).reviews['文献与论证核查'],'mock1');
});
