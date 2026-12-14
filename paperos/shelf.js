// The shelf only contains copies explicitly imported by the user, organized by thesis file categories.
const shelf=(()=>{
 const box=document.getElementById('books'),hint=document.getElementById('shelfHint'),search=document.getElementById('findBook'),upload=document.getElementById('saveBooks'),catFilter=document.getElementById('shelfCatFilter'),dropZone=document.getElementById('shelfDropZone');
 const selected=new Set();let db,items=[],writing=false;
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
 function itemCat(x){return pf()?pf().normalize(x.category||pf().classify(x.name).category):'其他资料'}
 function summary(){hint.textContent='本机 '+items.length+' 份 · 本批选中 '+selected.size+' 份';document.getElementById('shelfCount').textContent=selected.size?'已选 '+selected.size+' 份':''}
 function draw(){
   box.replaceChildren();summary();
   const q=search.value.trim().toLowerCase(),cf=catFilter?.value||'all';
   const filtered=items.filter(x=>(cf==='all'||itemCat(x)===cf)&&(!q||x.name.toLowerCase().includes(q)||itemCat(x).toLowerCase().includes(q)));
   for(const x of filtered){
     const div=node(box,'div',''),label=node(div,'label',''),c=node(label,'input','');
     c.type='checkbox';c.checked=selected.has(x.hash);c.disabled=busy||writing;
     node(label,'span',x.name);
     node(label,'small',itemCat(x)+' · '+new Date(x.time).toLocaleDateString()+' · '+Math.ceil(x.size/1024)+' KB');
     c.onchange=()=>{if(c.checked)selected.add(x.hash);else selected.delete(x.hash);summary();preview()};
     if(pf()){
       const sel=node(div,'select','');sel.className='fm-cat';sel.disabled=busy||writing;sel.setAttribute('aria-label',x.name+'分类');
       for(const k of pf().KEYS)sel.add(new Option(k,k));
       sel.value=itemCat(x);
       sel.onchange=async()=>{x.category=sel.value;try{await request('meta','put',x.hash,x);draw();preview()}catch(e){hint.textContent=e.message}};
     }
     const del=node(div,'button','移除');del.disabled=busy||writing;
     del.onclick=async()=>{if(del.textContent==='移除'){del.textContent='确认移除';return}try{await persist(x,true);items=items.filter(i=>i.hash!==x.hash);selected.delete(x.hash);draw();preview()}catch(e){hint.textContent=e.message}};
   }
 }
 async function importList(fileList){
   if(busy||writing||!db)return;
   writing=true;upload.disabled=true;const warnings=[];draw();
   try{
     for(const file of Array.from(fileList||[])){
       if(!file.size||file.size>30*1024*1024){warnings.push(file.name+' 为空或超过 30 MiB');continue}
       const bytes=await file.arrayBuffer(),id=await hash(bytes);
       if(items.some(i=>i.hash===id)){warnings.push(file.name+' 内容重复，已跳过');continue}
       const category=pf()?pf().normalize(pf().classify(file.name).category):'其他资料';
       const obj={hash:id,bytes,name:file.name,category,type:file.type,size:file.size,time:Date.now()};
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
   return [...selected].map(id=>items.find(i=>i.hash===id)).filter(Boolean).map(x=>({name:x.name,category:itemCat(x)}));
 }
 function lock(){upload.disabled=busy||writing||!db;for(const n of box.querySelectorAll('input,button,select'))n.disabled=busy||writing}
 function clear(){selected.clear();draw()}
 init().catch(()=>{hint.textContent='本机资料库暂不可用，请直接选择本批附件。'});
 return {files,lock,clear,selection:()=>[...selected],selectedManifest,restore:ids=>{selected.clear();for(const id of ids)selected.add(id);draw()}};
})();

window.paperShelf=shelf;
