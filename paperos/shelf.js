// Local Shelf + Auto-Archived Deliverables View
// Two-dimensional isolation: Project Scope (作业报告 vs 毕业论文 vs 开题申报 vs 期刊论文 vs 竞赛汇报 vs 通用) + File Purpose Category
const shelf=(()=>{
 const box=document.getElementById('books'),hint=document.getElementById('shelfHint'),search=document.getElementById('findBook'),upload=document.getElementById('saveBooks'),catFilter=document.getElementById('shelfCatFilter'),dropZone=document.getElementById('shelfDropZone'),scopeTabs=document.getElementById('shelfScopeTabs'),importScope=document.getElementById('shelfImportScope');
 const selected=new Set();let db,items=[],writing=false,scopeFilter='all';
 const pf=()=>window.paperFiles;
 if(catFilter&&pf()){for(const k of pf().KEYS)catFilter.add(new Option(k,k))}
 function request(store,op,key,value){return new Promise((resolve,reject)=>{
   const tx=db.transaction(store,op==='get'||op==='getAll'?'readonly':'readwrite');
   const obj=tx.objectStore(store);const r=op==='put'?obj.put(value,key):obj[op](key);
   tx.oncomplete=()=>resolve(r.result);tx.onabort=()=>reject(tx.error||Error('本地写入失败'));
 })}
 function persist(item,remove=false){return new Promise((resolve,reject)=>{
   const tx=db.transaction(['meta','data'],'readwrite');const {bytes,...meta}=item;
   if(remove){for(const name of ['meta','data'])tx.objectStore(name).delete(item.hash)}
   else{tx.objectStore('meta').put(meta,item.hash);if(bytes!==undefined)tx.objectStore('data').put(bytes,item.hash)}
   tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('请检查可用空间'))
 })}
 async function hash(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')}
 function itemCat(x){return pf()?pf().normalize(x.category||pf().classify(x.name,x.scope).category):'其他资料'}
 function itemScope(x){return pf()?pf().normalizeScope(x.scope||pf().classifyScope(x.name,x.category),'general'):'general'}
 function readArchivedKB(){
   try{
     const raw=JSON.parse(localStorage.getItem('research')||'{}');
     const pMap=new Map((raw.projects||[]).map(p=>[p.title,p.category||(pf()?pf().classifyScope(p.title,p.degree):'thesis')]));
     return (raw.kbFiles||[]).map(f=>({
       ...f,
       scope:pf()?pf().normalizeScope(f.projectCategory||pMap.get(f.project)||pf().classifyScope(f.name,f.project),'thesis'):'thesis',
       category:pf()?pf().normalize(f.category||pf().classify(f.name).category):'其他资料'
     }));
   }catch{return []}
 }
 function renderScopeTabs(archived){
   if(!scopeTabs||!pf())return;
   const counts={all:items.length+archived.length};
   for(const x of items){const sc=itemScope(x);counts[sc]=(counts[sc]||0)+1}
   for(const x of archived){counts[x.scope]=(counts[x.scope]||0)+1}
   scopeTabs.replaceChildren();
   const defs=[{key:'all',short:'全部'},...pf().SCOPES];
   for(const sc of defs){
     const cnt=counts[sc.key]||0;
     const btn=node(scopeTabs,'button',sc.short+(cnt?' '+cnt:''));
     btn.type='button';btn.className='shelf-scope-tab';btn.setAttribute('aria-pressed',String(scopeFilter===sc.key));
     btn.onclick=()=>{scopeFilter=sc.key;if(importScope&&sc.key!=='all')importScope.value=sc.key;draw()};
   }
 }
 function summary(archivedCount){
   const scopeText=scopeFilter==='all'?'全部分区':(pf()?pf().scopeLabel(scopeFilter):scopeFilter)+'分区';
   hint.textContent=scopeText+' · 常备 '+items.length+' 份 · 项目归档 '+archivedCount+' 份 · 本批选中 '+selected.size+' 份';
   document.getElementById('shelfCount').textContent=selected.size?'已选 '+selected.size+' 份':'';
 }
 function drawItemRow(parent,x){
   const div=node(parent,'div','');div.className='shelf-item-row';
   const label=node(div,'label',''),c=node(label,'input','');
   c.type='checkbox';c.checked=selected.has(x.hash);c.disabled=busy||writing;
   node(label,'span',x.name);
   node(label,'small',itemCat(x)+' · '+new Date(x.time).toLocaleDateString()+' · '+Math.ceil(x.size/1024)+' KB');
   c.onchange=()=>{if(c.checked)selected.add(x.hash);else selected.delete(x.hash);summary(readArchivedKB().length);preview()};
   if(pf()){
     const sSel=node(div,'select','');sSel.className='fm-cat';sSel.disabled=busy||writing;sSel.setAttribute('aria-label',x.name+'所属分区');
     for(const s of pf().SCOPES)sSel.add(new Option(s.short,s.key));
     sSel.value=itemScope(x);
     sSel.onchange=async()=>{x.scope=sSel.value;try{await request('meta','put',x.hash,x);draw();preview()}catch(e){hint.textContent=e.message}};
     const sel=node(div,'select','');sel.className='fm-cat';sel.disabled=busy||writing;sel.setAttribute('aria-label',x.name+'文件用途');
     for(const k of pf().KEYS)sel.add(new Option(k,k));
     sel.value=itemCat(x);
     sel.onchange=async()=>{x.category=sel.value;try{await request('meta','put',x.hash,x);draw();preview()}catch(e){hint.textContent=e.message}};
   }
   const del=node(div,'button','移除');del.disabled=busy||writing;
   del.onclick=async()=>{if(del.textContent==='移除'){del.textContent='确认移除';return}try{await persist(x,true);items=items.filter(i=>i.hash!==x.hash);selected.delete(x.hash);draw();preview()}catch(e){hint.textContent=e.message}};
 }
 function draw(){
   box.replaceChildren();
   const archivedAll=readArchivedKB();
   renderScopeTabs(archivedAll);
   summary(archivedAll.length);
   const q=search.value.trim().toLowerCase(),cf=catFilter?.value||'all';
   const matchScope=sc=>scopeFilter==='all'||sc===scopeFilter;
   const filtered=items.filter(x=>matchScope(itemScope(x))&&(cf==='all'||itemCat(x)===cf)&&(!q||[x.name,itemCat(x),pf()?pf().scopeFullLabel(itemScope(x)):''].join(' ').toLowerCase().includes(q)));
   const archived=archivedAll.filter(x=>matchScope(x.scope)&&(cf==='all'||x.category===cf)&&(!q||[x.name,x.project,x.category,x.stageName,x.localPath].join(' ').toLowerCase().includes(q)));
   if(!filtered.length&&!archived.length){
     const empty=node(box,'div','当前分区暂无匹配资料；不同项目类型已严格隔离，拖入文件或完成项目产出后会自动按分区与用途归类。');
     empty.className='shelf-empty';return;
   }
   if(filtered.length&&pf()){
     const scopeGroups=pf().groupByScope(filtered,x=>itemScope(x));
     for(const sg of scopeGroups){
       const sec=node(box,'div','');sec.className='shelf-scope-group';
       const shead=node(sec,'div','');shead.className='shelf-scope-head';
       node(shead,'b',sg.label);node(shead,'small',sg.items.length+' 份本机资料');
       for(const cg of pf().groupOrder(sg.items,x=>itemCat(x))){
         const sub=node(sec,'div','');sub.className='shelf-cat-group';
         const ch=node(sub,'div','');ch.className='shelf-cat-head';
         node(ch,'span',cg.category);node(ch,'small',cg.items.length+' 份');
         for(const x of cg.items)drawItemRow(sub,x);
       }
     }
   }
   if(archived.length&&pf()){
     const scopeGroups=pf().groupByScope(archived,x=>x.scope);
     for(const sg of scopeGroups){
       const sec=node(box,'div','');sec.className='shelf-scope-group is-archived';
       const shead=node(sec,'div','');shead.className='shelf-scope-head';
       node(shead,'b',sg.label+' · 项目自动归档');node(shead,'small',sg.items.length+' 份');
       for(const cg of pf().groupOrder(sg.items,x=>x.category)){
         const sub=node(sec,'div','');sub.className='shelf-cat-group';
         const ch=node(sub,'div','');ch.className='shelf-cat-head';
         node(ch,'span',cg.category);node(ch,'small',cg.items.length+' 份');
         for(const f of cg.items){
           const row=node(sub,'div','');row.className='shelf-archived-row';
           const info=node(row,'div','');
           node(info,'span',f.name);
           node(info,'small',[f.project,f.stageName,f.autoArchived?'自动归档':'项目资料',f.localPath].filter(Boolean).join(' · '));
         }
       }
     }
   }
 }
 async function importList(fileList){
   if(busy||writing||!db)return;
   writing=true;upload.disabled=true;const warnings=[];draw();
   try{
     const presetScope=importScope?.value&&importScope.value!=='auto'?importScope.value:(scopeFilter!=='all'?scopeFilter:'');
     for(const file of Array.from(fileList||[])){
       if(!file.size||file.size>30*1024*1024){warnings.push(file.name+' 为空或超过 30 MiB');continue}
       const bytes=await file.arrayBuffer(),id=await hash(bytes);
       if(items.some(i=>i.hash===id)){warnings.push(file.name+' 内容重复，已跳过');continue}
       const res=pf()?pf().classify(file.name,presetScope):{category:'其他资料',scope:'general'};
       const category=pf()?pf().normalize(res.category):'其他资料';
       const scope=presetScope||res.scope||'general';
       const obj={hash:id,bytes,name:file.name,category,scope,type:file.type,size:file.size,time:Date.now()};
       await persist(obj);delete obj.bytes;items.unshift(obj);
     }
   }catch(e){warnings.push(e.message)}
   finally{writing=false;upload.value='';upload.disabled=busy;draw();if(warnings.length)hint.textContent+=' '+warnings.join('；')}
 }
 async function init(){
   db=await new Promise((ok,no)=>{const r=indexedDB.open('paperos.shelf.1',1);r.onupgradeneeded=()=>{for(const s of ['meta','data'])r.result.createObjectStore(s)};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
   items=await request('meta','getAll');draw();upload.disabled=false;
 }
 upload.onchange=()=>importList(upload.files);
 if(dropZone){
   dropZone.ondragover=e=>{e.preventDefault();if(!busy&&!writing)dropZone.classList.add('dragover')};
   dropZone.ondragleave=()=>dropZone.classList.remove('dragover');
   dropZone.ondrop=e=>{e.preventDefault();dropZone.classList.remove('dragover');if(e.dataTransfer?.files?.length)importList(e.dataTransfer.files)};
 }
 search.oninput=draw;
 if(catFilter)catFilter.onchange=draw;
 window.addEventListener('storage',e=>{if(e.key==='research')draw()});
 if(typeof channel!=='undefined')channel.addEventListener('message',e=>{if(e.data?.op==='research-change')draw()});
 async function files(extra){
   const all=Array.from(extra);
   for(const id of selected){
     const x=items.find(i=>i.hash===id),bytes=await request('data','get',id);
     if(!bytes||await hash(bytes)!==id)throw Error('资料校验失败，重新导入后再提交');
     all.push(new File([bytes],x.name,{type:x.type}));
   }
   const names=all.map(x=>x.name.normalize('NFC').toLowerCase());
   if(new Set(names).size!==names.length)throw Error('附件同名，请只选择一个版本，或先重命名');
   return all;
 }
 function selectedManifest(){
   return [...selected].map(id=>items.find(i=>i.hash===id)).filter(Boolean).map(x=>({name:x.name,category:itemCat(x),scope:itemScope(x)}));
 }
 function setScope(scope){
   const next=scope&&pf()&&pf().SCOPE_KEYS.includes(scope)?scope:'all';
   scopeFilter=next;
   if(importScope)importScope.value=next==='all'?'auto':next;
   draw();
 }
 function lock(){upload.disabled=busy||writing||!db;for(const n of box.querySelectorAll('input,button,select'))n.disabled=busy||writing}
 function clear(){selected.clear();draw()}
 init().catch(()=>{hint.textContent='本机资料库暂不可用，请直接选择本批附件。'});
 return {files,lock,clear,setScope,refresh:draw,selection:()=>[...selected],selectedManifest,restore:ids=>{selected.clear();for(const id of ids)selected.add(id);draw()}};
})();

window.paperShelf=shelf;
