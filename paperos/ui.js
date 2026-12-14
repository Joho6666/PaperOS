const $=id=>document.getElementById(id),channel=new BroadcastChannel('paperos.v1'),requests=new Map(),uid=()=>crypto.randomUUID();let jobs=[],runs=[],revision=0,valid=false,busy=false,used=false;
function node(parent,tag,text){const el=document.createElement(tag);el.textContent=text;parent.append(el);return el}
channel.onmessage=({data:r})=>{if(requests.has(r.id))requests.get(r.id)(r)};
async function rpc(op,args={},id=uid()){
 const wake=await fetch('/wake');if(!wake.ok)throw Error('无法启动插件，请检查启用状态');return new Promise((resolve,reject)=>{const message={op,id,...args};let count=0;function send(){if(count++<8)channel.postMessage(message)}const it=setInterval(send,500),end=setTimeout(()=>done({error:'未收到回执，请先检查 Cindy 任务列表，避免重复生成'}),45000);function done(r){clearInterval(it);clearTimeout(end);requests.delete(id);r.error?reject(Error(r.error)):resolve(r.value)}requests.set(id,done);send()})}
const nodeCatalog={source_research:['资料调研','查阅公开中文论文、学校要求和比赛规则'],evidence:['证据库与引用','建立来源、页码、DOI和论点对应关系'],outline:['提纲与研究问题','确定研究问题、章节结构和方法边界'],chapter_writing:['分章写作','按章节生成并绑定证据，支持中断恢复'],slides:['PPT 与讲稿','生成可编辑页面、图表、备注和答辩问题'],humanizer:['去 AI 味 · 润色','结合去AI味规则进行中文表达复核'],render:['格式输出','生成 Word、PDF、PPTX 或 Excel'],audit:['结构验收','检查字数、引用、页数、字体和交付文件'],local_scan:['本地查重比对','比较本批文稿与指定资料并定位重复段落'],external_scan:['查重与 AIGC','经授权后串行提交查重与AIGC检测']};
const keys=Object.keys(nodeCatalog),defaultWorkflow=keys.slice(0,-1),presets={'通用 · 论文与演示':defaultWorkflow,'毕业论文':defaultWorkflow.filter(k=>k!=='slides'),'比赛与答辩 PPT':defaultWorkflow.filter(k=>k!=='chapter_writing'),'附件转文档':defaultWorkflow.slice(1)};
let workflows=Object.create(null),workflow=defaultWorkflow.slice(),notes={},selected='',drag='',savedName='';
function choices(value){const menu=$('wfPick');menu.replaceChildren();for(const k of [...Object.keys(presets),...Object.keys(workflows)])menu.add(new Option(k,k));menu.value=value}
function loadFlow(name){
 const preset=Object.hasOwn(presets,name),f=preset?{nodes:presets[name],notes:{}}:workflows[name];
 workflow=f.nodes.slice();notes={...f.notes};selected='';$('wfName').value=preset?'':name;choices(name);$('benchmark').checked=f.benchmark!==false;$('research').value=f.research||'standard';$('kind').value=f.type||(name==='比赛与答辩 PPT'?'毕业答辩PPT':name==='毕业论文'?'毕业论文':'课程论文');$('format').value=f.format||(name==='比赛与答辩 PPT'?'PPT':'Word');
 $('external').checked=false;$('consent').hidden=true;renderWorkflow();$('workflowState').textContent='已载入 · '+name
}
function changeFlow(){renderWorkflow();preview()}
function move(k,to){const i=workflow.indexOf(k);if(busy||i<0||to<0||to>=workflow.length||i===to)return;workflow.splice(i,1);workflow.splice(to,0,k);changeFlow();$('workflowCanvas').children[to].scrollIntoView({block:'nearest'})}
function addFlow(k){if(busy||!keys.includes(k)||workflow.includes(k))return;let i=workflow.findIndex(x=>keys.indexOf(x)>keys.indexOf(k));workflow.splice(i<0?workflow.length:i,0,k);selected=k;changeFlow()}
function renderWorkflow(){
 $('flowCount').textContent=workflow.length+' 个节点';
 const box=$('workflowCanvas');box.replaceChildren();
 workflow.forEach((k,i)=>{
  const d=node(box,'div','');d.className='workflow-node'+(selected===k?' selected':'');d.dataset.key=k;d.draggable=true;
  const title=node(d,'button','');title.className='caption';node(title,'b',String(i+1).padStart(2,'0')+'　'+nodeCatalog[k][0]);node(title,'small',notes[k]||nodeCatalog[k][1]);title.onclick=()=>{selected=selected===k?'':k;renderWorkflow();if(selected)$('wfNote').focus()};
  for(const [icon,label,fn,disabled] of [['↑','上移',()=>move(k,i-1),!i],['↓','下移',()=>move(k,i+1),i===workflow.length-1],['×','移除',()=>{workflow.splice(i,1);delete notes[k];selected='';if(k==='external_scan'){$('external').checked=false;$('consent').hidden=true}changeFlow()},['evidence','render','audit','local_scan'].includes(k)]]){
   const b=node(d,'button',icon);b.title=label+nodeCatalog[k][0];b.setAttribute('aria-label',b.title);b.disabled=disabled;b.onclick=fn
  }
  d.ondragstart=e=>{drag=k;e.dataTransfer.setData('text/plain',k)};d.ondragover=e=>{if(drag)e.preventDefault()};d.ondragend=()=>drag='';d.ondrop=e=>{e.preventDefault();move(drag,i);drag=''}
 });
 $('inspector').hidden=!selected;if(selected){$('wfLabel').textContent=nodeCatalog[selected][0]+' · 补充要求';$('wfNote').value=notes[selected]||''}
 const menu=$('workflowAdd');menu.replaceChildren();for(const k of keys)if(!workflow.includes(k))menu.add(new Option(nodeCatalog[k][0],k));$('workflowAddBtn').disabled=!menu.length;
 $('workflowState').textContent=workflow.length+' 个节点 · 顺序自动连线'+(workflow.includes('external_scan')?'。外部检测须在下方单独勾选并授权。':'');$('research').disabled=!workflow.includes('source_research');
}
$('wfNote').oninput=()=>{notes[selected]=$('wfNote').value;$('workflowCanvas').querySelector('.selected small').textContent=notes[selected]||nodeCatalog[selected][1];preview()};
$('wfPick').onchange=()=>{loadFlow($('wfPick').value);preview()};$('workflowReset').onclick=()=>{loadFlow(Object.keys(presets)[0]);preview()};$('workflowAddBtn').onclick=()=>addFlow($('workflowAdd').value);
$('workflowSave').onclick=async()=>{
 const name=$('wfName').value.trim()||'我的流程';if(Object.hasOwn(presets,name)||Object.hasOwn(Object.prototype,name))return $('workflowState').textContent='请换一个流程名';
 if(valid===false&&$('lines').value.trim())return $('workflowState').textContent=$('notice').textContent||'请等预览完成再保存';
 const next={...workflows,[name]:{nodes:workflow.slice(),notes:{...notes},benchmark:$('benchmark').checked,research:data().research,type:$('kind').value,format:$('format').value}};
 try{const r=await fetch('/kv',{method:'PUT',body:JSON.stringify({workflows:next,savedName:name,runs})});if(!r.ok)throw Error();workflows=Object.assign(Object.create(null),next);savedName=name;choices(name);$('wfName').value=name;$('workflowState').textContent='已保存 · '+name}catch{$('workflowState').textContent='保存失败，请检查存储空间'}
};
function data(){return {project:$("linked").dataset.project||undefined,fileManifest:collectFileManifest(),benchmark:$('benchmark').checked,graph:board.spec,workflow:workflow.slice(),notes:{...notes},research:board.on||workflow.includes('source_research')?$('research').value:'local',scanMax:$('external').checked&&$('authorize').checked?Number($('maximum').value):0,lines:$('lines').value,type:$('kind').value,format:$('format').value,requirements:$('req').value}}
let scanReady=null;
async function scanStatus(){try{const r=await fetch('/secrets');if(!r.ok)throw Error();const items=await r.json();scanReady=items.some(x=>x.key==='originality_api_key'&&x.saved===true)}catch{scanReady=null}
 $('scanState').textContent=scanReady===true?'密钥已保存，服务可用性与余额尚未核实。':scanReady===false?'未配置密钥。外部查重和 AIGC 未检测，可继续本地比对。':'暂未读取到配置，外部检测尚未验证。';controls()}
$('recheckScan').onclick=()=>{ $('authorize').checked=false;scanStatus() };
function controls(){window.paperShelf?.lock();for(const id of ['lines','kind','format','research','req','benchmark','files','sample','importer','maximum','external','authorize'])$(id).disabled=busy;document.querySelector('.wf').inert=busy;$('board').inert=busy;$('modes').inert=busy;$('research').disabled=busy||(!board.on&&!workflow.includes('source_research'));$('start').disabled=busy||board.locked||board.missing||($('external').checked&&scanReady===false)||used||!valid||($('external').checked&&(!$('authorize').checked||!Number.isInteger(data().scanMax)||data().scanMax<1||data().scanMax>40));$('start').textContent=busy?'正在提交…':board.locked?'已启动 · 请查看运行进度':used?'已提交，请查看批次记录':(board.on?'启动节点任务':'开始批量生成')+(valid?' · '+jobs.length+' 项':'')}
const flow={'paperos-sources':'资料分组与出处核验','paperos-writing':'文档写作与语言润色','paperos-slides':'演示设计与图表核对','paperos-audit':'文件检查与交付清单'};
async function preview(){if(board.on)board.plan(null);
 const count=$('lines').value.split('\n').filter(v=>v.trim()).length;
 $('lineCount').textContent=count+' / 40 项';$('lineCount').classList.toggle('over',count>40);if(busy)return;$('researchHint').textContent={standard:'每题先筛约 10 篇候选，附文献与方法对照表。只检索脱敏关键词。',deep:'每题目标筛选 20–30 篇候选，追查代表作和反例。较耗时，实际数量按可查资料确定。',local:'仅用附件和已选资料，不联网查资料。下方外部送检单独授权。'}[data().research];$('authorize').checked=false;const n=++revision;valid=false;used=false;controls();$('preview').textContent='';$('notice').textContent='';$('steps').textContent='';const a=data();if(board.missing){$('notice').textContent='请先到批次总览核对附件。';return}if(board.needsDraft&&!$('files').files.length&&!shelf.selection().length&&!($('linked').dataset.project&&window.paperProjectKB?.selectedIds($('linked').dataset.project).length)){$('notice').textContent='请选择待润色的原稿，或勾选资料库/项目知识库中的稿件。';return}if($('external').checked)a.scanMax=1;if(!a.lines.trim()){$('preview').textContent='填入题目后，这里会显示文种和输出格式。';workflow.filter(k=>k!=='external_scan'||$('external').checked).forEach(k=>node($('steps'),'div',nodeCatalog[k][0]));return}try{const p=await rpc('plan',a);if(n!==revision)return;if(a.graph)board.plan(p);jobs=p.jobs;for(const j of jobs){const e=node($('preview'),'div',j.id+'　'+j.title);node(e,'small',j.type+' · '+j.format+' '+j.requirement+(j.benchmark?(j.research==='local'?' · 附件对标':' · 联网查学位论文全文'):''));node(e,'small',j.route.map(k=>a.graph?p.steps.find(s=>s.id===k)?.name:k==='benchmark'?'学位论文对标':nodeCatalog[k][0]).join(' → '))}p.steps.filter(k=>k.state!=='skipped').forEach(k=>node($('steps'),'div',k.key==='external_scan'?'外部检测 · 需本批授权':k.name));valid=true}catch(e){if(n===revision)$('notice').textContent=e.message}controls()}
const labels={queued:'已排队',running:'执行中',completed:'已结束，请复核',succeeded:'已结束，请复核',failed:'执行失败',cancelled:'已取消',canceled:'已取消'};
function draw(){const box=$('runs');box.textContent=runs.length?'':'还没有批次';for(const r of runs){const d=node(box,'div','');node(d,'span',r.name);node(d,'small',labels[r.status]||r.status);if(r.graphId)node(d,'button','查看节点').onclick=()=>board.show(r);if(r.taskId)node(d,'button','打开任务').onclick=()=>rpc('open',{taskId:r.taskId}).catch(e=>$('notice').textContent=e.message)}}
async function save(){const res=await fetch('/kv',{method:'PUT',body:JSON.stringify({runs,workflows,savedName})});if(!res.ok)throw Error('批次记录未保存，请在 Cindy 任务列表核对')}
async function refresh(){board.refreshGraphs();for(const r of runs){if(!r.runId||!['queued','running','pending','accepted','created'].includes(r.status))continue;try{r.status=(await rpc('status',{runId:r.runId})).status}catch(e){$('notice').textContent=e.message;break}}draw()}
$('external').onchange=()=>{$('consent').hidden=!$('external').checked;if(!board.on&&$('external').checked&&!workflow.includes('external_scan'))addFlow('external_scan');else preview()};
$('maximum').oninput=()=>{$('authorize').checked=false;controls()};$('authorize').onchange=controls;
$('start').onclick=async()=>{if(!valid||busy||used||$('start').disabled)return;busy=true;controls();const id=uid(),r={name:(board.on?board.name():$('wfPick').value)+' · '+jobs[0].title.slice(0,38)+' · '+jobs.length+' 项',id,status:'待确认'};runs.unshift(r);runs=runs.slice(0,40);draw();try{const linkedProject=$('linked').dataset.project;let projectFiles=[];if(linkedProject&&window.paperProjectKB){const metas=(JSON.parse(localStorage.getItem('research')||'{}').kbFiles||[]).filter(x=>x.project===linkedProject);projectFiles=await window.paperProjectKB.filesForProject(linkedProject,metas)}const files=await shelf.files([...Array.from($('files').files),...projectFiles]);await save();used=true;const result=await rpc('start',{...data(),files,aiId:board.draft},id);if(result.graphId){r.graph=data().graph;r.graphId=result.graphId}if(result.runId||result.graphId){shelf.clear();$('files').value='';batchFileCats.clear();renderAttached();board.persist()}Object.assign(r,result);if(r.graphId)board.watch(r);$('notice').textContent=result.error||(r.graphId?'已启动，请在画布下方查看节点进度。':'已提交，打开任务可查看文件和进度。');await save()}catch(e){$('notice').textContent=e.message;r.status='请核实提交结果'}finally{busy=false;$('authorize').checked=false;controls();draw()}};
$('importer').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(f.size>100000)return $('notice').textContent='清单过大，请分批';$('lines').value=await f.text();preview()};
const batchFileCats=new Map();
function fKey(f){return f.name+'|'+f.size+'|'+(f.lastModified||0)}
function getBatchCat(f){
 const k=fKey(f);
 if(!batchFileCats.has(k)){
  const preset=$('batchFileCat')?.value;
  const auto=window.paperFiles?window.paperFiles.classify(f.name).category:'其他资料';
  batchFileCats.set(k,preset&&preset!=='auto'?preset:window.paperFiles?window.paperFiles.normalize(auto):'其他资料');
 }
 return batchFileCats.get(k);
}
function addBatchFiles(fileList){
 const incoming=Array.from(fileList||[]);if(!incoming.length)return;
 const existing=Array.from($('files').files||[]);
 const dt=new DataTransfer();
 const seen=new Set();
 for(const f of existing){dt.items.add(f);seen.add(f.name+'|'+f.size)}
 const preset=$('batchFileCat')?.value;
 for(const f of incoming){
  if(seen.has(f.name+'|'+f.size))continue;
  seen.add(f.name+'|'+f.size);
  dt.items.add(f);
  const auto=window.paperFiles?window.paperFiles.classify(f.name).category:'其他资料';
  batchFileCats.set(fKey(f),preset&&preset!=='auto'?preset:window.paperFiles?window.paperFiles.normalize(auto):'其他资料');
 }
 $('files').files=dt.files;renderAttached();preview();
}
function removeBatchFile(target){
 const dt=new DataTransfer();
 for(const f of Array.from($('files').files||[]))if(f!==target)dt.items.add(f);
 batchFileCats.delete(fKey(target));
 $('files').files=dt.files;renderAttached();preview();
}
function renderAttached(){
 const box=$('attached');box.replaceChildren();
 const list=Array.from($('files').files||[]);
 if(!list.length)return;
 const pf=window.paperFiles;
 const groups=pf?pf.groupOrder(list,f=>getBatchCat(f)):[{category:'本批文件',items:list}];
 for(const g of groups){
  const wrap=node(box,'div','');wrap.className='fm-group';
  const head=node(wrap,'div','');head.className='fm-group-head';
  node(head,'span',g.category);node(head,'span',g.items.length+' 份');
  for(const f of g.items){
   const row=node(wrap,'div','');row.className='fm-item';
   const info=node(row,'div','');info.className='fm-item-name';
   node(info,'b',f.name);
   node(info,'small',f.size>=1024*1024?(f.size/1024/1024).toFixed(1)+' MB':Math.max(1,Math.ceil(f.size/1024))+' KB');
   if(pf){
    const sel=node(row,'select','');sel.className='fm-cat';sel.setAttribute('aria-label',f.name+'分类');
    for(const k of pf.KEYS)sel.add(new Option(k,k));
    sel.value=getBatchCat(f);
    sel.onchange=()=>{batchFileCats.set(fKey(f),sel.value);renderAttached();preview()};
   }
   const del=node(row,'button','×');del.type='button';del.className='fm-del';del.title='移除 '+f.name;
   del.onclick=()=>removeBatchFile(f);
  }
 }
}
function collectFileManifest(){
 const out=[];
 for(const f of Array.from($('files').files||[]))out.push({name:f.name,category:getBatchCat(f)});
 if(window.paperShelf?.selectedManifest)for(const m of window.paperShelf.selectedManifest())out.push(m);
 const lp=$('linked')?.dataset?.project;
 if(lp&&window.paperProjectKB){
  const ids=new Set(window.paperProjectKB.selectedIds(lp));
  if(ids.size){
   const metas=(JSON.parse(localStorage.getItem('research')||'{}').kbFiles||[]).filter(x=>x.project===lp&&ids.has(x.id));
   for(const m of metas)out.push({name:m.name,category:window.paperFiles?window.paperFiles.normalize(m.category):m.category||'其他资料'});
  }
 }
 return out;
}
window.renderAttached=renderAttached;
$('sample').onclick=()=>{$('lines').value='校园图书借阅服务优化 | 开题报告 | Word+PPT | 8 页开题演示\n图书馆志愿服务 | 实践计划书 | Word | 列出时间安排';preview()};
$('files').onchange=()=>{renderAttached();preview()};
const bdz=$('batchDropZone');
if(bdz){
 bdz.ondragover=e=>{e.preventDefault();if(!busy)bdz.classList.add('dragover')};
 bdz.ondragleave=()=>bdz.classList.remove('dragover');
 bdz.ondrop=e=>{e.preventDefault();bdz.classList.remove('dragover');if(!busy&&e.dataTransfer?.files?.length)addBatchFiles(e.dataTransfer.files)};
}
$('lines').ondragover=e=>{if(e.dataTransfer?.types?.includes('Files'))e.preventDefault()};
$('lines').ondrop=async e=>{
 const f=e.dataTransfer?.files?.[0];if(!f||busy)return;
 e.preventDefault();
 if(/\.(txt|tsv)$/i.test(f.name)&&f.size<=100000){$('lines').value=await f.text();preview()}
 else addBatchFiles(e.dataTransfer.files);
};
$('refresh').onclick=refresh;
async function init(){scanStatus();const res=await fetch('/kv');if(!res.ok)throw Error('无法读取批次记录');const saved=await res.json();runs=saved.runs||[];for(const [n,v] of Object.entries(saved.workflows||{})){const f=Array.isArray(v)?{nodes:v}:v;if(Array.isArray(f?.nodes)&&f.nodes.every(k=>keys.includes(k)))workflows[n]=f}savedName=saved.savedName||'';draw();const list=await rpc('catalog');let total=0;for(const g of list){const o=node($('kind'),'optgroup','');o.label=g.group;node($('library'),'b',g.group);for(const t of g.types){total++;node(o,'option',t);node($('library'),'button',t).onclick=()=>{if(!busy){$('kind').value=t;preview();$('lines').focus()}}}}$('count').textContent='文种库 · '+total+' 种，点击文种设为默认';loadFlow(workflows[savedName]?savedName:Object.keys(presets)[0]);for(const id of ['lines','kind','format','research','benchmark','req'])$(id).oninput=preview;if(!$('lines').value&&!board.on)$('free').click();else await preview();refresh();setInterval(()=>{if(!document.hidden&&!busy)refresh()},12000)}init().catch(e=>$('notice').textContent=e.message);
