const board=(()=>{
const boardFields={"benchmark": [["学位层次", "本科优先", "硕士优先", "不限层次"], ["对照重点", "章节结构", "研究方法", "变量与指标", "逐章对照"]], "source_research": [["候选文献目标篇数", 1, 200], ["发表时间", "近三年", "近五年", "近十年", "不限年份"], ["来源偏好", "中文优先", "中英文兼顾", "英文优先"], ["检索关键词"]], "evidence": [["引用格式", "GB/T 7714 顺序编码制", "GB/T 7714 著者出版年制", "APA 7", "IEEE"], ["核对重点", "逐条定位页码", "逐条核对 DOI 或链接", "论点与来源逐项对应"]], "outline": [["一级章节数", 1, 30], ["提纲深度", "一级标题", "二级标题", "三级标题"], ["核心研究问题"]], "chapter_writing": [["目标字数（每题）", 100, 200000], ["写作章节"], ["写作方式", "按提纲分章", "仅补充指定章节", "依据上游草稿修订"]], "slides": [["目标页数（每题）", 1, 150], ["演讲时长（分钟）", 1, 240], ["展示场景", "开题答辩", "毕业答辩", "学术汇报", "竞赛路演"], ["讲稿形式", "逐页演讲备注", "独立讲稿", "逐页备注并附问答"]], "humanizer": [["修改幅度", "仅校对错字与语病", "调整句式和段落衔接", "重组段落并保留论证"], ["保留术语"]], "render": [["排版依据", "优先采用学校模板", "按上游定稿样式", "按指定格式规范"], ["模板文件名"], ["字体与版式要求"]], "audit": [["复核重点", "逐页版面", "引用与参考文献", "图表及编号", "数据与单位一致性"], ["附加检查清单"]], "local_scan": [["报告粒度", "按章节汇总", "逐段定位并列出来源", "按文档汇总"], ["重点比对范围"]], "external_scan": [["报告整理", "按题目分别整理", "汇总并保留原报告"], ["报告备注"]], "custom": [["处理目标"], ["执行方法"], ["结果形式", "文档", "表格", "结构化 JSON", "Markdown 清单"]], "charts": [["图表类型", "柱状图", "折线图", "散点图", "箱线图", "三线表", "按数据选择"], ["图表数量", 1, 50], ["数据列及单位"]], "review": [["复核视角", "导师审阅", "答辩委员", "方法与数据", "审稿人"], ["意见形式", "按章节列出", "按问题严重度排列", "逐项给出修改建议"]], "delivery": [["整理方式", "按题号分目录", "按题号附文件索引", "按题号并另附压缩包"], ["文件命名规则"]]};

 const types={...Object.fromEntries(Object.entries(nodeCatalog).map(([k,v])=>[k,v[0]])),benchmark:'学位论文对标',custom:'自定义步骤',charts:'图表分析',review:'内容复核',delivery:'整理交付'};
 const vp=$('viewport'),world=$('world'),cards=$('cards'),svg=$('wires');let graph,selected,link,z=1,x=20,y=20,drag,history=[],enabled=false,cache={},timer;
 const statuses={waiting:'等待',starting:'创建中',dispatching:'提交中',queued:'排队',running:'执行中',done:'完成',skipped:'跳过',blocked:'等待上游修复',failed:'失败',uncertain:'待核实',reconciling:'核对中',paused:'已暂停',completed:'已完成'};
 const find=id=>graph.nodes.find(n=>n.id===id),newId=()=>'n'+uid().slice(0,8);
function productionGraph(limit=2){
 const stages=[['benchmark'],['source_research'],['evidence'],['outline'],['chapter_writing','slides'],['humanizer'],['render'],['audit'],['local_scan'],['external_scan'],['delivery']];
 const names={benchmark:'学位论文对标',source_research:'文献调研',evidence:'核对引用',outline:'章节提纲',chapter_writing:'正文写作',slides:'演示与讲稿',humanizer:'去 AI 味与润色',render:'排版导出',audit:'文件验收',local_scan:'本地比对',external_scan:'外部查重与 AIGC',delivery:'整理交付'};
 const nodes=[],edges=[];let i=0;
 for(const group of stages)for(const kind of group){const config=kind==='external_scan'?{files:'none'}:{};nodes.push({id:kind,kind,title:names[kind],config,note:'',x:(i%3)*220,y:Math.floor(i/3)*140});i++}
 function chain(...path){path.slice(1).forEach((k,j)=>edges.push([path[j],k]))}
 chain('benchmark','source_research','evidence','outline','chapter_writing','humanizer','render','audit','local_scan','external_scan','delivery');chain('outline','slides','render');
 return {nodes,edges,limit,production:true}
}

 let focusJob='',monitor=false;
 function go(el){el.scrollIntoView({block:'start',behavior:'instant'})}
 function setAdvanced(on){$('advanced').hidden=!on;$('overview').hidden=on;if(on){fit();go($('advanced'))}else{if($('board').classList.contains('expanded'))$('expand').click();overview();go($('board'))}}
 $('editFlow').onclick=()=>setAdvanced(true);$('backOverview').onclick=()=>setAdvanced(false);
 $('toolsToggle').onclick=()=>{const d=$('extras');d.hidden=!d.hidden;$('toolsToggle').setAttribute('aria-expanded',String(!d.hidden))};
 $('toList').onclick=()=>{$('lines').focus({preventScroll:true});go($('lines').parentElement)};
 $('toLaunch').onclick=()=>{$('start').scrollIntoView({block:'center'})};
 $('jobFilter').onchange=()=>{focusJob='';overview()};
 const failStates=['failed','blocked','uncertain'],workingStates=['starting','queued','running','dispatching','reconciling'];
 function overview(){
  if(!enabled||!graph||!ready)return;
  const run=views.get(recent),p=lastPlan,rows=run?.jobs||p?.jobs||[],byId=new Map((run?.nodes||[]).map(n=>[n.id,n]));
  const steps=run?.nodes||p?.steps||graph.nodes.map(n=>({...n,name:n.title,deps:graph.edges.filter(e=>e[1]===n.id).map(e=>e[0]),state:n.config?.enabled===false||n.kind==='external_scan'&&!$('external').checked?'skipped':'draft'}));
  const active=steps.filter(n=>n.state!=='skipped'),skips=steps.filter(n=>n.state==='skipped');
  const plans=new Map(steps.map(n=>[n.id,n]));const done=active.filter(n=>n.state==='done').length;
  const issues=active.filter(n=>failStates.includes(n.state)),problem=issues.find(n=>n.error)||issues[0];
  const total=rows.length||$('lines').value.split(String.fromCharCode(10)).filter(x=>x.trim()).length;
  $('batchName').textContent=$('gName').value.trim()||currentPage()?.label||'新批次';$('phase').textContent=run?statuses[run.status]||run.status:recent?'读取进度中':!total?'待填题目':p?'待启动':'草稿';
  $('totals').textContent=run?total+' 题 · 已完成 '+done+' / '+active.length+' 步 · '+issues.length+' 步需处理':p?total+' 题 · '+active.length+' 个任务 · 最多 '+p.limit+' 路并发':total?total+' 题 · 正在核对批次':'每行一个题目，可从 Excel 直接粘贴。';
  const warn=problem?problem.name+' · '+(statuses[problem.error]||problem.error||statuses[problem.state]):run?'':$('notice').textContent||($('external').checked&&!$('authorize').checked?'已选择外部送检，启动前需要本批授权。':'');$('attention').hidden=!warn;$('attention').textContent=warn;
  $('toList').textContent=run?'查看清单':total?'编辑清单':'填写题目';$('toLaunch').hidden=!total||!!recent;$('jobFilter').hidden=!run;$('scanJump').hidden=!graph.nodes.some(n=>n.kind==='external_scan');
  const list=$('jobList'),scroll=list.scrollTop;list.replaceChildren();if(!rows.some(j=>j.id===focusJob))focusJob='';
  if(!rows.length){node(list,'p',total?'核对题目清单后显示逐题计划。':'填写题目或让 AI 创建批次，系统会按每题的交付格式自动分配步骤。');node(list,'button','查看示例批次').onclick=()=>openPage(productionGraph(),'示例 · 论文与答辩',{lines:['库存周转分析 | 课程论文 | Word','门店补货优化 | 毕业论文 | Word+PPT','实习汇报 | 汇报PPT | PPT'].join(String.fromCharCode(10))})}
  for(const j of rows){const track=j.route.map(id=>byId.get(id)).filter(Boolean),err=track.find(n=>failStates.includes(n.state)),running=track.filter(n=>workingStates.includes(n.state)),complete=track.length&&track.every(n=>n.state==='done'),state=err?'issue':complete?'done':running.length?'active':'waiting';if(run&&$('jobFilter').value!=='all'&&$('jobFilter').value!==state)continue;
   const button=node(list,'button','');button.className='jobItem';button.dataset.state=state;button.setAttribute('aria-pressed',String(focusJob===j.id));node(button,'span',j.id);const content=node(button,'div','');node(content,'b',j.title);node(content,'small',j.format+' · '+(err?'需处理 · '+err.name:complete?'流程完成':running.length?running.map(x=>x.name).join('、'):j.route.length+' 步'));button.onclick=()=>{focusJob=focusJob===j.id?'':j.id;overview()}
  }
  if(!list.childElementCount)node(list,'small','没有符合条件的题目');list.scrollTop=scroll;const job=rows.find(j=>j.id===focusJob);$('selectionInfo').textContent=job?'正在查看第 '+job.id+' 题，点击该题返回全部。':rows.length?'点击题目可单独查看它的流程。':'';
  const depth=new Map();for(let k=0;k<steps.length;k++)for(const n of steps)depth.set(n.id,Math.max(0,...(n.deps||[]).map(id=>(depth.get(id)||0)+(plans.get(id)?.state==='skipped'?0:1))));
  const lanes=$('lanes');lanes.replaceChildren();const visible=active.filter(n=>(!job||job.route.includes(n.id))&&(rows.length||run||!graph.production||!['benchmark','source_research','evidence','outline','chapter_writing','slides','humanizer','render','audit','local_scan','external_scan','delivery'].includes(n.kind)));if(!rows.length&&!run&&graph.production){for(const [number,title,desc] of [['01','整理资料','按题目调研、核对来源与提纲'],['02','分配制作任务','按需写正文、润色或制作演示'],['03','验收与交付','核对文件、比对正文，按题号整理']]){const row=node(lanes,'div','');row.className='lane';node(row,'span',number);const item=node(row,'div','');node(item,'b',title);node(item,'small',desc)}}const levels=[...new Set(visible.map(n=>depth.get(n.id)))].sort((a,b)=>a-b);
  if(!lanes.childElementCount&&!visible.length)node(lanes,'p','暂无可执行步骤。可以从「更多操作」选用流程。');
  levels.forEach((d,i)=>{const group=visible.filter(n=>depth.get(n.id)===d),row=node(lanes,'div','');row.className='lane';node(row,'span',String(i+1).padStart(2,'0'));const cells=node(row,'div','');if(group.length>1)node(cells,'small',graph.limit>1?'可并行':'同层依次执行');for(const n of group){const el=node(cells,'details','');el.dataset.state=n.state;el.dataset.step=n.id;el.open=opened.has(n.id);el.ontoggle=()=>{if(el.isConnected)el.open?opened.add(n.id):opened.delete(n.id)};const h=node(el,'summary','');node(h,'b',n.name);node(h,'small',run?statuses[n.state]:n.items?n.items.length+' 题':'待分配');const dep=(n.deps||[]).map(id=>plans.get(id)?.name).filter(Boolean);node(el,'small',dep.length?'等待上游 · '+dep.join('、'):'从本批材料开始');if(n.items)node(el,'small','题号 '+n.items.join('、'));if(n.note)node(el,'p',n.note);for(const [k,v] of Object.entries(n.params||{}))node(el,'small',k+' · '+v);if(n.error||n.summary||n.preview)node(el,'p',n.error||n.summary||n.preview);if(n.taskId)node(el,'button','打开任务').onclick=()=>rpc('open',{taskId:n.taskId}).catch(e=>hint(e.message));if(!run&&find(n.id))node(el,'button','调整此步骤').onclick=()=>{tab='basic';choose(n.id);setAdvanced(true);go($('configPanel'))}}});
  const omitted=$('omitted');omitted.hidden=!skips.length||!rows.length;omitted.firstElementChild.textContent='已跳过 '+skips.length+' 步';omitted.lastElementChild.textContent=skips.map(n=>n.name+'（'+(n.config?.enabled===false?'停用':n.kind==='external_scan'?'未授权或无适用文稿':'不适用')+'）').join('、');
 }
 const opened=new Set();
 let aiItems=[];
 const agentRuns=new Map();
 async function inbox(){try{
  const old=aiItems[0]?.id;aiItems=await rpc('aiList');const prev=$('aiDrafts').value;$('inbox').hidden=!aiItems.length;
  $('aiDrafts').replaceChildren(...aiItems.map(t=>new Option(t.name+' · '+t.count+' 题'+(t.runId?' · 已启动':''),t.id)));
  if(old===aiItems[0]?.id&&aiItems.some(t=>t.id===prev))$('aiDrafts').value=prev;
  for(const d of aiItems){if(!d.runId)continue;
   const page=pages.find(t=>t.aiId===d.id);if(page){page.recent=d.runId;if(page===currentPage()){recent=d.runId;controls();overview()}}
   if(!runs.some(r=>r.graphId===d.runId)&&!agentRuns.has(d.runId)){
    const src=await rpc('aiRead',{draftId:d.id});const r={graphId:d.runId,graph:src.graph,name:d.name,status:'running'};agentRuns.set(d.runId,r);poll(r)
   }
  }
 }catch(e){$('inbox').hidden=true}}
 $('openDraft').onclick=async()=>{if(busy)return;try{const d=await rpc('aiRead',{draftId:$('aiDrafts').value});if(busy)return;const t=pages.find(p=>p.aiId===d.id);if(t){switchPage(t.id);if(d.runId){recent=d.runId;persist();overview()}return}openPage(d.graph,d.name,{aiId:d.id,lines:d.lines,req:d.requirements,kind:d.type,format:d.format,research:d.research,benchmark:d.benchmark,recent:d.runId});if(d.runId)poll({graphId:d.runId,name:d.name})}catch(e){$('attention').hidden=false;$('attention').textContent=e.message}};
 channel.addEventListener('message',e=>{if(e.data?.op==='draft-change')inbox()});
 new MutationObserver(()=>{if(enabled)overview()}).observe($('notice'),{childList:true,subtree:true,characterData:true});
 $('authorize').addEventListener('change',overview);

 const pages=[],draftKey='paperos.boards.v1';let pageId,seq=0,ready=false;
 const currentPage=()=>pages.find(t=>t.id===pageId);
 function capture(){
  const t=currentPage();if(!ready||!t||!graph||!enabled)return;
  Object.assign(t,{graph,selected,tab,x,y,z,history,future,recent,name:$('gName').value,pick:$('gPick').value,lines:$('lines').value,req:$('req').value,kind:$('kind').value,format:$('format').value,research:$('research').value,benchmark:$('benchmark').checked,project:$('linked').dataset.project,projectText:$('linkedTitle').textContent,files:Array.from($('files').files),books:shelf.selection()});
 }
 function persist(){if(!ready||!enabled)return;capture();try{
  localStorage.setItem(draftKey,JSON.stringify({pageId,seq,pages:pages.map(({history,future,files,books,...t})=>({...t,missing:t.missing||!!(files?.length||books?.length)}))}));$('draftState').textContent=currentPage()?.missing?'请重新选择附件和资料库文件':'草稿已存本机';
 }catch{$('draftState').textContent='存储空间不足，请手动保存流程'}}
 function tabs(){const bar=$('canvasTabs');bar.replaceChildren();for(const t of pages){const btn=node(bar,'button',t.name.trim()||t.label);btn.setAttribute('aria-pressed',t.id===pageId);btn.title=btn.textContent;btn.onclick=()=>switchPage(t.id);if(t.id===pageId)requestAnimationFrame(()=>{bar.scrollLeft=Math.max(0,btn.offsetLeft-bar.offsetLeft-bar.clientWidth/2+btn.offsetWidth/2)})} $('closeCanvas').disabled=pages.length<2;$('closeCanvas').textContent='关闭当前'}
 function activate(t){if($('board').classList.contains('expanded'))$('expand').click();focusJob='';opened.clear();$('jobFilter').value='all';$('extras').hidden=true;$('toolsToggle').setAttribute('aria-expanded',false);$('advanced').hidden=true;$('overview').hidden=false;clearTimeout(timer);pageId=t.id;revision++;drag=link=null;lastEdit=null;lastPlan=null;graph=t.graph;selected=t.selected;tab=t.tab||'basic';history=t.history||[];future=t.future||[];recent=t.recent||null;
  for(const k of ['lines','req','kind','format','research']){if(['kind','format'].includes(k)&&t[k]&&![...$(k).options].some(o=>o.value===t[k]))$(k).add(new Option(t[k],t[k]));$(k).value=t[k]}$('benchmark').checked=t.benchmark;$('linked').hidden=!t.project;$('linkedTitle').textContent=t.projectText||'';if(t.project)$('linked').dataset.project=t.project;else delete $('linked').dataset.project;
  $('gName').value=t.name;$('gPick').value=t.pick||'';$('authorize').checked=$('external').checked=false;$('consent').hidden=true;$('maximum').value=1;
  const dt=new DataTransfer();for(const f of t.files||[])dt.items.add(f);$('files').files=dt.files;if(window.renderAttached)window.renderAttached();else $('attached').textContent=Array.from(dt.files,f=>f.name).join('、');shelf.restore(t.books||[]);$('missingFiles').hidden=!t.missing;
  $('gReport').hidden=true;$('configPanel').scrollTop=0;paint();if(t.z){x=t.x;y=t.y;z=t.z;position()}else fit();tabs();preview();persist()
 }
 function switchPage(id){if(busy||id===pageId)return;capture();activate(pages.find(t=>t.id===id))}
 function fresh(g,name='',opts={}){return {id:uid(),label:'批次 '+(++seq),name,graph:g,kind:'课程论文',format:'Word',research:'standard',benchmark:true,req:'',lines:'',...opts}}
 function openPage(g,name,opts){if(busy)return;capture();const t=fresh(g,name,opts);pages.push(t);activate(t)}
 function initPages(){if(ready)return false;ready=true;
  try{const saved=JSON.parse(localStorage.getItem(draftKey));if(saved?.pages?.length&&saved.pages.every(t=>Array.isArray(t.graph?.nodes)&&Array.isArray(t.graph?.edges))&&!$('lines').value&&!$('req').value&&!$('files').files.length&&!shelf.selection().length&&!$('linked').dataset.project){seq=saved.seq;pages.push(...saved.pages);activate(currentPageBy(saved.pageId));return true}
   if(saved?.pages?.length){seq=saved.seq;pages.push(...saved.pages)}
  }catch{}const t=fresh(productionGraph(),'新批次');pages.push(t);pageId=t.id;graph=t.graph;paint();fit();capture();tabs();persist();return false}
 function currentPageBy(id){return pages.find(p=>p.id===id)||pages[0]}
 $('addCanvas').onclick=()=>openPage(productionGraph(),'');
 $('copyCanvas').onclick=()=>openPage(structuredClone(graph),($('gName').value.trim()||currentPage().label).slice(0,28)+' 副本',{kind:$('kind').value,format:$('format').value,benchmark:$('benchmark').checked,research:$('research').value});
 $('closeCanvas').onclick=()=>{if(busy||pages.length<2)return;const b=$('closeCanvas');if(b.textContent!=='确认关闭'){b.textContent='确认关闭';setTimeout(()=>b.textContent='关闭当前',4000);return}const i=pages.indexOf(currentPage());pages.splice(i,1);activate(pages[Math.max(0,i-1)])};
 $('gName').addEventListener('input',()=>{overview();capture();tabs();persist()});
 $('fileAck').onclick=()=>{currentPage().missing=false;$('missingFiles').hidden=true;persist();preview()};
 window.addEventListener('pagehide',persist);
 const qualityKinds=['humanizer','render','audit','local_scan','external_scan','delivery'];
 function quality(full){const kinds=full?['benchmark','source_research','evidence','outline','chapter_writing',...qualityKinds]:qualityKinds;
  const nodes=kinds.map((kind,i)=>({id:'q'+i,kind,title:types[kind],x:0,y:0,note:kind==='humanizer'?(full?'以上游分章草稿为准。':'从本批所附已写好的稿件提取原文，无法识别题目对应的正文时停止并说明。'):'',config:kind==='humanizer'?{p0:'调整句式和段落衔接',criteria:'核对修订前后数据、引文、专业术语和结论，附修改摘要。'}:kind==='external_scan'?{files:'none'}:{}}));
  const edges=nodes.slice(1).map((n,i)=>[nodes[i].id,n.id]);openPage({limit:1,nodes,edges,needsDraft:!full},full?'毕业论文全流程':'已有稿件润色与检测',{kind:full?'毕业论文':'课程论文',benchmark:full,research:full?'standard':'local'});$('arrange').click();clearTimeout(timer);preview();history=[];$('undo').disabled=true;choose(nodes.find(n=>n.kind==='humanizer').id);persist()
 }
 $('qualityFlow').onclick=()=>quality(false);$('fullFlow').onclick=()=>quality(true);
 function qualityInfo(){if(!graph||!enabled)return;const has=k=>graph.nodes.some(n=>n.kind===k&&n.config?.enabled!==false);$('chainState').textContent=[has('humanizer')?'去 AI 味':'',has('local_scan')?'本地比对':'',has('external_scan')?($('external').checked?'查重与 AIGC · 需本批授权':'查重与 AIGC · 未开启'):''].filter(Boolean).join('  /  ');$('scanJump').hidden=!has('external_scan');$('localHint').textContent=has('local_scan')?'本地比对仅覆盖本批稿件和指定资料。':'当前画布未启用本地比对。'}
 $('scanJump').onclick=()=>{if($('board').classList.contains('expanded'))$('expand').click();$('external').scrollIntoView({block:'center'});$('external').focus({preventScroll:true})};

 function example(){const small=vp.clientWidth<680;return {limit:2,nodes:['evidence','outline','chapter_writing','slides','render','audit','delivery'].map((kind,i)=>({id:'n'+i,kind,title:types[kind],note:'',x:small?[0,200,20,220,20,220,420][i]:[0,202,404,404,606,808,1010][i],y:small?[0,0,142,142,284,284,284][i]:[70,70,0,142,70,70,70][i]})),edges:[[0,1],[1,2],[1,3],[2,4],[3,4],[4,5],[5,6]].map(e=>e.map(i=>'n'+i))}}
 function snapshot(){future=[];$("redo").disabled=true;recent=null;badges();history.push(structuredClone(graph));if(history.length>40)history.shift()}
 function changed(){if(currentPage())delete currentPage().aiId;overview();persist();qualityInfo();revision++;lastPlan=null;$("gReport").hidden=true;if(enabled){$('authorize').checked=false;valid=false;controls();clearTimeout(timer);timer=setTimeout(()=>{if(enabled)preview()},100)}}
 function position(){world.style.transform='translate('+x+'px,'+y+'px) scale('+z+')';$('scale').textContent=Math.round(z*100)+'%';vp.style.backgroundPosition=x+'px '+y+'px'}
 function zoom(v,px=vp.clientWidth/2,py=vp.clientHeight/2){const next=Math.min(2,Math.max(.12,v));x=px-(px-x)*next/z;y=py-(py-y)*next/z;z=next;position()}
 function fit(){if(!vp.clientWidth||!vp.clientHeight)return;const ns=graph.nodes;if(!ns.length){x=y=20;z=1;return position()}const xs=ns.map(n=>n.x),ys=ns.map(n=>n.y),l=Math.min(...xs),t=Math.min(...ys),w=Math.max(...xs)-l+154,h=Math.max(...ys)-t+84;z=Math.max(.12,Math.min(1.1,(vp.clientWidth-38)/w,(vp.clientHeight-42)/h));x=(vp.clientWidth-w*z)/2-l*z;y=(vp.clientHeight-h*z)/2-t*z;position()}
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
  let future=[],tab='basic',lastEdit=null,lastPlan;
 function choose(id){selected=id||null;link=null;paint()}
 function showTab(key){tab=key;for(const b of $('gEdit').querySelectorAll('[data-view]')){const open=b.dataset.view===key;b.setAttribute('aria-pressed',open);$(b.dataset.view).hidden=!open}}
 for(const b of $('gEdit').querySelectorAll('[data-view]'))b.onclick=()=>showTab(b.dataset.view);
 $('gNode').onchange=e=>{choose(e.target.value);const n=find(selected);if(n){z=Math.max(z,.8);x=vp.clientWidth/2-(n.x+77)*z;y=vp.clientHeight/2-(n.y+42)*z;position()}};
 function edit(el,key,prop=false){
  const apply=()=>{
   const n=find(selected);if(!n)return;
   if(lastEdit!==el||el.tagName==='SELECT'||el.type==='checkbox'){snapshot();lastEdit=el}
   if(prop)n[key]=el.value;else{n.config??={};const v=el.type==='checkbox'?el.checked:el.type==='number'&&el.validity.badInput?'无效数值':el.value;if(v==='')delete n.config[key];else n.config[key]=v}
   const card=cards.querySelector('.chosen');card.querySelector('b').textContent=n.title||'未命名';card.classList.toggle('off',n.config?.enabled===false);
   $('gNode').selectedOptions[0].textContent=label(n);if(key==='note')card.querySelector('small').textContent=n.note||types[n.kind];badges();$('undo').disabled=false;changed();
  };if(el.type==='checkbox'||el.tagName==='SELECT')el.onchange=apply;else el.oninput=apply;el.onblur=()=>lastEdit=null;
 }
 const label=n=>(graph.nodes.indexOf(n)+1)+' · '+(n.title||'未命名')+(n.config?.enabled===false?'（停用）':'');
 function panel(n){
  lastEdit=null;$('gNode').replaceChildren(new Option('选择节点',''),...graph.nodes.map(k=>new Option(label(k),k.id)));$('gNode').value=n?.id||'';
  $('gEmpty').hidden=!!n;$('gCopy').disabled=!n||graph.nodes.length>=32||['benchmark','external_scan'].includes(n?.kind);$('redo').disabled=!future.length;
  if(!n)return;const c=n.config||{};showTab(tab);$('typeName').textContent=types[n.kind];$('gEnabled').checked=c.enabled!==false;
  $('gTitle').value=n.title;$('gNote').value=n.note;$('gFields').replaceChildren();
  $('nodeTip').textContent=n.kind==='external_scan'?'仍需在本批单独授权，节点设置不授予上传或付费权限。':'留空时沿用批次要求。参数会写入该节点的任务说明。';
  boardFields[n.kind].forEach(([title,...opts],i)=>{const key='p'+i,l=node($('gFields'),'label',title),num=typeof opts[0]==='number',el=document.createElement(!num&&opts.length?'select':'input');el.id='param'+i;l.append(el);
   if(num){el.type='number';el.min=opts[0];el.max=opts[1];el.placeholder=opts.join(' – ')}else if(opts.length){el.add(new Option('沿用批次要求',''));for(const v of opts)el.add(new Option(v,v))}else{el.maxLength=200;el.placeholder='选填'}el.value=c[key]??'';edit(el,key)
  });
  for(const k of ['scope','items','files','upstream','output','criteria']){const el=$(k==='files'?'fileMode':k);el.value=c[k]??(el.options?'all':'');edit(el,k)}
  edit($('gEnabled'),'enabled');edit($('gTitle'),'title',true);edit($('gNote'),'note',true);
  for(const [idx,id,pick,btn] of [[1,'inputs','fromNode','linkFrom'],[0,'outputs','toNode','linkTo']]){
   const box=$(id),menu=$(pick);box.replaceChildren();menu.replaceChildren();const used=new Set([n.id]);
   graph.edges.forEach((e,i)=>{if(e[idx]!==n.id)return;const k=find(e[1-idx]);used.add(k.id);const b=node(box,'button',label(k)+' ×');b.onclick=()=>unlink(i);b.title='断开与 '+k.title+' 的连接'});
   if(!box.childElementCount)node(box,'small','暂无连接');for(const k of graph.nodes)if(!used.has(k.id))menu.add(new Option(label(k),k.id));$(btn).disabled=!menu.length;$(btn).onclick=()=>{link=idx?menu.value:n.id;connect(idx?n.id:menu.value)}
  }
 }
 function restore(src,dst){if(!src.length)return;dst.push(structuredClone(graph));graph=src.pop();if(!find(selected))selected=null;link=recent=null;paint();changed()}
 $('redo').onclick=()=>restore(future,history);
 $('gReset').onclick=()=>{const n=find(selected);snapshot();n.config={};n.note='';n.title=types[n.kind];paint();changed()};
 $('gCopy').onclick=()=>{const n=find(selected);if(!n||graph.nodes.length>=32)return;if(['benchmark','external_scan'].includes(n.kind))return hint('每批只允许一个此类节点');snapshot();const copy=structuredClone(n);copy.id=newId();copy.title=n.title.slice(0,32)+' 副本';copy.y+=106;while(graph.nodes.some(k=>Math.abs(k.x-copy.x)<164&&Math.abs(k.y-copy.y)<94))copy.y+=106;graph.nodes.push(copy);choose(copy.id);fit();changed();hint('已复制参数，副本尚未连线')};
 $('arrange').onclick=()=>{if(!graph.nodes.length)return;snapshot();const level=new Map(graph.nodes.map(n=>[n.id,0])),rows=new Map();for(let i=0;i<graph.nodes.length;i++)for(const [a,b] of graph.edges)level.set(b,Math.max(level.get(b),level.get(a)+1));const cols=Math.max(2,Math.min(5,Math.floor(vp.clientWidth/180))),depth=Math.max(...level.values())+1;
 const counts=Array(depth).fill(0);for(const n of graph.nodes)counts[level.get(n.id)]++;
 let y0=0;for(let i=0;i<depth;i+=cols){const levels=counts.slice(i,i+cols),height=Math.max(...levels);
 for(const n of graph.nodes){const l=level.get(n.id);if(l<i||l>=i+cols)continue;const row=rows.get(l)||0;n.x=(l-i)*222;n.y=y0+(row+(height-counts[l])/2)*124;rows.set(l,row+1)}y0+=height*124+32}
 paint();fit();changed()};
 function report(p,error){lastPlan=p;const box=$('gReport');box.hidden=false;box.replaceChildren();if(error)return node(box,'span',error);if(!p)return node(box,'span','请先在下方题目清单填写至少一个题目，再检查流程。');
  const active=p.steps.filter(s=>s.items.length);node(box,'b',active.length+' 个任务 · '+(p.steps.length-active.length)+' 个跳过 · 最多 '+p.limit+' 路并发');
  for(const s of p.steps){const line=node(box,'button',s.name+' · '+(s.items.length?'题号 '+s.items.join('、'):s.config?.enabled===false?'已停用':'无匹配题目或未授权'));line.disabled=!find(s.id);line.onclick=()=>{choose(s.id);$('configPanel').scrollIntoView({block:'nearest'})};if(s.params&&Object.keys(s.params).length)node(box,'small',Object.entries(s.params).map(([k,v])=>k+'：'+v).join(' · '));if(!s.deps.length&&graph.nodes.length>1&&!graph.edges.some(e=>e.includes(s.id)))node(box,'small','独立节点，不等待其他任务')}
 }
 $('gCheck').onclick=async()=>{clearTimeout(timer);const rev=revision+1;await preview();if(rev!==revision)return;report(lastPlan,$('notice').textContent);$('gReport').scrollIntoView({block:'nearest'})};

 function paint(){cards.replaceChildren();$('gLimit').value=graph.limit;$('undo').disabled=!history.length;const n=find(selected);$('gEdit').hidden=!n;
  panel(n);
  for(const a of graph.nodes){const d=node(cards,'div','');d.className='gCard'+(a.id===selected?' chosen':'');d.dataset.id=a.id;d.classList.toggle('off',a.config?.enabled===false);d.tabIndex=0;d.setAttribute('aria-label','配置 '+a.title);d.onkeydown=e=>{if(e.target===d&&['Enter',' '].includes(e.key)){e.preventDefault();choose(a.id)}};d.style.left=a.x+'px';d.style.top=a.y+'px';const title=node(d,'b',a.title);node(d,'small',a.title===types[a.kind]?(a.note||('上游 '+graph.edges.filter(e=>e[1]===a.id).length+' · 下游 '+graph.edges.filter(e=>e[0]===a.id).length)):types[a.kind]);const badge=node(d,'small','');badge.className='badge';
   for(const side of ['in','out']){const p=node(d,'button',side==='out'?'›':'');p.className=side+(side==='out'&&link===a.id?' armed':'');p.title=(side==='out'?'从此连接 ':'接入 ')+a.title;p.onclick=()=>{if(side==='in')connect(a.id);else{link=link===a.id?null:a.id;paint()}}}
  }
  hint(link?'选择目标节点的左侧端口':graph.nodes.length+' 个节点 · '+graph.edges.length+' 条连线 · '+graph.limit+' 路并发');wires();position();badges()
 }
 vp.onpointerdown=e=>{if(e.target.closest('button,path')||e.button!==0)return;const id=e.target.closest('.gCard')?.dataset.id,n=find(id);drag={id,px:e.clientX,py:e.clientY,x:n?n.x:x,y:n?n.y:y};vp.setPointerCapture(e.pointerId)};
 vp.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.px,dy=e.clientY-drag.py;if(!drag.moved&&Math.hypot(dx,dy)<4)return;const n=find(drag.id);if(n){if(!drag.moved)snapshot();n.x=Math.round(drag.x+dx/z);n.y=Math.round(drag.y+dy/z);const el=cards.querySelector('[data-id="'+n.id+'"]');el.style.left=n.x+'px';el.style.top=n.y+'px';wires()}else{x=drag.x+dx;y=drag.y+dy;position()}drag.moved=true};
 vp.onpointerup=vp.onpointercancel=()=>{if(!drag)return;if(!drag.moved){selected=drag.id;link=null;if(selected)$('configPanel').scrollTop=0}drag=null;paint();persist()};vp.onwheel=e=>{e.preventDefault();const r=vp.getBoundingClientRect();zoom(z*Math.exp(-e.deltaY*.0015),e.clientX-r.left,e.clientY-r.top)};
 $('fit').onclick=fit;$('minus').onclick=()=>zoom(z/1.3);$('plus').onclick=()=>zoom(z*1.3);$('expand').onclick=()=>{const on=$('board').classList.toggle('expanded');$('expand').textContent=on?'收起':'展开';fit()};
 $('undo').onclick=()=>restore(history,future);
 for(const [k,v] of Object.entries(types))$('gType').add(new Option(v,k));
 $('gAdd').onclick=()=>{if(graph.nodes.length>=32)return hint('当前画布最多 32 个节点');snapshot();const kind=$('gType').value;tab='basic';$('configPanel').scrollTop=0;let left=Math.round((vp.clientWidth/2-x)/z-77),top=Math.round((vp.clientHeight/2-y)/z-42);while(graph.nodes.some(a=>Math.abs(a.x-left)<164&&Math.abs(a.y-top)<94))top+=108;selected=newId();graph.nodes.push({id:selected,kind,title:types[kind],note:'',x:left,y:top});link=null;if(z<.65)z=.85;x=vp.clientWidth/2-(left+77)*z;y=vp.clientHeight/2-(top+42)*z;paint();changed()};
 $('gDelete').onclick=()=>{snapshot();graph.nodes=graph.nodes.filter(n=>n.id!==selected);graph.edges=graph.edges.filter(e=>!e.includes(selected));selected=link=null;paint();changed()};
 $('gLimit').onchange=()=>{snapshot();graph.limit=Number($('gLimit').value);paint();changed()};
 function load(g,name=''){recent=null;graph=structuredClone(g);if(g.defaults){$('kind').value=g.defaults.type;$('format').value=g.defaults.format;$('research').value=g.defaults.research;$('benchmark').checked=g.defaults.benchmark!==false}selected=link=null;history=[];future=[];$('configPanel').scrollTop=0;tab='basic';$('gName').value=name;$('gPick').value=name;capture();tabs();$('external').checked=false;$('consent').hidden=true;paint();fit();changed()}
 function menu(){const m=$('gPick');m.replaceChildren(new Option('载入流程',''));for(const k of Object.keys(cache))m.add(new Option(k,k))}
 $('thesisGraph').onclick=()=>{
  const kinds=['benchmark','source_research','evidence','outline','chapter_writing','humanizer','render','audit','local_scan','delivery'];
  $('kind').value='毕业论文';$('format').value='Word';$('benchmark').checked=true;
  load({limit:2,nodes:kinds.map((kind,i)=>({id:'t'+i,kind,title:types[kind],note:'',x:(i%3)*220,y:Math.floor(i/3)*145})),edges:kinds.slice(1).map((_,i)=>['t'+i,'t'+(i+1)])},'毕业论文对标');
 };
 $('gPick').onchange=()=>{const name=$('gPick').value;if(name)load(cache[name],name)};$('newGraph').onclick=()=>{snapshot();graph={nodes:[],edges:[],limit:2};selected=link=null;paint();fit();changed()};$('exampleGraph').onclick=()=>load(example());
 $('gSave').onclick=async()=>{const name=$('gName').value.trim();if(!name||Object.hasOwn(Object.prototype,name))return hint('请填写流程名');const next={...cache,[name]:{...structuredClone(graph),defaults:{type:$('kind').value,format:$('format').value,research:$('research').value,benchmark:$('benchmark').checked}}};try{localStorage.setItem('paperos.graphs',JSON.stringify(next));cache=next;menu();$('gPick').value=name;hint('已保存到本机 · '+name)}catch{hint('本机保存失败，请检查存储空间')}};
 function toggle(on){if(on)inbox();if(!on){persist();clearTimeout(timer)}enabled=on;$('board').hidden=!on;document.querySelector('.wf').hidden=on;$('quick').setAttribute('aria-pressed',!on);$('free').setAttribute('aria-pressed',on);$('external').checked=false;$('consent').hidden=true;if(on){if(!graph&&initPages())return;fit();qualityInfo()}else $('localHint').textContent='本地比对仅覆盖本批稿件和指定资料。';preview()}
 $('free').onclick=()=>toggle(true);$('quick').onclick=()=>toggle(false);
 try{cache=JSON.parse(localStorage.getItem('paperos.graphs')||'{}')}catch{}menu();
 const views=new Map(),inflight=new Set();let recent;
 function badges(){overview();const v=views.get(recent);for(const d of cards.children){const n=v?.nodes.find(n=>n.id===d.dataset.id);d.dataset.state=n?.state||'';d.querySelector('.badge').textContent=n?statuses[n.state]:find(d.dataset.id)?.config?.enabled===false?'停用':Object.keys(find(d.dataset.id)?.config||{}).length||find(d.dataset.id)?.note?'已配置':'未执行'}}
 async function poll(r,op='tick',nodeId){if(inflight.has(r.graphId)&&op==='tick')return;inflight.add(r.graphId);try{const v=await rpc(op,{graphId:r.graphId,nodeId});views.set(r.graphId,v);r.status=v.status;r.problem='';badges();renderRuns();draw()}catch(e){r.problem=e.message;renderRuns()}finally{inflight.delete(r.graphId)}}
 function renderRuns(){const box=$('liveRuns');box.replaceChildren();for(const r of [...runs.filter(r=>r.graphId),...agentRuns.values()]){
  const v=views.get(r.graphId);if(!v&&!r.problem)continue;const el=node(box,'article','');el.className='live';node(el,'b',r.name);if(r.problem)node(el,'small',r.problem);if(!v)continue;
  const done=v.nodes.filter(n=>['done','skipped'].includes(n.state)).length;const row=node(el,'div','');row.className='row';node(row,'span',statuses[v.status]+' · '+done+'/'+v.nodes.length);
  if(v.status!=='completed'){node(row,'button',v.paused?'继续调度':'暂停调度').onclick=()=>poll(r,v.paused?'resume':'pause')}
  node(row,'button','看执行图').onclick=()=>{if(!enabled)toggle(true);const found=pages.find(t=>t.recent===r.graphId);if(found)switchPage(found.id);else openPage(structuredClone(r.graph),r.name.split(' · ')[0],{recent:r.graphId});recent=r.graphId;badges();$('board').scrollIntoView()};
  for(const item of v.receipts||[]){const txt=item.status==='reported'?'查重分值 '+item.plagiarism_score+' · AI 辅助占比 '+item.ai_assisted_percent+'%':({unknown:'回执不明，请核对账户，暂停送检',paused:'已暂停',limit_reached:'达到上限',not_configured:'未配置',review:'须复核',pending:'等待回执'}[item.status]||'未检测');node(el,'div','题号 '+item.id+' · '+txt).className='scanReceipt'}
  const progress=node(el,'progress','');progress.max=v.nodes.length;progress.value=done;
  for(const n of v.nodes){const line=node(el,'div','');line.className='nodeLine';line.dataset.state=n.state;node(line,'span',n.name+' · '+statuses[n.state]+(n.attempt>1?' ×'+n.attempt:''));if(n.taskId)node(line,'button','打开').onclick=()=>rpc('open',{taskId:n.taskId}).catch(e=>hint(e.message));if(n.state==='failed'&&r.graph.nodes.find(k=>k.id===n.id)?.kind!=='external_scan')node(line,'button','单独重试').onclick=()=>poll(r,'retry',n.id);if(n.error||n.preview||n.summary)node(line,'small',n.error||n.summary||n.preview)}
 }}
 function refreshGraphs(){for(const r of [...runs,...agentRuns.values()])if(r.graphId&&(recent===r.graphId&&!views.has(r.graphId)||!views.has(r.graphId)&&!['failed','completed'].includes(r.status)||r.status==='running'||r.status==='paused'&&views.get(r.graphId)?.nodes.some(n=>['running','queued','reconciling'].includes(n.state))))poll(r)}
 setInterval(refreshGraphs,2400);
 function detach(){if(!enabled||busy||!currentPage())return;delete currentPage().aiId;recent=null;overview();controls()}
 for(const k of ['lines','kind','format','req','research','benchmark','files','external','books','sample','importer','unlink','library'])$(k).addEventListener(['sample','unlink','library'].includes(k)?'click':'input',detach,true);
 return {persist,detach,get locked(){return enabled&&!!recent},get draft(){return enabled?currentPage()?.aiId:undefined},refresh:overview,get missing(){return !!currentPage()?.missing},get needsDraft(){return enabled&&graph?.needsDraft&&graph.nodes.some(n=>n.kind==='humanizer'&&n.config?.enabled!==false)},plan:p=>{lastPlan=p;overview();qualityInfo();persist();$('gReport').hidden=true},get on(){return enabled},get spec(){return enabled?structuredClone(graph):undefined},name:()=>$('gName').value.trim()||currentPage()?.label||'自由画布',refreshGraphs,watch:r=>{recent=r.graphId;persist();poll(r)},show:r=>poll(r)}
})();
