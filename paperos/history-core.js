const archive=(()=>{
 const dbPath='records.sqlite', key='research';let ready,tail=Promise.resolve(),last='',error='',mode='SQLite';
 async function lib(op,args={}){
  const req={op,...args};const r=await (cindy.library?cindy.library(req):cindy.send({type:'library-request',...req}));
  if(!r?.ok||r.state==='unavailable')throw Error(op+' '+(r?.errorCode||'')+' '+(r?.message||r?.reason||'作品库不可用'));return r
 }
 const sql=async(sql,params=[])=>{const r=await lib('db.exec',{dbPath,sql,params});if(/^SELECT/.test(sql)&&!Array.isArray(r.rows))throw Error('数据库未返回行 '+Object.keys(r));return r.rows};
 async function latest(){return (await sql('SELECT * FROM revisions ORDER BY seq DESC LIMIT 1'))[0]}
 async function persist(payload,label){
  if(payload===last){error='';return}
  const d=JSON.parse(payload);if(!Array.isArray(d.projects)||!Array.isArray(d.cases))throw Error('项目数据格式异常');
  await sql('INSERT INTO revisions(stamp,label,payload) VALUES(?,?,?)',[new Date().toISOString(),label,payload]);last=payload;error='';
 }
 function publish(payload){localStorage.setItem(key,payload);channel.postMessage({op:'research-change'})}
 async function init(){
  await lib('open');await lib('db.open',{dbPath});
  await sql('CREATE TABLE IF NOT EXISTS revisions(seq INTEGER PRIMARY KEY,stamp TEXT NOT NULL,label TEXT NOT NULL,payload TEXT NOT NULL)');
  const row=await latest();if(row){const d=JSON.parse(row.payload);if(!Array.isArray(d.projects)||!Array.isArray(d.cases))throw Error('历史库格式不符');publish(row.payload);last=row.payload}
  else if(localStorage.getItem(key)){const d=read();await persist(JSON.stringify(d),'迁移现有数据')}
 }
 function start(){if(!globalThis.cindy?.library&&!globalThis.cindy?.fs)return Promise.resolve();return ready??=init().catch(e=>{ready=null;throw e})}
 function save(label,payload=localStorage.getItem(key)){
  if(!payload||(!globalThis.cindy?.library&&!globalThis.cindy?.fs))return;
  tail=tail.catch(()=>{}).then(async()=>{await start();await persist(payload,label)});tail.catch(e=>{error=e.message;channel.postMessage({op:'archive-failed',error})});return tail
 }
 async function flush(){await start();await tail;if(error)throw Error(error)}
 async function history(a,msg){
  await start();if(a.action==='retry')await save('重新保存');await flush();
  if(a.action==='detail'){const r=(await sql('SELECT * FROM revisions WHERE seq=?',[Number(a.seq)]))[0];if(!r)throw Error('未找到版本');return JSON.parse(r.payload)}
  if(a.action==='check'){const r=await lib('db.check',{dbPath});const row=await latest(),d=JSON.parse(row?.payload||'{}');return {healthy:r.healthy,version:row?.seq,projects:d.projects?.length,cases:d.cases?.length,files:d.kbFiles?.length,copies:d.kbFiles?.filter(f=>f.archived).length,cacheMatches:row?.payload===localStorage.getItem(key)}}
  return {mode,rows:await sql('SELECT seq,stamp,label FROM revisions WHERE seq < ? ORDER BY seq DESC LIMIT 30',[Number(a.before)||Number.MAX_SAFE_INTEGER])}
 }
 function path(id){if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('文件编号无效');return 'attachments/'+id+'.bin'}
 async function put(id,content){await lib('write',{path:path(id),encoding:'base64',content})}
 async function action(m){await start();if(m.op==='archiveSave'){const v=localStorage.getItem(key);if(v)await save(m.label||'工作台编辑',v);return true}if(m.op==='archivePut')return put(m.fileId,m.content);if(m.op==='archiveGet')return (await lib('read',{path:path(m.fileId),encoding:'base64'})).content;if(['files','import'].includes(m.action))throw Error('需要当前任务');return history(m)}
 function planJobs(jobs){if(!jobs?.length||(!globalThis.cindy?.library&&!globalThis.cindy?.fs))return;const d=read();for(const j of jobs){if(!j.title)continue;let p=d.projects.find(x=>x.title===j.title);if(!p){p=ensureProject({id:crypto.randomUUID(),title:j.title,category:inferCategory('',j.type,j.title),degree:j.type,created:new Date().toISOString(),status:'已规划'});d.projects.unshift(p)}p.logs.unshift({id:crypto.randomUUID(),at:new Date().toISOString(),stageName:'写作计划',text:[j.type,j.format,j.requirement].filter(Boolean).join(' · ')||j.title})}write(d)}
 async function restoreFile(f,callId){
  if(!f?.archived)throw Error('该项目没有可取回的副本');
  const content=await action({op:'archiveGet',fileId:f.id});
  if(await digest(Uint8Array.from(atob(content),c=>c.charCodeAt(0)))!==f.sha256)throw Error('副本校验失败');
  const path='paper_'+crypto.randomUUID().replaceAll('-','')+(f.name.match(/\.[a-z0-9]{1,10}$/i)?.[0]||'.bin');
  const r=await cindy.fs({op:'write',root:'workdir',path,callId,encoding:'base64',content});
  if(!r.ok)throw Error(r.message||'取回失败');return {name:f.name,path,sha256:f.sha256}
 }
 async function capture(d,p,item,callId){
  const pending=item.file_id?d.kbFiles.find(x=>x.project===p.title&&x.id===item.file_id&&!x.hasBlob):null;
  if(item.file_id&&!pending)throw Error('只能补存本项目缺少副本的记录');
  const info={...item,name:pending?.name||item.name,category:item.category||pending?.category};
  let content,problem;
  try{
   if(!info.path)throw Error('未提供工作目录相对路径');
   const r=await cindy.fs({op:'read',root:'workdir',path:info.path,callId,encoding:'base64'});
   if(!r.ok||!r.content)throw Error(r.message||'文件为空或读取失败');
   const b=Uint8Array.from(atob(r.content),c=>c.charCodeAt(0)),hash=await digest(b);
   if((item.sha256&&hash!==item.sha256)||(pending?.sha256&&pending.sha256!==hash))throw Error('文件指纹不符');
   info.sha256=hash;info.size=b.length;content=r.content;
  }catch(e){problem=e.message;delete info.sha256}
  const same=content&&d.kbFiles.find(x=>x.project===p.title&&x.archived&&x.sha256===info.sha256);
  if(same){if(pending)d.kbFiles=d.kbFiles.filter(x=>x!==pending);return {file:same,created:false}}
  if(pending)pending.localPath=info.path;
  const res=registerDeliverableFile(d,p,info);if(!res)return null;
  const f=res.file;
  if(content)try{
   await put(f.id,content);Object.assign(f,{archived:true,hasBlob:true,archiveError:''});
  }catch(e){problem=e.message}
  if(problem)f.archiveError=problem;
  return res
 }
 return {save,start,flush,history,action,planJobs,capture,restoreFile}
})();