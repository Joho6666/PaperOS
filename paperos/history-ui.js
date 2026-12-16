(()=>{
 const tab=$('historyTab'),box=document.createElement('dialog');document.body.append(box);
 box.style.cssText='box-sizing:border-box;width:min(780px,95vw);max-height:86vh;overflow:auto;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:16px;padding:22px;overflow-wrap:anywhere';
 const add=(p,t,v)=>{const e=document.createElement(t);e.textContent=v;p.append(e);return e};
 const btn=(p,t,fn)=>{const b=add(p,'button',t);b.type='button';b.className='ghost';b.style.margin='3px';b.onclick=()=>Promise.resolve().then(fn).catch(fail);return b};
 const close=btn(box,'关闭',()=>box.close());close.style.float='right';add(box,'h2','历史记录');const status=add(box,'p',''),body=add(box,'div','');
 function fail(e){status.textContent='保存或读取失败 · '+e.message;tab.textContent='历史记录 · 异常';if(!box.open)box.showModal();body.replaceChildren();btn(body,'重试',async()=>{await rpc('archive',{action:'retry'});await show()})}
 channel.addEventListener('message',e=>{if(e.data?.op==='archive-failed')fail(Error(e.data.error))});
 async function show(seq){
  const d=seq?await rpc('archive',{action:'detail',seq}):JSON.parse(localStorage.getItem('research')||'{}');body.replaceChildren();tab.textContent='历史记录';
  status.textContent=(seq?'历史版本 #'+seq+' · 只读':'当前项目')+' · '+(d.projects||[]).length+' 个项目 · '+(d.kbFiles||[]).length+' 份资料 · '+(d.cases||[]).length+' 个案例';
  if(seq)btn(body,'返回最新记录',()=>show());else btn(body,'查看历次保存',()=>versions());
  const q=add(body,'input','');q.placeholder='搜索项目、文件、案例';q.style.cssText='display:block;width:100%;margin:14px 0;box-sizing:border-box';const list=add(body,'div','');
  function draw(){list.replaceChildren();for(const p of d.projects||[]){const files=(d.kbFiles||[]).filter(f=>f.project===p.title);if(![p.title,...files.map(f=>f.name)].join(' ').toLowerCase().includes(q.value.toLowerCase()))continue;
   const card=add(list,'details','');card.style.cssText='padding:14px 0;border-top:1px solid var(--line)';const summary=add(card,'summary',p.title+' · '+files.length+' 份资料');summary.style.cursor='pointer';if(!seq)btn(card,'进入项目',()=>{window.openHistoryProject(p.id);box.close()});
   for(const s of p.stages||[])if(s.status!=='todo')add(card,'p',s.name+' · '+(s.status==='done'?'已完成':'进行中')+' '+(s.note||''));
   for(const l of p.logs||[])add(card,'p',String(l.at||'').slice(0,10)+' '+l.text);
   for(const f of files){const row=add(card,'div',f.name+' · '+String(f.addedAt||'').slice(0,10)+' · '+(f.hasBlob===false?'仅路径':Math.ceil((f.size||0)/1024)+' KB')+' ');row.title=f.note||f.localPath||'';if(f.hasBlob!==false)btn(row,'下载',()=>window.paperProjectKB.downloadFile(f));if(f.localPath)btn(row,'复制路径',()=>navigator.clipboard.writeText(f.localPath))}
  }for(const c of d.cases||[])if(c.title.includes(q.value)){const e=add(list,'details','');add(e,'summary',c.grade+' · '+c.title);add(e,'p',[c.school,c.year,c.method,c.sourceUrl].join(' · '))}
  if(!list.children.length)add(list,'p','暂无匹配记录')}
  q.oninput=draw;draw()
 }
 async function versions(before){const r=await rpc('archive',{action:'list',before});body.replaceChildren();status.textContent='SQLite · 选择版本查看当时的项目与案例';btn(body,'当前项目',()=>show());for(const x of r.rows)btn(add(body,'div',''),'#'+x.seq+'  '+new Date(x.stamp).toLocaleString()+'  '+x.label,()=>show(x.seq));if(r.rows.length===30)btn(body,'更早记录',()=>versions(r.rows.at(-1).seq));if(!r.rows.length)add(body,'p','暂无更多版本')}
 window.savePaperArchive=label=>rpc('archiveSave',{label}).catch(fail);
 tab.onclick=()=>{box.showModal();rpc('archive',{action:'list'}).then(()=>show()).catch(fail)};
 rpc('archive',{action:'list'}).catch(fail);
})();
