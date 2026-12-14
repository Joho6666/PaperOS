// The shelf only contains copies explicitly imported by the user.
const shelf=(()=>{
 const box=document.getElementById('books'),hint=document.getElementById('shelfHint'),search=document.getElementById('findBook'),upload=document.getElementById('saveBooks');
 const selected=new Set();let db,items=[],writing=false;
 function request(store,op,key,value){return new Promise((resolve,reject)=>{
   const tx=db.transaction(store,op==='get'||op==='getAll'?'readonly':'readwrite');
   const obj=tx.objectStore(store);const r=op==='put'?obj.put(value,key):obj[op](key);
   tx.oncomplete=()=>resolve(r.result);tx.onabort=()=>reject(tx.error||Error('本地写入失败'));
 })}
 function persist(item,remove=false){return new Promise((resolve,reject)=>{
   const tx=db.transaction(['meta','data'],'readwrite');const {bytes,...meta}=item;
   if(remove){for(const name of ['meta','data'])tx.objectStore(name).delete(item.hash)}
   else{tx.objectStore('meta').put(meta,item.hash);tx.objectStore('data').put(bytes,item.hash)}
   tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('请检查可用空间'))
 })}
 async function hash(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')}
 function summary(){hint.textContent='本机 '+items.length+' 份 · 本批选中 '+selected.size+' 份';document.getElementById('shelfCount').textContent=selected.size?'已选 '+selected.size+' 份':''}
 function draw(){box.replaceChildren();summary();for(const x of items){if(!x.name.toLowerCase().includes(search.value.trim().toLowerCase()))continue;
   const div=node(box,'div',''),label=node(div,'label',''),c=node(label,'input','');c.type='checkbox';c.checked=selected.has(x.hash);c.disabled=busy||writing;node(label,'span',x.name);node(label,'small',new Date(x.time).toLocaleDateString()+' · '+Math.ceil(x.size/1024)+' KB · '+x.hash.slice(0,8));
   c.onchange=()=>{if(c.checked)selected.add(x.hash);else selected.delete(x.hash);summary();preview()};
   const del=node(div,'button','移除');del.disabled=busy||writing;del.onclick=async()=>{if(del.textContent==='移除'){del.textContent='确认移除';return}try{await persist(x,true);items=items.filter(i=>i.hash!==x.hash);selected.delete(x.hash);draw();preview()}catch(e){hint.textContent=e.message}}
 }}
 async function init(){db=await new Promise((ok,no)=>{const r=indexedDB.open('paperos.shelf.1',1);r.onupgradeneeded=()=>{for(const s of ['meta','data'])r.result.createObjectStore(s)};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});items=await request('meta','getAll');draw();upload.disabled=false}
 upload.onchange=async()=>{if(busy||writing)return;writing=true;upload.disabled=true;const warnings=[];draw();try{for(const file of upload.files){
   if(!file.size||file.size>30*1024*1024){warnings.push(file.name+' 为空或超过 30 MiB');continue}
   const bytes=await file.arrayBuffer(),id=await hash(bytes);if(items.some(i=>i.hash===id)){warnings.push(file.name+' 内容重复，已跳过');continue}
   const obj={hash:id,bytes,name:file.name,type:file.type,size:file.size,time:Date.now()};await persist(obj);delete obj.bytes;items.unshift(obj)
 }}catch(e){warnings.push(e.message)}finally{writing=false;upload.value='';upload.disabled=busy;draw();hint.textContent+=' '+warnings.join('；')}};
 search.oninput=draw;
 async function files(extra){const all=Array.from(extra);for(const id of selected){const x=items.find(i=>i.hash===id),bytes=await request('data','get',id);if(!bytes||await hash(bytes)!==id)throw Error('资料校验失败，重新导入后再提交');all.push(new File([bytes],x.name,{type:x.type}))}
 const names=all.map(x=>x.name.normalize('NFC').toLowerCase());if(new Set(names).size!==names.length)throw Error('附件同名，请只选择一个版本，或先重命名');return all}
 function lock(){upload.disabled=busy||writing||!db;for(const n of box.querySelectorAll('input,button'))n.disabled=busy||writing}
 function clear(){selected.clear();draw()}
 init().catch(()=>{hint.textContent='本机资料库暂不可用，请直接选择本批附件。'});return {files,lock,clear}
})();

window.paperShelf=shelf;
