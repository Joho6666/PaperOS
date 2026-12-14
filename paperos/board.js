const board=(()=>{
 const types={...Object.fromEntries(Object.entries(nodeCatalog).map(([k,v])=>[k,v[0]])),benchmark:'学位论文对标',custom:'自定义步骤',charts:'图表分析',review:'内容复核',delivery:'整理交付'};
 const vp=$('viewport'),world=$('world'),cards=$('cards'),svg=$('wires');let graph,selected,link,z=1,x=20,y=20,drag,history=[],enabled=false,cache={},timer;
 const statuses={waiting:'等待',starting:'创建中',dispatching:'提交中',queued:'排队',running:'执行中',done:'完成',skipped:'跳过',blocked:'等待上游修复',failed:'失败',uncertain:'待核实',reconciling:'核对中',paused:'已暂停',completed:'已完成'};
 const find=id=>graph.nodes.find(n=>n.id===id),newId=()=>'n'+uid().slice(0,8);
 function example(){const small=vp.clientWidth<680;return {limit:2,nodes:['evidence','outline','chapter_writing','slides','render','audit','delivery'].map((kind,i)=>({id:'n'+i,kind,title:types[kind],note:'',x:small?[0,200,20,220,20,220,420][i]:[0,202,404,404,606,808,1010][i],y:small?[0,0,142,142,284,284,284][i]:[70,70,0,142,70,70,70][i]})),edges:[[0,1],[1,2],[1,3],[2,4],[3,4],[4,5],[5,6]].map(e=>e.map(i=>'n'+i))}}
 function snapshot(){recent=null;badges();history.push(structuredClone(graph));if(history.length>40)history.shift()}
 function changed(){if(enabled){$('authorize').checked=false;valid=false;controls();clearTimeout(timer);timer=setTimeout(()=>{if(enabled)preview()},100)}}
 function position(){world.style.transform='translate('+x+'px,'+y+'px) scale('+z+')';$('scale').textContent=Math.round(z*100)+'%';vp.style.backgroundPosition=x+'px '+y+'px'}
 function zoom(v,px=vp.clientWidth/2,py=vp.clientHeight/2){const next=Math.min(2,Math.max(.12,v));x=px-(px-x)*next/z;y=py-(py-y)*next/z;z=next;position()}
 function fit(){const ns=graph.nodes;if(!ns.length){x=y=20;z=1;return position()}const xs=ns.map(n=>n.x),ys=ns.map(n=>n.y),l=Math.min(...xs),t=Math.min(...ys),w=Math.max(...xs)-l+154,h=Math.max(...ys)-t+84;z=Math.max(.12,Math.min(1.1,(vp.clientWidth-38)/w,(vp.clientHeight-42)/h));x=(vp.clientWidth-w*z)/2-l*z;y=(vp.clientHeight-h*z)/2-t*z;position()}
 function wires(){svg.replaceChildren();for(const [i,[a,b]] of graph.edges.entries()){
  const u=find(a),v=find(b),sx=u.x+154,sy=u.y+42,tx=v.x,ty=v.y+42,d=Math.max(35,Math.abs(tx-sx)*.5);
  const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d','M'+sx+' '+sy+' C'+(sx+d)+' '+sy+' '+(tx-d)+' '+ty+' '+tx+' '+ty);path.classList.add('wire');svg.append(path);const hit=path.cloneNode();hit.setAttribute('class','wireHit');hit.onclick=()=>unlink(i);svg.append(hit)
 }}
 function unlink(i){snapshot();graph.edges.splice(i,1);paint();changed()}
 function connect(target){if(!link)return hint('先选择起点右侧的端口');const src=link;link=null;const reach=new Set([target]);for(let i=0;i<graph.nodes.length;i++)for(const [a,b] of graph.edges)if(reach.has(a))reach.add(b);
  if(reach.has(src)||graph.edges.some(([a,b])=>a===src&&b===target)){paint();return hint('不能重复连接或形成循环')}
  snapshot();graph.edges.push([src,target]);paint();changed()
 }
 function hint(t){$('gHint').textContent=t}
 function paint(){cards.replaceChildren();$('gLimit').value=graph.limit;$('undo').disabled=!history.length;const n=find(selected);$('gEdit').hidden=!n;
  if(n){$('gTitle').value=n.title;$('gNote').value=n.note;$('inputs').replaceChildren();graph.edges.forEach(([a,b],i)=>{if(b===selected){const el=node($('inputs'),'button','← '+find(a).title+' ×');el.onclick=()=>unlink(i)}})}
  for(const a of graph.nodes){const d=node(cards,'div','');d.className='gCard'+(a.id===selected?' chosen':'');d.dataset.id=a.id;d.style.left=a.x+'px';d.style.top=a.y+'px';const title=node(d,'b',a.title);node(d,'small',a.title===types[a.kind]?(a.note||('上游 '+graph.edges.filter(e=>e[1]===a.id).length+' · 下游 '+graph.edges.filter(e=>e[0]===a.id).length)):types[a.kind]);const badge=node(d,'small','');badge.className='badge';
   for(const side of ['in','out']){const p=node(d,'button',side==='out'?'›':'');p.className=side+(side==='out'&&link===a.id?' armed':'');p.title=(side==='out'?'从此连接 ':'接入 ')+a.title;p.onclick=()=>{if(side==='in')connect(a.id);else{link=link===a.id?null:a.id;paint()}}}
  }
  hint(link?'选择目标节点的左侧端口':graph.nodes.length+' 个节点 · '+graph.edges.length+' 条连线 · '+graph.limit+' 路并发');wires();position();badges()
 }
 vp.onpointerdown=e=>{if(e.target.closest('button,path')||e.button!==0)return;const id=e.target.closest('.gCard')?.dataset.id,n=find(id);drag={id,px:e.clientX,py:e.clientY,x:n?n.x:x,y:n?n.y:y};vp.setPointerCapture(e.pointerId)};
 vp.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.px,dy=e.clientY-drag.py;if(!drag.moved&&Math.hypot(dx,dy)<4)return;const n=find(drag.id);if(n){if(!drag.moved)snapshot();n.x=Math.round(drag.x+dx/z);n.y=Math.round(drag.y+dy/z);const el=cards.querySelector('[data-id="'+n.id+'"]');el.style.left=n.x+'px';el.style.top=n.y+'px';wires()}else{x=drag.x+dx;y=drag.y+dy;position()}drag.moved=true};
 vp.onpointerup=vp.onpointercancel=()=>{if(!drag)return;if(!drag.moved){selected=drag.id;link=null}drag=null;paint()};vp.onwheel=e=>{e.preventDefault();const r=vp.getBoundingClientRect();zoom(z*Math.exp(-e.deltaY*.0015),e.clientX-r.left,e.clientY-r.top)};
 $('fit').onclick=fit;$('minus').onclick=()=>zoom(z/1.3);$('plus').onclick=()=>zoom(z*1.3);$('expand').onclick=()=>{const on=$('board').classList.toggle('expanded');$('expand').textContent=on?'收起':'展开';fit()};
 $('undo').onclick=()=>{if(history.length){graph=history.pop();selected=link=null;paint();changed()}};
 for(const [k,v] of Object.entries(types))$('gType').add(new Option(v,k));
 $('gAdd').onclick=()=>{if(graph.nodes.length>=32)return hint('当前画布最多 32 个节点');snapshot();const kind=$('gType').value;let left=Math.round((vp.clientWidth/2-x)/z-77),top=Math.round((vp.clientHeight/2-y)/z-42);while(graph.nodes.some(a=>Math.abs(a.x-left)<164&&Math.abs(a.y-top)<94))top+=108;selected=newId();graph.nodes.push({id:selected,kind,title:types[kind],note:'',x:left,y:top});link=null;if(z<.65)z=.85;x=vp.clientWidth/2-(left+77)*z;y=vp.clientHeight/2-(top+42)*z;paint();changed()};
 $('gDelete').onclick=()=>{snapshot();graph.nodes=graph.nodes.filter(n=>n.id!==selected);graph.edges=graph.edges.filter(e=>!e.includes(selected));selected=link=null;paint();changed()};
 for(const [id,key] of [['gTitle','title'],['gNote','note']]){$(id).onfocus=snapshot;$(id).oninput=()=>{find(selected)[key]=$(id).value;cards.querySelector('.chosen b').textContent=find(selected).title;changed()}}
 $('gLimit').onchange=()=>{snapshot();graph.limit=Number($('gLimit').value);paint();changed()};
 function load(g,name=''){recent=null;graph=structuredClone(g);if(g.defaults){$('kind').value=g.defaults.type;$('format').value=g.defaults.format;$('research').value=g.defaults.research;$('benchmark').checked=g.defaults.benchmark!==false}selected=link=null;history=[];$('gName').value=name;$('gPick').value=name;$('external').checked=false;$('consent').hidden=true;paint();fit();changed()}
 function menu(){const m=$('gPick');m.replaceChildren(new Option('载入流程',''));for(const k of Object.keys(cache))m.add(new Option(k,k))}
 $('thesisGraph').onclick=()=>{
  const kinds=['benchmark','source_research','evidence','outline','chapter_writing','humanizer','render','audit','local_scan','delivery'];
  $('kind').value='毕业论文';$('format').value='Word';$('benchmark').checked=true;
  load({limit:2,nodes:kinds.map((kind,i)=>({id:'t'+i,kind,title:types[kind],note:'',x:(i%3)*220,y:Math.floor(i/3)*145})),edges:kinds.slice(1).map((_,i)=>['t'+i,'t'+(i+1)])},'毕业论文对标');
 };
 $('gPick').onchange=()=>{const name=$('gPick').value;if(name)load(cache[name],name)};$('newGraph').onclick=()=>load({nodes:[],edges:[],limit:2});$('exampleGraph').onclick=()=>load(example());
 $('gSave').onclick=async()=>{const name=$('gName').value.trim();if(!name||Object.hasOwn(Object.prototype,name))return hint('请填写流程名');const next={...cache,[name]:{...structuredClone(graph),defaults:{type:$('kind').value,format:$('format').value,research:$('research').value,benchmark:$('benchmark').checked}}};try{localStorage.setItem('paperos.graphs',JSON.stringify(next));cache=next;menu();$('gPick').value=name;hint('已保存到本机 · '+name)}catch{hint('本机保存失败，请检查存储空间')}};
 function toggle(on){enabled=on;$('board').hidden=!on;document.querySelector('.wf').hidden=on;$('quick').setAttribute('aria-pressed',!on);$('free').setAttribute('aria-pressed',on);$('external').checked=false;$('consent').hidden=true;if(on){if(!graph)load(example());else fit()}preview()}
 $('free').onclick=()=>toggle(true);$('quick').onclick=()=>toggle(false);
 try{cache=JSON.parse(localStorage.getItem('paperos.graphs')||'{}')}catch{}menu();
 const views=new Map(),inflight=new Set();let recent;
 function badges(){const v=views.get(recent);for(const d of cards.children){const n=v?.nodes.find(n=>n.id===d.dataset.id);d.dataset.state=n?.state||'';d.querySelector('.badge').textContent=n?statuses[n.state]:'未执行'}}
 async function poll(r,op='tick',nodeId){if(inflight.has(r.graphId)&&op==='tick')return;inflight.add(r.graphId);try{const v=await rpc(op,{graphId:r.graphId,nodeId});views.set(r.graphId,v);r.status=v.status;r.problem='';badges();renderRuns();draw()}catch(e){r.problem=e.message;renderRuns()}finally{inflight.delete(r.graphId)}}
 function renderRuns(){const box=$('liveRuns');box.replaceChildren();for(const r of runs.filter(r=>r.graphId)){
  const v=views.get(r.graphId);if(!v&&!r.problem)continue;const el=node(box,'article','');el.className='live';node(el,'b',r.name);if(r.problem)node(el,'small',r.problem);if(!v)continue;
  const done=v.nodes.filter(n=>['done','skipped'].includes(n.state)).length;const row=node(el,'div','');row.className='row';node(row,'span',statuses[v.status]+' · '+done+'/'+v.nodes.length);
  if(v.status!=='completed'){node(row,'button',v.paused?'继续调度':'暂停调度').onclick=()=>poll(r,v.paused?'resume':'pause')}
  node(row,'button','看执行图').onclick=()=>{if(!enabled)toggle(true);load(r.graph,r.name.split(' · ')[0]);recent=r.graphId;badges();$('board').scrollIntoView()};
  const progress=node(el,'progress','');progress.max=v.nodes.length;progress.value=done;
  for(const n of v.nodes){const line=node(el,'div','');line.className='nodeLine';line.dataset.state=n.state;node(line,'span',n.name+' · '+statuses[n.state]+(n.attempt>1?' ×'+n.attempt:''));if(n.taskId)node(line,'button','打开').onclick=()=>rpc('open',{taskId:n.taskId}).catch(e=>hint(e.message));if(n.state==='failed'&&r.graph.nodes.find(k=>k.id===n.id)?.kind!=='external_scan')node(line,'button','单独重试').onclick=()=>poll(r,'retry',n.id);if(n.error||n.preview)node(line,'small',n.error||n.preview)}
 }}
 function refreshGraphs(){for(const r of runs)if(r.graphId&&(!views.has(r.graphId)&&!['failed','completed'].includes(r.status)||r.status==='running'||r.status==='paused'&&views.get(r.graphId)?.nodes.some(n=>['running','queued','reconciling'].includes(n.state))))poll(r)}
 setInterval(refreshGraphs,2400);
 return {get on(){return enabled},get spec(){return enabled?structuredClone(graph):undefined},name:()=>$('gName').value.trim()||'自由画布',refreshGraphs,watch:r=>{recent=r.graphId;poll(r)},show:r=>poll(r)}
})();
