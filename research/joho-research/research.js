const $=id=>document.getElementById(id),key='research';let db=read(),current=null,snapshot=localStorage.getItem(key)
function sync(){
 const old=current;db=read();snapshot=localStorage.getItem(key);current=db.projects.find(p=>p.id===old?.id)||null
 if(old?.draft?.sha256!==current?.draft?.sha256||old?.id!==current?.id){
  for(const k of ['reportForm','draftForm','browserForm'])$(k).reset()
 }
 render()
}
window.addEventListener('storage',e=>{if(e.key===key)sync()})
function save(){
 if(snapshot!==localStorage.getItem(key)){sync();alert('其他窗口更新了项目。本次更改未保存，请核对后重试。');return}
 try{const data=JSON.stringify(db);localStorage.setItem(key,data);snapshot=data}
 catch(err){sync();alert('保存失败，请先导出资料并检查本机存储空间。');return}
 render()
};function esc(x){return String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
const majorRows=Object.keys(majorCatalog).map(findMajor).sort((a,b)=>a.code.localeCompare(b.code))
function searchMajors(term){
 const q=term.trim().toUpperCase(),box=$('majorResults');box.replaceChildren()
 const rows=q?majorRows.filter(x=>[x.code,x.title,x.area,x.family,x.key].some(t=>t.includes(q))):[]
 rows.sort((a,b)=>Number([b.code,b.title].includes(q))-Number([a.code,a.title].includes(q)))
 $('majorSummary').textContent=q?('找到 '+rows.length+' 个专业 · 点击预览，不改变项目'):'2026 本科目录 · '+majorRows.length+' 个专业 · '+Object.keys(researchGuides).length+' 份研究指南'
 let cursor=0
 function more(){
  for(const row of rows.slice(cursor,cursor+8)){
   const btn=document.createElement('button');btn.type='button';btn.textContent=row.title+' · '+row.code+' · '+row.key
   btn.onclick=()=>{renderGuide(row.code);$('guideBody').scrollIntoView({block:'start'})};box.append(btn)
  }
  cursor+=8
  if(cursor<rows.length){const next=document.createElement('button');next.type='button';next.textContent='显示更多';next.onclick=()=>{next.remove();more()};box.append(next)}
 }
 more()
}
$('majorSearch').oninput=e=>searchMajors(e.target.value)
$('discipline').oninput=e=>{const q=e.target.value.trim().toUpperCase();$('majorChoices').replaceChildren(...(q?majorRows.filter(x=>x.title.includes(q)||x.code.startsWith(q)).slice(0,20).map(x=>new Option(x.code,x.title)):[]))}
searchMajors('')
function renderGuide(name){
 const k=guideName(name),pick=$('guidePick'),body=$('guideBody')
 pick.replaceChildren(new Option('选择专业预览',''),...Object.keys(researchGuides).map(x=>new Option(x,x)))
 pick.value=k
 pick.onchange=()=>renderGuide(pick.value)
 body.replaceChildren()
 if(!k){body.textContent='请选择专业。预览不会修改项目。';return}
 const g=researchGuides[k]
 const note=document.createElement('p')
 const major=findMajor(name)
 note.textContent=(guideName(current?.discipline)===k&&!differentMajors(current?.discipline,name)?'当前项目':'仅预览')+' · '+(major?major.title+' '+major.code+' · '+major.area+' · '+major.level+' · ':'')+k+' · 请按实际课题调整示例'
 body.append(note)
 const add=(parent,tag,line)=>{const node=document.createElement(tag);node.textContent=line;parent.append(node);return node}
 const section=title=>{const item=add(body,'details','');add(item,'summary',title);return item}
 add(body,'small',g.skill+' · '+g.focus)
 const cases=section('按研究问题选择方法');cases.open=true
 for(const step of g.scenarios){add(cases,'b',step.topic);add(cases,'p',step.procedure)}
 const sheet=section('底稿与复核 · '+g.deliverable)
 add(sheet,'p',g.fields.join(' / '));for(const check of g.checks)add(sheet,'p',check)
 add(sheet,'b','练习情境，不能作为实证结果');add(sheet,'p',g.example)
 const refs=section('资料出处 · '+g.references.length+' 条')
 add(refs,'small','供方法选择和原文定位。引用前请核对正文与版本。')
 for(const ref of g.references){
  const link=add(refs,'a',ref.name);link.href=ref.url;link.target='_blank';link.rel='noopener noreferrer'
  add(refs,'p',ref.use);add(refs,'small',new URL(ref.url).hostname+' · '+ref.checked)
 }

 for(const [title,lines] of [['研究问题示例',[g.question]],['检索式',g.queries],['研究方法',[g.method]],['建议核对的材料',g.materials],['常见误区',[g.risk]],['排版提示',[g.layout]]]){
  const item=document.createElement('article'),label=document.createElement('b')
  label.textContent=title;item.append(label)
  for(const line of lines){const p=document.createElement('p');p.textContent=line;item.append(p)}
  body.append(item)
 }
}
function render(){showPolicy();showDraft();renderGuide(current?.discipline);const box=$('projects');box.replaceChildren();$('empty').hidden=db.projects.length>0;db.projects.forEach(p=>{const b=document.createElement('button');b.textContent=p.title;b.className=p.id===current?.id?'selected':'';b.onclick=()=>select(p);box.append(b)});reviewPanel();if(!current){for(const k of ['sources','outlineData','browserTasks','reports','checks'])$(k).replaceChildren();return}const ss=$('sources');ss.replaceChildren();db.sources.filter(s=>s.project===current.title).forEach(s=>{const d=document.createElement('article');d.innerHTML='<b>'+esc(s.title)+'</b><small>'+esc([s.authors,s.year,s.doi||s.url].filter(Boolean).join(' · '))+'</small><p>'+esc(s.note)+'</p>';sourceDetails(d,s);ss.append(d)});const od=$('outlineData');od.replaceChildren();db.outlines.filter(x=>x.project===current.title).forEach(o=>o.items.forEach(x=>{const d=document.createElement('article');d.innerHTML='<b>'+esc(x.chapter)+'</b><small>'+esc(x.status)+'</small><p>'+esc(x.claim)+'<br>'+esc(x.evidence)+'</p>';od.append(d)}));db.data.filter(x=>x.project===current.title).forEach(x=>x.variables.forEach(v=>{const d=document.createElement('article');d.innerHTML='<b>'+esc(v.name)+'</b><small>'+esc(v.definition)+'</small><p>编码：'+esc(v.coding)+'<br>来源：'+esc(v.source)+'</p>';od.append(d)}));const rr=$('reports');rr.replaceChildren();db.reports.filter(x=>x.project===current.title).forEach(x=>{const d=document.createElement('article');d.innerHTML='<b>'+esc(x.reportType==='aigc'?'AIGC':'查重')+' · '+esc(x.provider)+'</b><small>'+esc(x.reportDate)+' · 原始报告：'+esc(x.reportUrl)+'</small><p>原始数值：'+esc(x.score??'未提供')+' · '+esc(x.status)+'</p>';d.append(versionLabel(x));rr.append(d)});const bt=$('browserTasks');if(bt){bt.replaceChildren();(db.browserTasks||[]).filter(x=>x.project===current.title).forEach(x=>{const d=document.createElement('article');d.innerHTML='<b>'+esc(x.reportType==='aigc'?'AIGC':'查重')+' · '+esc(x.platform)+'</b><small>'+esc(x.fileName)+' · '+esc(stageOf(x)==='reported'?x.status:detectionStages[stageOf(x)][0])+'</small><p>'+esc(x.notes)+'</p>';d.append(versionLabel(x));showRecovery(d,x);bt.append(d)})}const cc=$('checks');cc.replaceChildren();db.checks.filter(c=>c.project===current.title).forEach(c=>{const d=document.createElement('article');d.innerHTML='<b>诚信检查清单</b><small>'+c.created.slice(0,10)+' · 来源 '+c.sourceCount+' 条</small><ul>'+c.items.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';cc.append(d)})}
function select(p){if(current?.id!==p.id)for(const f of document.forms)f.reset();current=p;$('title').value=p.title;$('discipline').value=p.discipline;$('words').value=p.words||'';$('deadline').value=p.deadline||'';$('methods').value=p.methods||'';render()}
$('new').onclick=()=>{current={id:'new'};Array.from(document.forms).forEach(f=>f.reset());render()};$('projectForm').onsubmit=e=>{e.preventDefault();const p={...(current?.id!=="new"?current:{}),id:current?.id&&current.id!=='new'?current.id:crypto.randomUUID(),title:$('title').value.trim(),discipline:$('discipline').value.trim(),words:+$('words').value||0,deadline:$('deadline').value,methods:$('methods').value,status:'研究中',created:current?.created||new Date().toISOString()};if(!p.title)return;
if(db.projects.some(x=>x.id!==p.id&&x.title===p.title))return alert('项目名称已存在');
if(current&&current.id!=='new'&&current.title!==p.title){
 if(db.projects.filter(x=>x.title===current.title).length!==1)return alert('存在重名项目，需先核对归属');
 for(const k of ['sources','outlines','data','formats','checks','reports','browserTasks'])for(const r of db[k])if(r.project===current.title){r.project=p.title;if(r.plan)r.plan.project=p.title}
}
const i=db.projects.findIndex(x=>x.id===p.id);i<0?db.projects.unshift(p):db.projects[i]=p;current=p;save()}
$('sourceForm').onsubmit=e=>{e.preventDefault();if(!current||current.id==='new')return alert('请先保存研究项目');db.sources.unshift({id:crypto.randomUUID(),project:current.title,title:$('sourceTitle').value.trim(),authors:$('authors').value.trim(),year:+$('year').value||null,doi:$('doi').value.trim(),note:$('note').value.trim(),verified:false});e.target.reset();save()}
$('outlineForm').onsubmit=e=>{e.preventDefault();if(!current||current.id==='new')return alert('请先保存研究项目');let o=db.outlines.find(x=>x.project===current.title);if(!o){o={id:crypto.randomUUID(),project:current.title,items:[]};db.outlines.unshift(o)}o.items.push({chapter:$('chapter').value,claim:$('claim').value,evidence:$('evidence').value,status:'待开始'});e.target.reset();save()}
$('dataForm').onsubmit=e=>{e.preventDefault();if(!current||current.id==='new')return alert('请先保存研究项目');let o=db.data.find(x=>x.project===current.title);if(!o){o={id:crypto.randomUUID(),project:current.title,variables:[]};db.data.unshift(o)}o.variables.push({name:$('varName').value,definition:$('definition').value,coding:$('coding').value,source:$('dataSource').value});e.target.reset();save()}
$('format').onclick=()=>{if(!current||current.id==='new')return alert('请先保存项目');db.formats.unshift({id:crypto.randomUUID(),project:current.title,created:new Date().toISOString(),status:'待人工复核',items:['封面与题目','摘要和关键词','标题层级与自动目录','图表编号与来源','页码、页眉、页脚和行距','文内引用与参考文献对应']});save();$('review').open=true}
function showDraft(){
 const v=current?.draft
 $('draftInfo').textContent=v?v.fileName+' · SHA-256 '+v.sha256:'请先登记稿件。仅保存文件名和指纹。'
 const pick=$('relatedTask'),selected=pick.value
 pick.replaceChildren(new Option('独立报告，未关联浏览器任务',''))
 if(v)for(const q of db.browserTasks.filter(q=>q.project===current.title&&q.draftSha256===v.sha256&&!q.reportId))pick.add(new Option(q.platform+' · '+q.reportType,q.id))
 if([...pick.options].some(x=>x.value===selected))pick.value=selected
}
function versionLabel(x){
 const node=document.createElement('small')
 node.textContent=!x.draftSha256?'旧记录，未绑定稿件':(current?.draft?.sha256===x.draftSha256?'当前版本':'其他版本')+' · '+x.draftSha256.slice(0,12)
 return node
}
$('draftForm').onsubmit=async e=>{
 e.preventDefault();const p=current,file=$('draftFile').files[0]
 if(!p||p.id==='new'||!file?.size)return alert('请先保存项目并选择非空文件')
 try{
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('')
  if(p!==current||file!==$('draftFile').files[0])return
  const result=bindDraft(db,p,file.name,hash)
  if(result.changed){$('reportForm').reset();$('browserForm').reset()}
  $('browserFileName').value=file.name;e.target.reset();save()
 }catch(err){alert(err.message)}
}
$('browserForm').onsubmit=e=>{
 e.preventDefault()
 try{
  const result=newTask(db,current?.title,{draft_sha256:current?.draft?.sha256,platform:$('browserPlatform').value,report_type:$('browserType').value,file_name:$('browserFileName').value,notes:$('browserNotes').value})
  e.target.reset();save();if(result.reused)alert('已有相同任务，请核对历史记录')
 }catch(err){alert(err.message)}
}
$('reportForm').onsubmit=e=>{
 e.preventDefault()
 try{
  recordReport(db,current?.title,{draft_sha256:current?.draft?.sha256,provider:$('provider').value,report_type:$('reportType').value,score:$('score').value===''?null:+$('score').value,report_url:$('reportUrl').value,report_date:$('reportDate').value,task_id:$('relatedTask').value})
  e.target.reset();save()
 }catch(err){alert(err.message)}
}
for(const item of platformCatalog){
 $('platformList').append(new Option(item.name,item.name))
 const card=document.createElement('article')
 for(const line of [item.name,'查重 · '+(item.similarity||'不支持'),'AIGC · '+item.aigc,item.note,item.url]){
  const el=document.createElement(line===item.name?'b':'p');el.textContent=line;card.append(el)
 }
 $('catalog').append(card)
}
function showPolicy(){
 const p=current,box=$('verdicts');box.replaceChildren()
 for(const key of ['similarity','aigc']){
  const select=$(key+'Platform'),limit=$(key+'Limit'),rule=p?.detectionPolicy?.[key]
  select.replaceChildren(new Option('本次不检测',''),...platformCatalog.filter(x=>x[key]).map(x=>new Option(x.name+' · '+x[key],x.name)))
  select.value=rule?.platform||'';limit.value=rule?.limit??''
  select.onchange=()=>{limit.disabled=!select.value;limit.required=!!select.value};select.onchange()
 }
 $('policyForm').querySelector('button').disabled=!p?.title
 if(!p?.detectionPolicy){box.textContent='保存项目前请先选择或创建研究项目。未设置上限时不启动检测。';return}
 for(const x of evaluateChecks(db,p)){
  const article=document.createElement('article'),title=document.createElement('b'),line=document.createElement('p')
  title.textContent=x.platform+' · '+(x.type==='aigc'?'AIGC':'查重')+' · '+x.status
  line.textContent='上限 '+x.limit+'% · '+(x.score==null?'暂无比例':'报告 '+x.score+'%')+' '+x.advice
  article.append(title,line)
  if(x.status==='待检测'&&p.draft){
   const b=document.createElement('button');b.type='button';b.textContent='加入待检队列'
   b.onclick=()=>{try{const result=newTask(db,p.title,{platform:x.platform,report_type:x.type,draft_sha256:p.draft.sha256,file_name:p.draft.fileName});save();$('browserTasks').scrollIntoView()}catch(e){alert(e.message)}}
   article.append(b)
  }
  box.append(article)
 }
}
$('policyForm').onsubmit=e=>{
 e.preventDefault();const rules={}
 for(const t of ['similarity','aigc'])if($(t+'Platform').value)rules[t]={platform:$(t+'Platform').value,limit:$(t+'Limit').valueAsNumber}
 try{setPolicy(current,rules);save()}catch(err){alert(err.message)}
}
$('relatedTask').onchange=()=>{
 const task=db.browserTasks.find(t=>t.id===$('relatedTask').value)
 if(task){$('provider').value=task.platform;$('reportType').value=task.reportType}
}
$('check').onclick=()=>{if(!current||current.id==='new')return alert('请先保存项目');db.checks.unshift({id:crypto.randomUUID(),project:current.title,created:new Date().toISOString(),sourceCount:db.sources.filter(s=>s.project===current.title).length,items:['逐段核对引用与参考文献是否对应','标记直接引用并补充页码或段落位置','核验数据、图表和原始出处','区分本人分析与来源观点','使用学校认可的查重和 AIGC 工具并保存原始报告'],status:'待人工复核'});save()};render()
function reviewPanel(){
 const box=$('reviewItems'),summary=$('review').querySelector('summary');box.replaceChildren()
 if(!current||current.id==='new'){summary.textContent='定稿前复核 · 请先选择项目';return}
 const name=current.title,rows=k=>db[k].filter(x=>x.project===name),r=assess(db,name)
 summary.textContent='定稿前复核 · '+(r.ready?'人工核对已记录':r.issues.length+' 类待办')
 function el(parent,tag,txt){const e=document.createElement(tag);e.textContent=txt;parent.append(e);return e}
 el(box,'p',r.issues.join(' / ')||r.notice)
 function tick(label,done,record){const l=el(box,'label',''),c=el(l,'input','');c.type='checkbox';c.checked=!!done;l.append(label);c.onchange=()=>{record(c.checked?new Date().toISOString():null);save()}}
 for(const s of rows('sources')){
  const a=el(box,'article','');el(a,'b',s.title);sourceDetails(a,s)
  for(const [key,label] of [['authors','作者'],['year','年份'],['doi','DOI'],['url','稳定网址'],['reviewEvidence','原文页码或章节及其支持的观点']]){
   const input=el(a,'input','');input.placeholder=label;input.setAttribute('aria-label',label);input.value=s[key]??'';input.disabled=!!s.verified;input.dataset.field=key
  }
  const btn=el(a,'button',s.verified?'撤销核对':'我已核对原文，保存依据')
  btn.onclick=()=>{
   if(s.verified)Object.assign(s,{verified:false,verifiedAt:null})
   else{
    const v=Object.fromEntries([...a.querySelectorAll('input')].map(x=>[x.dataset.field,x.value.trim()]))
    v.year=Number(v.year)
    if(!v.reviewEvidence||!v.authors||!locator(v)||!Number.isInteger(v.year)||v.year<1||v.year>new Date().getFullYear()+1)return alert('请补齐作者、年份、有效 DOI 或网址及核对依据')
    Object.assign(s,v,{verified:true,verifiedAt:new Date().toISOString()})
   }
   save()
  }
 }
 for(const o of rows('outlines'))for(const x of o.items)tick('已核对章节证据 · '+x.chapter,x.reviewedAt,t=>x.reviewedAt=t)
 for(const d of rows('data'))for(const x of d.variables)tick('已核对变量 · '+x.name,x.reviewedAt,t=>x.reviewedAt=t)
 for(const k of ['formats','checks']){
  const c=rows(k)[0];if(!c)continue
  el(box,'h3',k==='formats'?'最新格式清单':'最新诚信清单')
  c.items.forEach((v,i)=>tick(v,c.done?.[i],t=>{c.done??=[];c.done[i]=t;c.status=c.items.every((_,j)=>c.done[j])?'已人工复核':'待人工复核'}))
 }
 for(const x of (current.detectionPolicy?Object.keys(current.detectionPolicy):['similarity','aigc']).map(t=>latestReport(db,current,t)).filter(Boolean))tick('已核对原报告 · '+x.provider+' / '+x.reportType+' / '+x.reportDate,x.reviewedAt,t=>{x.reviewedAt=t;x.status=t?'已人工复核':'待人工复核';const q=db.browserTasks.find(q=>q.reportId===x.id);if(q)q.status='已登记报告，'+x.status})
}

function sourceDetails(box,s){
 for(const parts of [[s.journal||s.publisher,s.volume,s.issue,s.page],[s.provider,s.query,s.retrievedAt],Array.isArray(s.flags)?s.flags:[]]){
  const text=parts.filter(Boolean).join(' · ')
  if(text){const line=document.createElement('small');line.textContent=text;box.append(line)}
 }
}

function showRecovery(box,q){
 const state=recovery(db,q)
 const add=(tag,text,parent=box)=>{const node=document.createElement(tag);node.textContent=text;parent.append(node);return node}
 add('p',state.next)
 if(state.platform_id)add('small','平台任务号 '+state.platform_id)
 if(state.reason)add('small',state.reason)
 const log=add('details','');add('summary','任务记录',log)
 add('small','本地编号 '+q.id,log)
 for(const event of q.events||[])add('p',[new Date(event.at).toLocaleString(),detectionStages[event.stage]?.[0],event.reason].filter(Boolean).join(' · '),log)
 if(state.stale||q.reportId)return
 const act=(action,extras={})=>{
  try{advance(db,q,{...state,action,...extras});save()}catch(err){alert(err.message)}
 }
 const button=(label,action)=>{const b=add('button',label);b.type='button';b.onclick=action;return b}
 if(state.stage==='planned')button('暂停，等待登录',()=>act('pause',{reason:'login'}))
 if(state.stage==='paused')button('恢复提交前核对',()=>act('resume'))
 if(state.stage==='sending')button('标记执行中断',()=>act('uncertain',{reason:'interrupted'}))
 if(['uncertain','sending'].includes(state.stage)){
  const id=add('input','');id.placeholder='已受理的平台任务号';id.maxLength=128
  button('登记已受理任务号',()=>act('accept',{platform_id:id.value}))
 }
 if(state.stage==='uncertain'){
  const label=add('label','');const check=add('input','',label);check.type='checkbox';check.style.width='auto'
  label.append('我已核实平台明确确认未受理且未扣费')
  const reset=button('退回待准备，不自动提交',()=>act('reset_unsubmitted',{confirmed:check.checked}))
  reset.disabled=true;check.onchange=()=>{reset.disabled=!check.checked}
 }
}
