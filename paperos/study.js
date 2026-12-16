;(()=>{
const el=id=>document.getElementById(id),root=el('studyPane').attachShadow({mode:'open'});
root.append(el('studyTemplate').content.cloneNode(true));
const platformCatalog=[
 {name:'PaperPass',url:'https://www.paperpass.com/',similarity:'免费版 / 付费旗舰版',aigc:'免费版 / 付费旗舰版',note:'免费版有篇数和语言限制。留意查重与 AIGC 是否已合并出报告。',source:'https://www.paperpass.com/knowledge/24348.html',entry:{similarity:'https://www.paperpass.com/upload',aigc:'https://www.paperpass.com/aigc'}},
 {name:'PaperYY',url:'https://www.paperyy.com/',similarity:'限免，每天 5 篇',aigc:'限免，每天 2 篇',note:'官网 PC 单篇活动，增值服务另计。',entry:{similarity:'https://www.paperyy.com/NoLoginPost.aspx',aigc:'https://www.paperyy.com/page/aigc/index'}},
 {name:'知网',url:'https://cx.cnki.net/',similarity:'个人自费 / 学校配额',aigc:'按入口核价',note:'学校分配次数与个人版分开。先确认学校要求的版本和指标。',source:'https://piccache.cnki.net/index/images2009/other/2022/duplicatecheck/index.html'},
 {name:'维普',url:'https://vpcs.fanyu.com/',similarity:'个人自费 / 学校配额',aigc:'个人自费 / 学校配额',note:'校内通道也可能收费，按本次订单核价。',source:'https://lib.zwu.edu.cn/Home/ServiceDetail/933'},
 {name:'朱雀',url:'https://matrix.tencent.com/ai-detect/',similarity:null,aigc:'限次免费',note:'腾讯朱雀仅作 AI 内容检测。生成概率不能当作全文 AI 内容占比。'},
 {name:'笔杆',url:'https://www.bigan.net/',similarity:'学校配额 / 个人待核价',aigc:'学校配额 / 个人待核价',note:'部分院校采购，可能要求校园 IP。',source:'https://www.btmc.edu.cn/info/1016/30341.htm'},
 {name:'大雅',url:'https://www.dayainfo.com/',similarity:'学校配额 / 个人报告可能收费',aigc:'学校配额 / 个人待核价',note:'查看相似度和下载完整报告可能分开计费。',source:'https://tsg.gxust.edu.cn/info/1095/4045.htm'}
]
function platformInfo(value){
 const k=String(value||'').trim().toLowerCase()
 const aliases={'中国知网':'知网',cnki:'知网','腾讯朱雀':'朱雀','朱雀ai检测助手':'朱雀','笔杆网':'笔杆','大雅相似度':'大雅','维普查重':'维普'}
 return platformCatalog.find(x=>x.name.toLowerCase()===k||x.name===aliases[k])
}
function setPolicy(p,a){
 if(!p?.title)throw Error('请先选择项目')
 const rules={}
 for(const type of ['similarity','aigc']){
  const rule=a[type];if(rule==null)continue
  const platform=platformInfo(rule.platform)
  if(!platform?.[type])throw Error('请为检测类型选择支持的平台')
  if(!Number.isFinite(rule.limit)||rule.limit<=0||rule.limit>100)throw Error('请输入大于 0 且不超过 100 的百分比上限')
  rules[type]={platform:platform.name,limit:rule.limit}
 }
 if(!Object.keys(rules).length)throw Error('请至少选择一项检测')
 p.detectionPolicy=rules;return rules
}
function ruleFor(p,q){
 const rule=p?.detectionPolicy?.[q.reportType]
 return rule&&rule.platform===(platformInfo(q.platform)?.name||q.platform)?rule:null
}
function evaluateChecks(d,p){
 return Object.entries(p?.detectionPolicy||{}).map(([type,rule])=>{
  const r=latestReport(d,p,type),score=r?.score??null,reviewed=!!r?.reviewedAt
  const status=!r?'待检测':!reviewed?'待核对原报告':score===null?'缺少可比比例':score>=rule.limit?'需要修改':'低于上限'
  const advice=status!=='需要修改'?'':type==='similarity'?'逐段比对原文，补引号、页码和来源，重新组织自己的论证。':'复核标记段落的事实、引文、研究底稿与作者贡献，按学校要求披露 AI 使用情况。'
  return {type,...rule,score,status,advice,reportId:r?.id||null}
 })
}
function queueRevision(d,p,previous){
 const tasks=[]
 for(const item of previous.filter(x=>x.status==='需要修改')){
  if(latestReport(d,p,item.type))continue
  const result=newTask(d,p.title,{platform:item.platform,report_type:item.type,draft_sha256:p.draft.sha256,file_name:p.draft.fileName,notes:'修改后复检，需重新核对上传范围、价格与授权'})
  if(!result.reused){result.task.recheckOf=item.reportId;tasks.push(result.task.id)}
 }
 return tasks
}
const detectionStages={
 queued:['待准备','核对平台、稿件和检测类型后生成执行计划。'],
 planned:['待确认提交条件','先确认登录、授权、隐私条款和费用。执行前再次核对文件指纹。'],
 paused:['提交前已暂停','解决登录、授权或文件问题后恢复原计划，不新建任务。'],
 sending:['提交结果待确认','请查平台任务历史和扣费记录。没有查清前不要再次提交。'],
 uncertain:['提交状态不明','只查询平台历史、订单和报告。未查到记录时先等待平台确认。'],
 accepted:['平台已受理','用平台任务号查询结果，不要再次提交。'],
 reported:['已登记报告','在定稿前复核中核对原报告。']
}
const pauseReasons={login:'等待登录或验证码',permission:'等待上传或隐私授权',payment:'等待费用确认',file:'文件需核对',page:'页面变化',network:'网络中断',timeout:'提交超时',interrupted:'执行中断'}
function stageOf(q){
 if(q.reportId)return 'reported'
 if(Object.hasOwn(detectionStages,q.stage))return q.stage
 return q.plan?'uncertain':'queued'
}
function checkpoint(q,stage,reason=''){
 const at=new Date().toISOString()
 q.stage=stage;q.status=detectionStages[stage][0];q.revision=(q.revision||0)+1
 q.events??=[];q.events.push({revision:q.revision,stage,reason,at})
 if(q.plan)q.plan.status=q.status
}
function recovery(d,q){
 const draft=d.projects.find(x=>x.title===q.project)?.draft
 const stale=!draft||draft.sha256!==q.draftSha256
 const stage=stageOf(q),[label,tip]=detectionStages[stage]
 const actions={queued:['prepare'],planned:['pause','begin'],paused:['resume'],sending:['uncertain','accept'],uncertain:['accept'],accepted:['lookup'],reported:['review']}
 return {project:q.project,task_id:q.id,platform:q.platform,report_type:q.reportType,file_name:q.fileName,draft_sha256:q.draftSha256,
  revision:q.revision||0,stage,label,stale,platform_id:q.platformId||null,reason:q.events?.at(-1)?.reason||'',
  next:stale?'非当前稿件，仅保留历史，禁止提交。':tip,actions:stale?[]:actions[stage]}
}
function advance(d,q,a){
 const draft=currentDraft(d,q.project,a.draft_sha256)
 if(q.draftSha256!==draft.sha256||a.revision!==(q.revision||0))throw Error('版本或任务状态已变化，请重新读取检测进度')
 const state=stageOf(q),action=a.action
 if(action==='reset_unsubmitted'){
  if(state!=='uncertain'||q.platformId||a.confirmed!==true)throw Error('需核对平台确认未受理且未扣费')
  delete q.plan;q.fileName=draft.fileName;checkpoint(q,'queued','人工核对平台确认未受理且未扣费');return
 }
 if(!recovery(d,q).actions.includes(action))throw Error('当前状态不可执行该操作，请核对任务历史')
 if(action==='pause'||action==='uncertain'){
  const allowed=action==='pause'?['login','permission','payment','file','page','network','interrupted']:['timeout','network','interrupted','page']
  if(!allowed.includes(a.reason))throw Error('请选择对应阶段的中断原因')
  checkpoint(q,action==='pause'?'paused':'uncertain',pauseReasons[a.reason]);return
 }
 if(action==='resume'){
  q.fileName=draft.fileName;q.plan.fileName=draft.fileName
  checkpoint(q,'planned','恢复提交前核对');return
 }
 if(action==='begin'){
  if(draft.fileName!==q.fileName||a.file_name!==draft.fileName||a.confirmed!==true)throw Error('须核对实际文件名、指纹、平台、费用及上传授权')
  const p=d.projects.find(x=>x.title===q.project),rule=ruleFor(p,q)
  if(!rule||a.limit!==rule.limit)throw Error('请先确认项目的检测平台、类型和当前上限')
  const info=platformInfo(q.platform)
  if(!info||a.origin!==new URL(info.url).origin)throw Error('检测域名与已核对入口不符')
  if(!Number.isSafeInteger(a.fee_fen)||a.fee_fen<0||a.fee_fen>0&&a.payment_confirmed!==true)throw Error('请核对本次实际费用，付费需单次授权')
  q.submission={limit:rule.limit,feeFen:a.fee_fen,origin:a.origin,at:new Date().toISOString()}
  checkpoint(q,'sending','开始单次提交，等待平台回执');return
 }
 if(action==='accept'){
  const id=String(a.platform_id||'').trim()
  if(!/^[\p{L}\p{N}_.:-]{1,128}$/u.test(id))throw Error('请仅登记平台任务编号')
  if(d.browserTasks.some(x=>x!==q&&x.platform===q.platform&&x.reportType===q.reportType&&x.platformId===id))throw Error('此平台任务号已绑定其他任务')
  q.platformId=id;checkpoint(q,'accepted','已核对平台任务编号');return
 }
 throw Error('请使用对应的准备或报告登记工具')
}
function bindDraft(d,p,name,hash){
 name=safe(name,240);hash=String(hash||'').trim().toLowerCase()
 if(!p||!name||!/^([a-f0-9]{64})$/.test(hash)||/[\\/]/.test(name))throw Error('请提供文件名和本地计算的 SHA-256')
 const previous=evaluateChecks(d,p)
 const changed=p.draft?.sha256!==hash
 if(changed){
  if(p.draft)p.history=[p.draft,...(p.history||[])]
  p.draft={fileName:name,sha256:hash,registeredAt:new Date().toISOString()}
  for(const key of ['formats','checks'])for(const item of d[key])if(item.project===p.title){item.done=[];item.status='待人工复核'}
 }else p.draft.fileName=name
 return {draft:p.draft,changed,rechecks:changed?queueRevision(d,p,previous):[]}
}
function currentDraft(d,project,sha){
 const draft=d.projects.find(p=>p.title===project)?.draft
 if(!draft||draft.sha256!==sha)throw Error('稿件未登记或指纹不匹配，请重新核对文件')
 return draft
}
function newTask(d,project,a){
 const draft=currentDraft(d,project,a.draft_sha256),platform=platformInfo(a.platform)?.name||safe(a.platform,120)
 if(!platform||draft.fileName!==a.file_name||!['aigc','similarity'].includes(a.report_type))throw Error('请核对稿件名、平台和检测类型')
 const info=platformInfo(platform),p=d.projects.find(x=>x.title===project)
 if(info&&!info[a.report_type])throw Error('该平台不支持此类型')
 if(p.detectionPolicy&&!ruleFor(p,{platform,reportType:a.report_type}))throw Error('任务与项目检测设置不一致')
 const prior=d.browserTasks.find(x=>x.project===project&&x.draftSha256===draft.sha256&&(platformInfo(x.platform)?.name||x.platform)===platform&&x.reportType===a.report_type)
 if(prior){
  if(stageOf(prior)==='queued')prior.fileName=draft.fileName
  return {task:prior,reused:true}
 }
 const task={id:crypto.randomUUID(),project,platform,reportType:a.report_type,fileName:draft.fileName,draftSha256:draft.sha256,notes:safe(a.notes,800),status:'待在 Ego Lite 中登录并执行',created:new Date().toISOString()}
 d.browserTasks.unshift(task);return {task,reused:false}
}
function recordReport(d,project,a){
 const draft=currentDraft(d,project,a.draft_sha256),provider=platformInfo(a.provider)?.name||safe(a.provider,120),reportUrl=String(a.report_url||'').trim()
 if(!provider||!reportUrl||reportUrl.length>2000||!['aigc','similarity'].includes(a.report_type))throw Error('请核对服务商、报告类型和原始报告标识')
 if(a.score!=null&&(!Number.isFinite(a.score)||a.score<0||a.score>100))throw Error('数值须在 0 至 100 之间')
 const date=String(a.report_date||'')
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('请填写原报告上的实际日期')
 if(platformInfo(provider)&&!platformInfo(provider)[a.report_type])throw Error('平台不支持该类型')
 const task=d.browserTasks.find(x=>x.project===project&&x.id===a.task_id)
 if(a.task_id&&(!task||task.draftSha256!==draft.sha256||task.reportType!==a.report_type||(platformInfo(task.platform)?.name||task.platform)!==provider))throw Error('报告与指定任务不符')
 const old=d.reports.find(x=>x.project===project&&x.reportType===a.report_type&&x.reportUrl===reportUrl)
 if(old){
  if(old.draftSha256!==draft.sha256||old.provider!==provider||old.score!==(a.score??null)||old.reportDate!==date||old.taskId!==(a.task_id||null))throw Error('该报告标识已有不同记录，请核对原报告和版本')
  return {report:old,reused:true}
 }
 if(task?.reportId)throw Error('任务已登记报告，请核对历史记录')
 const report={id:crypto.randomUUID(),project,provider,reportType:a.report_type,score:a.score??null,reportUrl,reportDate:date,taskId:a.task_id||null,draftSha256:draft.sha256,status:'待人工核验',registeredAt:new Date().toISOString()}
 if(task){task.reportId=report.id;checkpoint(task,'reported','已登记原始报告，待人工核验')}
 d.reports.unshift(report);return {report,reused:false}
}
function latestReport(d,p,type){
 if(!p?.draft)return null
 return d.reports.filter(r=>r.project===p.title&&r.reportType===type&&(!p.detectionPolicy?.[type]||p.detectionPolicy[type].platform===(platformInfo(r.provider)?.name||r.provider))&&r.draftSha256===p.draft.sha256).sort((a,b)=>b.reportDate.localeCompare(a.reportDate))[0]
}
function titleKey(value){return String(value??'').normalize('NFKC').toLowerCase().replace(/\s+/g,'')}
function doiKey(x){
 const url=String(x.url||'').trim()
 const value=String(x.doi||'').trim()||(/^https?:\/\/(?:dx\.)?doi\.org\//i.test(url)?url.split(/[?#]/)[0]:'')
 const clean=value.toLowerCase().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/,'')
 return /^10\.\d{4,9}\/\S+$/.test(clean)?clean:''
}
let majorLookup
function findMajor(value){
 if(!majorLookup){
  majorLookup=new Map()
  for(const [code,[title,key,family,area,level]] of Object.entries(majorCatalog)){
   const info={code,title,key,family,area,level}
   for(const term of [title,code,code.replace(/[TK]+$/,'')])majorLookup.set(term,info)
  }
 }
 return majorLookup.get(String(value??'').trim().toUpperCase())||null
}
function guideName(value){
 const term=String(value??'').trim()
 return findMajor(term)?.key||Object.keys(researchGuides).find(k=>k===term||researchGuides[k].aliases.includes(term))||''
}
function differentMajors(a,b){const x=findMajor(a),y=findMajor(b);return !!(x&&y&&x.code!==y.code)}
function guideTemplate(g){
 return {outline:[['研究范围','明确'+g.focus+'的研究对象与边界',g.materials[0]],['资料与方法',g.method,g.materials[1]],['结果与证据','按原始材料核对'+g.fields.join('、'),g.deliverable],['复核与限制',g.risk,g.materials[2]]],vars:g.fields.map(field=>[field,field+'的定义待核实','按原始记录填写单位或编码','待填写真实来源'])}
}
function write(x){localStorage.setItem('research',JSON.stringify(x));return x}
function safe(v,n=800){return String(v??'').trim().slice(0,n)}
function reply(msg,result){return cindy.send({type:'tool-result',callId:msg.callId,ok:true,result})}
const PROJECT_CATEGORIES={
 thesis:{
  key:'thesis',label:'毕业论文 / 学位论文',short:'毕业论文',roadmapTitle:'毕业论文进度',defaultDegree:'本科毕业论文',
  stages:[
   {id:'topic',name:'选题立项',short:'选题',desc:'确定研究问题、任务书与相近学位论文对标',type:'任务书',format:'Word'},
   {id:'proposal',name:'开题报告',short:'开题',desc:'文献综述、研究框架、开题报告与开题 PPT',type:'开题报告',format:'Word+PPT'},
   {id:'literature',name:'文献与知识库',short:'文献',desc:'核心文献检索、原文核验与资料入库整理',type:'文献综述',format:'Word'},
   {id:'design',name:'研究设计与数据',short:'设计',desc:'章节提纲、变量/数据字典、实验或案例采集',type:'研究计划书',format:'Word'},
   {id:'draft',name:'初稿撰写',short:'初稿',desc:'分章撰写正文、整合图表与实证/案例分析',type:'毕业论文',format:'Word'},
   {id:'revision',name:'修改润色',short:'润色',desc:'按导师意见修订、去 AI 味润色与逻辑核验',type:'修改说明',format:'Word'},
   {id:'polish_check',name:'格式排版与检测',short:'排版',desc:'按学校模板排版、查重与 AIGC 复核、诚信自查',type:'毕业论文',format:'Word+PDF'},
   {id:'defense',name:'答辩与归档',short:'答辩',desc:'答辩 PPT、逐页讲稿、高频问答与终稿归档',type:'毕业答辩PPT',format:'PPT'}
  ]
 },
 report:{
  key:'report',label:'作业 / 实训 / 调研报告',short:'作业报告',roadmapTitle:'作业与报告流程',defaultDegree:'课程作业 / 实训报告',
  stages:[
   {id:'analyze',name:'需求分析',short:'分析',desc:'明确任务要求、学校原表模板、字数图表与交付标准',type:'实训报告',format:'Word'},
   {id:'materials',name:'资料准备',short:'资料',desc:'收集核验真实数据、调研素材、参考范文与文献出处',type:'资料清单',format:'Word'},
   {id:'deliverable',name:'文件完成',short:'成稿',desc:'按原表撰写正文与配图、去 AI 味润色及规范排版',type:'实训报告',format:'Word+PDF'},
   {id:'check_deliver',name:'查重 AIGC 与交付',short:'交付',desc:'查重与 AIGC 检测通过、逐页复核并成功交付归档',type:'实训报告',format:'Word+PDF'}
  ]
 },
 proposal:{
  key:'proposal',label:'开题 / 申报书 / 计划书',short:'开题申报',roadmapTitle:'开题与申报流程',defaultDegree:'开题报告 / 申报书',
  stages:[
   {id:'analyze',name:'需求与模板分析',short:'分析',desc:'核对任务书、学校原表与关键评分指标',type:'开题报告',format:'Word'},
   {id:'benchmark',name:'范文与文献对标',short:'对标',desc:'检索同专业中文范文、学位论文全文与真实文献核验',type:'文献综述',format:'Word'},
   {id:'draft',name:'正文与图表完成',short:'成稿',desc:'完成正文、技术路线图、方案比选与进度计划',type:'开题报告',format:'Word+PDF'},
   {id:'polish',name:'去 AI 味与排版复核',short:'复核',desc:'导师视角审查、原生上标、纯黑标题与逐页核验',type:'开题报告',format:'Word+PDF'},
   {id:'deliver',name:'查重 AIGC 与交付',short:'交付',desc:'检测通过、答辩准备与终稿交付归档',type:'开题答辩PPT',format:'Word+PPT'}
  ]
 },
 journal:{
  key:'journal',label:'期刊 / 会议学术论文',short:'期刊论文',roadmapTitle:'期刊投稿流程',defaultDegree:'期刊学术论文',
  stages:[
   {id:'analyze',name:'选题与目标期刊',short:'选题',desc:'锁定目标期刊规范、研究缺口与核心贡献',type:'期刊论文',format:'Word'},
   {id:'literature',name:'文献综述与对标',short:'综述',desc:'核验核心中英文文献、DOI 与方法对比',type:'文献综述',format:'Word'},
   {id:'data',name:'实验与数据分析',short:'实验',desc:'搭建模型或实验、采集真实数据与统计检验',type:'实验报告',format:'Word'},
   {id:'draft',name:'手稿撰写与润色',short:'手稿',desc:'撰写全文与中英文摘要、去 AI 味润色',type:'期刊论文',format:'Word'},
   {id:'check_submit',name:'排版、查重与投稿',short:'投稿',desc:'按期刊模板排版、查重 AIGC 通过并投稿',type:'期刊论文',format:'Word+PDF'},
   {id:'rebuttal',name:'审稿回复与录用',short:'录用',desc:'逐条回复审稿意见、修回定稿与录用归档',type:'修改说明',format:'Word'}
  ]
 },
 competition:{
  key:'competition',label:'竞赛 / 路演 / 汇报 PPT',short:'竞赛汇报',roadmapTitle:'竞赛与汇报流程',defaultDegree:'竞赛与项目报告',
  stages:[
   {id:'analyze',name:'赛题与评分拆解',short:'分析',desc:'核对官方赛制、组别要求与评分权重',type:'竞赛计划书',format:'Word'},
   {id:'materials',name:'调研与数据支撑',short:'资料',desc:'一手调研、公开权威数据与可核查案例整理',type:'调研报告',format:'Word'},
   {id:'doc',name:'方案与文档完成',short:'文档',desc:'完成申报书/计划书撰写、去 AI 味与排版',type:'竞赛计划书',format:'Word+PDF'},
   {id:'slides',name:'PPT 与讲稿制作',short:'PPT',desc:'制作可编辑答辩路演 PPT、逐页讲稿与高频问答',type:'竞赛路演PPT',format:'PPT'},
   {id:'check_deliver',name:'核验与提交交付',short:'交付',desc:'查重 AIGC、格式逐页复核并按期提交交付',type:'竞赛计划书',format:'Word+PPT'}
  ]
 }
};
const DEFAULT_STAGES=PROJECT_CATEGORIES.thesis.stages;
const NOTE_CATS=['导师意见','核心观点','数据与方法','案例资料','写作规范','答辩问答','阶段记录','其他'];
const FILE_CATS=window.paperFiles?window.paperFiles.KEYS:['格式模板','作业 / 实训报告','开题报告','任务书 / 计划书','参考范文','参考文献原文','初稿 / 修订稿','交付成品','数据与图表','查重 / AIGC 报告','导师批注','答辩 / 汇报材料','其他资料'];
function normFileCat(c){return window.paperFiles?window.paperFiles.normalize(c):(c||'其他资料')}
function autoArchiveStageDeliverables(p,rawDeliverables,stageName='',note=''){
 const parts=String(rawDeliverables||'').split(/[;；\n]+/).map(x=>x.trim()).filter(Boolean);
 let count=0;const now=new Date().toISOString();
 const projCat=p.category||inferCategory('',p.degree,p.title);
 const scopeShort=PROJECT_CATEGORIES[projCat]?.short||'';
 for(const part of parts){
  if(!(/\.[a-zA-Z0-9]{2,6}$/.test(part)||/[\\/]/.test(part)))continue;
  const name=part.split(/[\\/]/).pop()||part;
  const cat=window.paperFiles?window.paperFiles.normalize(window.paperFiles.classify(name,projCat).category):'交付成品';
  const tags=[...new Set([scopeShort,stageName,'自动归档'].filter(Boolean))];
  const existing=db.kbFiles.find(x=>x.project===p.title&&(x.localPath===part));
  if(existing){
   existing.category=cat;existing.projectCategory=projCat;existing.localPath=part;existing.stageName=stageName||existing.stageName;existing.autoArchived=true;existing.updatedAt=now;
   if(note)existing.note=note;
   existing.tags=[...new Set([...(existing.tags||[]),...tags])].slice(0,10);
  }else{
   db.kbFiles.unshift({id:crypto.randomUUID(),project:p.title,projectCategory:projCat,name,category:cat,size:0,mime:'',sha256:'',localPath:part,stageName,autoArchived:true,hasBlob:false,note:note||('阶段「'+(stageName||'推进')+'」自动归档产物'),excerpt:'',tags,addedAt:now,updatedAt:now});
  }
  count++;
 }
 return count;
}
function inferCategory(cat,degree='',title=''){
 const c=String(cat||'').trim().toLowerCase();
 if(PROJECT_CATEGORIES[c])return c;
 const byLabel=Object.values(PROJECT_CATEGORIES).find(x=>x.label===cat||x.short===cat);
 if(byLabel)return byLabel.key;
 const text=(String(degree||'')+' '+String(title||'')).trim();
 if(/实训|作业|课程论文|调研报告|实习报告|实验报告|考察报告|社会实践|结课/.test(text)&&!/毕业论文|学位论文|硕士|博士|开题/.test(text))return 'report';
 if(/开题|任务书|申报书|立项|计划书/.test(text)&&!/竞赛|挑战杯|创业/.test(text))return 'proposal';
 if(/期刊|会议论文|投稿|SCI|CSSCI|核心期刊/.test(text))return 'journal';
 if(/毕业答辩|毕业设计答辩|毕业论文答辩|学位答辩|学位论文答辩|毕设答辩/.test(text))return 'thesis';
 if(/竞赛|挑战杯|互联网\+|创新大赛|路演|汇报PPT|答辩PPT|PPT/.test(text))return 'competition';
 if(/报告/.test(text)&&!/毕业论文|学位论文|硕士|博士|开题/.test(text))return 'report';
 return 'thesis';
}
function defaultStages(cat='thesis'){const meta=PROJECT_CATEGORIES[cat]||PROJECT_CATEGORIES.thesis;return meta.stages.map(s=>({...s,status:'todo',note:'',deliverables:'',updatedAt:null}))}
function isUntouchedThesisStages(stages){
 if(!Array.isArray(stages)||stages.length!==DEFAULT_STAGES.length)return false;
 return stages.every((s,i)=>s.id===DEFAULT_STAGES[i].id&&s.status==='todo'&&!s.note&&!s.deliverables);
}
function applyCompletedUntil(stages,until){
 const key=String(until||'').trim();if(!key)return stages;
 const idx=stages.findIndex(s=>s.id===key||s.name===key);
 if(idx<0)return stages;
 const now=new Date().toISOString();
 stages.forEach((s,i)=>{
  if(i<=idx){s.status='done';s.updatedAt=now}
  else if(i===idx+1){s.status='doing';s.updatedAt=now}
  else{s.status='todo'}
 });
 return stages;
}
function ensureProject(p){
 if(!p)return p;
 if(typeof p.instructions!=='string')p.instructions='';
 const cat=inferCategory(p.category,p.degree,p.title);
 p.category=cat;
 const meta=PROJECT_CATEGORIES[cat];
 if(typeof p.degree!=='string'||!p.degree.trim())p.degree=meta.defaultDegree;
 if(!Array.isArray(p.stages)||!p.stages.length){p.stages=defaultStages(cat)}
 else if(cat!=='thesis'&&isUntouchedThesisStages(p.stages)){p.stages=defaultStages(cat)}
 if(!Array.isArray(p.logs))p.logs=[];
 return p;
}
function stageProgress(p){
 ensureProject(p);
 const total=p.stages.length,done=p.stages.filter(s=>s.status==='done').length,doing=p.stages.find(s=>s.status==='doing')||p.stages.find(s=>s.status!=='done')||p.stages.at(-1)||null;
 const percent=total?Math.round(done/total*100):0;
 return {total,done,percent,currentStage:doing};
}
function searchProjectDB(d,projectTitle,query=''){
 const q=String(query||'').trim().toLowerCase();
 if(!q)return [];
 const hit=(...parts)=>parts.filter(Boolean).join('\n').toLowerCase().includes(q);
 const own=arr=>(arr||[]).filter(x=>!projectTitle||x.project===projectTitle);
 const out=[];
 for(const f of own(d.kbFiles))if(hit(f.name,f.category,f.note,f.excerpt,(f.tags||[]).join(' ')))out.push({tab:'kb',kind:'文件',project:f.project,title:f.name,sub:[f.category,f.note||f.excerpt].filter(Boolean).join(' · ').slice(0,120)});
 for(const n of own(d.notes))if(hit(n.title,n.content,n.category,(n.tags||[]).join(' '),n.sourceRef))out.push({tab:'kb',kind:'笔记',project:n.project,title:n.title,sub:[n.category,n.content].filter(Boolean).join(' · ').slice(0,120)});
 for(const s of own(d.sources))if(hit(s.title,s.authors,s.year,s.doi,s.url,s.note,s.journal))out.push({tab:'sources',kind:'文献',project:s.project,title:s.title,sub:[s.authors,s.year,s.note].filter(Boolean).join(' · ').slice(0,120)});
 for(const o of own(d.outlines))for(const x of o.items||[])if(hit(x.chapter,x.claim,x.evidence))out.push({tab:'outline',kind:'提纲',project:o.project,title:x.chapter,sub:[x.claim,x.evidence].filter(Boolean).join(' · ').slice(0,120)});
 for(const o of own(d.data))for(const v of o.variables||[])if(hit(v.name,v.definition,v.coding,v.source))out.push({tab:'outline',kind:'数据字典',project:o.project,title:v.name,sub:[v.definition,v.source].filter(Boolean).join(' · ').slice(0,120)});
 for(const p of d.projects.filter(x=>!projectTitle||x.title===projectTitle))for(const l of p.logs||[])if(hit(l.stageName,l.text))out.push({tab:'roadmap',kind:'进展',project:p.title,title:l.stageName||'进度记录',sub:String(l.text||'').slice(0,120)});
 return out.slice(0,30);
}
function read(){
 const d=JSON.parse(localStorage.getItem('research')??'{}')
 for(const k of ['projects','sources','outlines','data','formats','checks','reports','browserTasks','adapters','notes','kbFiles','cases']){
  d[k]??=[]
  if(!Array.isArray(d[k]))throw Error('数据结构异常，停止写入 '+k)
 }
 for(const p of d.projects)ensureProject(p)
 for(const s of d.sources)if(!s.verifiedAt||!s.reviewEvidence)s.verified=false
 return d
}
function locator(s){return /^10\.\d{4,9}\/\S+$/i.test(s.doi)||[s.url,s.doi].some(x=>{try{let u=new URL(x);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password}catch{return false}})}
function sourceAudit(d,project){
 const all=d.sources.filter(s=>s.project===project),seen=new Set(),duplicates=[],missingLocator=[],unverified=[],missingMetadata=[]
 for(const s of all){
  const keys=['title:'+titleKey(s.title)]
  if(doiKey(s))keys.push('doi:'+doiKey(s))
  if(keys.some(k=>seen.has(k))) duplicates.push(s.title)
  keys.forEach(k=>seen.add(k))
  if(!locator(s))missingLocator.push(s.title)
  if(!s.authors?.trim()||!Number.isInteger(s.year)||s.year<1||s.year>new Date().getFullYear()+1)missingMetadata.push(s.title)
  if(!s.verified||!s.verifiedAt||!s.reviewEvidence?.trim())unverified.push(s.title)
 }
 return {project,total:all.length,duplicates,missingLocator,missingMetadata,unverified,ready:all.length>0&&![duplicates,missingLocator,missingMetadata,unverified].some(a=>a.length)}
}
function assess(d,project,required=true){
 const rows=k=>d[k].filter(x=>x.project===project),issues=[],audit=sourceAudit(d,project)
 if(d.projects.filter(p=>p.title===project).length!==1)issues.push('项目不存在或重名')
 if(!audit.total)issues.push('没有文献来源')
 for(const [k,label] of Object.entries({duplicates:'疑似重复',missingLocator:'缺 DOI 或网址',missingMetadata:'缺作者或有效年份',unverified:'尚未核对原文'}))if(audit[k].length)issues.push(label+' '+audit[k].length+' 条')
 const outline=rows('outlines').flatMap(o=>o.items),vars=rows('data').flatMap(o=>o.variables)
 if(!outline.length||outline.some(x=>!x.chapter||!x.claim||!x.evidence||!x.reviewedAt))issues.push('提纲与证据待复核')
 if(!vars.length||vars.some(v=>!v.name||!v.definition||!v.source||!v.coding||!v.reviewedAt))issues.push('变量定义与来源待复核')
 for(const [k,label] of [['formats','格式'],['checks','诚信']]){
  const c=rows(k)[0]
  if(!c?.items.length||!c.items.every((_,i)=>c.done?.[i]))issues.push(label+'清单待逐项核对')
 }
 const p=d.projects.find(x=>x.title===project),detection=evaluateChecks(d,p)
 if(required&&p?.detectionPolicy){
  for(const x of detection)if(x.status!=='低于上限')issues.push((x.type==='aigc'?'AIGC':'查重')+' · '+x.platform+' · '+x.status)
 }else if(required)for(const [t,label] of [['similarity','查重'],['aigc','AIGC']]){
  const r=latestReport(d,d.projects.find(p=>p.title===project),t)
  if(!r?.reviewedAt||!r.reportUrl||!r.provider)issues.push(label+'当前稿件的原报告待登记或复核')
 }
 return {project,detection,ready:!issues.length,issues,requireDetectionReport:required,counts:{sources:audit.total,outlines:outline.length,data:vars.length,formatChecks:rows('formats').length,integrityChecks:rows('checks').length,reports:rows('reports').length},notice:'仅反映本机人工核对记录，不代表检测通过。'}
}
// GENERATED DISCIPLINES FROM SKILL
const majorCatalog = {"010101":["哲学","哲学","哲学类","哲学","同名指南"],"010102":["逻辑学","哲学","哲学类","哲学","共用指南"],"010103K":["宗教学","哲学","哲学类","哲学","共用指南"],"010104T":["伦理学","哲学","哲学类","哲学","共用指南"],"020101":["经济学","经济学","经济学类","经济学","同名指南"],"020102":["经济统计学","经济学","经济学类","经济学","共用指南"],"020103T":["国民经济管理","经济学","经济学类","经济学","共用指南"],"020104T":["资源与环境经济学","经济学","经济学类","经济学","共用指南"],"020105T":["商务经济学","经济学","经济学类","经济学","共用指南"],"020106T":["能源经济","经济学","经济学类","经济学","共用指南"],"020107T":["劳动经济学","经济学","经济学类","经济学","共用指南"],"020108T":["经济工程","经济学","经济学类","经济学","共用指南"],"020109T":["数字经济","经济学","经济学类","经济学","共用指南"],"020110TK":["低空经济与管理","经济学","经济学类","经济学","共用指南"],"020111T":["资源环境审计","经济学","经济学类","经济学","共用指南"],"020201K":["财政学","财政学","财政学类","经济学","同名指南"],"020202":["税收学","财政学","财政学类","经济学","共用指南"],"020203TK":["国际税收","财政学","财政学类","经济学","共用指南"],"020301K":["金融学","金融","金融学类","经济学","共用指南"],"020302":["金融工程","金融","金融学类","经济学","共用指南"],"020303":["保险学","金融","金融学类","经济学","共用指南"],"020304":["投资学","金融","金融学类","经济学","共用指南"],"020305T":["金融数学","金融","金融学类","经济学","共用指南"],"020306T":["信用管理","金融","金融学类","经济学","共用指南"],"020307T":["经济与金融","金融","金融学类","经济学","共用指南"],"020308T":["精算学","金融","金融学类","经济学","共用指南"],"020309T":["互联网金融","金融","金融学类","经济学","共用指南"],"020310T":["金融科技","金融","金融学类","经济学","共用指南"],"020311TK":["金融审计","金融","金融学类","经济学","共用指南"],"020312TK":["数字金融","金融","金融学类","经济学","共用指南"],"020401":["国际经济与贸易","国际商务","经济与贸易类","经济学","共用指南"],"020402":["贸易经济","国际商务","经济与贸易类","经济学","共用指南"],"020403T":["国际经济发展合作","国际商务","经济与贸易类","经济学","共用指南"],"020404TK":["数字贸易","国际商务","经济与贸易类","经济学","共用指南"],"030101K":["法学","法学","法学类","法学","同名指南"],"030102T":["知识产权","法学","法学类","法学","共用指南"],"030103T":["监狱学","法学","法学类","法学","共用指南"],"030104T":["信用风险管理与法律防控","法学","法学类","法学","共用指南"],"030105T":["国际经贸规则","法学","法学类","法学","共用指南"],"030106TK":["司法警察学","法学","法学类","法学","共用指南"],"030107TK":["社区矫正","法学","法学类","法学","共用指南"],"030108TK":["纪检监察","法学","法学类","法学","共用指南"],"030109TK":["国际法","法学","法学类","法学","共用指南"],"030110TK":["司法鉴定学","法学","法学类","法学","共用指南"],"030111TK":["国家安全学","法学","法学类","法学","共用指南"],"030112TK":["海外利益安全","法学","法学类","法学","共用指南"],"030201":["政治学与行政学","政治学","政治学类","法学","共用指南"],"030202":["国际政治","政治学","政治学类","法学","共用指南"],"030203":["外交学","政治学","政治学类","法学","共用指南"],"030204T":["国际事务与国际关系","政治学","政治学类","法学","共用指南"],"030205T":["政治学、经济学与哲学","政治学","政治学类","法学","共用指南"],"030206TK":["国际组织与全球治理","政治学","政治学类","法学","共用指南"],"030301":["社会学","社会学","社会学类","法学","同名指南"],"030302":["社会工作","社会工作","社会学类","法学","同名指南"],"030303T":["人类学","民族学","社会学类","法学","共用指南"],"030304T":["女性学","社会学","社会学类","法学","共用指南"],"030305T":["家政学","社会学","社会学类","法学","共用指南"],"030306T":["老年学","社会学","社会学类","法学","共用指南"],"030307T":["社会政策","社会学","社会学类","法学","共用指南"],"030401":["民族学","民族学","民族学类","法学","同名指南"],"030501":["科学社会主义","马克思主义理论","马克思主义理论类","法学","共用指南"],"030502":["中国共产党历史","马克思主义理论","马克思主义理论类","法学","共用指南"],"030503":["思想政治教育","马克思主义理论","马克思主义理论类","法学","共用指南"],"030504T":["马克思主义理论","马克思主义理论","马克思主义理论类","法学","同名指南"],"030505TK":["工会学","马克思主义理论","马克思主义理论类","法学","共用指南"],"030601K":["治安学","公安学","公安学类","法学","共用指南"],"030602K":["侦查学","公安学","公安学类","法学","共用指南"],"030603K":["边防管理","公安学","公安学类","法学","共用指南"],"030604TK":["禁毒学","公安学","公安学类","法学","共用指南"],"030605TK":["警犬技术","公安学","公安学类","法学","共用指南"],"030606TK":["经济犯罪侦查","公安学","公安学类","法学","共用指南"],"030607TK":["边防指挥","公安学","公安学类","法学","共用指南"],"030608TK":["消防指挥","公安学","公安学类","法学","共用指南"],"030609TK":["警卫学","公安学","公安学类","法学","共用指南"],"030610TK":["公安情报学","公安学","公安学类","法学","共用指南"],"030611TK":["犯罪学","犯罪学","公安学类","法学","同名指南"],"030612TK":["公安管理学","公安学","公安学类","法学","共用指南"],"030613TK":["涉外警务","公安学","公安学类","法学","共用指南"],"030614TK":["国内安全保卫","公安学","公安学类","法学","共用指南"],"030615TK":["警务指挥与战术","公安学","公安学类","法学","共用指南"],"030616TK":["技术侦查学","公安学","公安学类","法学","共用指南"],"030617TK":["海警执法","公安学","公安学类","法学","共用指南"],"030618TK":["公安政治工作","公安学","公安学类","法学","共用指南"],"030619TK":["移民管理","公安学","公安学类","法学","共用指南"],"030620TK":["出入境管理","公安学","公安学类","法学","共用指南"],"030621TK":["反恐警务","公安学","公安学类","法学","共用指南"],"030622TK":["消防政治工作","公安学","公安学类","法学","共用指南"],"030623TK":["铁路警务","公安学","公安学类","法学","共用指南"],"030624TK":["森林消防","公安学","公安学类","法学","共用指南"],"030625TK":["政治安全保卫","公安学","公安学类","法学","共用指南"],"040101":["教育学","教育学","教育学类","教育学","同名指南"],"040102":["科学教育","教育学","教育学类","教育学","共用指南"],"040103":["人文教育","教育学","教育学类","教育学","共用指南"],"040104":["教育技术学","教育学","教育学类","教育学","共用指南"],"040105":["艺术教育","教育学","教育学类","教育学","共用指南"],"040106":["学前教育","教育学","教育学类","教育学","共用指南"],"040107":["小学教育","教育学","教育学类","教育学","共用指南"],"040108":["特殊教育","教育学","教育学类","教育学","共用指南"],"040109T":["华文教育","教育学","教育学类","教育学","共用指南"],"040110TK":["教育康复学","教育学","教育学类","教育学","共用指南"],"040111T":["卫生教育","教育学","教育学类","教育学","共用指南"],"040112T":["认知科学与技术","教育学","教育学类","教育学","共用指南"],"040113T":["融合教育","教育学","教育学类","教育学","共用指南"],"040114TK":["劳动教育","教育学","教育学类","教育学","共用指南"],"040115T":["家庭教育","教育学","教育学类","教育学","共用指南"],"040116TK":["孤独症儿童教育","教育学","教育学类","教育学","共用指南"],"040117TK":["人工智能教育","教育学","教育学类","教育学","共用指南"],"040118T":["婴幼儿发展与健康管理","教育学","教育学类","教育学","共用指南"],"040201":["体育教育","体育学","体育学类","教育学","共用指南"],"040202K":["运动训练","体育学","体育学类","教育学","共用指南"],"040203":["社会体育指导与管理","体育学","体育学类","教育学","共用指南"],"040204K":["武术与民族传统体育","体育学","体育学类","教育学","共用指南"],"040205":["运动人体科学","体育学","体育学类","教育学","共用指南"],"040206T":["运动康复","体育学","体育学类","教育学","共用指南"],"040207T":["休闲体育","体育学","体育学类","教育学","共用指南"],"040208T":["体能训练","体育学","体育学类","教育学","共用指南"],"040209T":["冰雪运动","体育学","体育学类","教育学","共用指南"],"040210TK":["电子竞技运动与管理","体育学","体育学类","教育学","共用指南"],"040211TK":["智能体育工程","体育学","体育学类","教育学","共用指南"],"040212TK":["体育旅游","体育学","体育学类","教育学","共用指南"],"040213T":["运动能力开发","体育学","体育学类","教育学","共用指南"],"040214TK":["足球运动","体育学","体育学类","教育学","共用指南"],"040215TK":["马术运动与管理","体育学","体育学类","教育学","共用指南"],"040216T":["体育康养","体育学","体育学类","教育学","共用指南"],"040217TK":["航空运动","体育学","体育学类","教育学","共用指南"],"040218TK":["太极拳","体育学","体育学类","教育学","共用指南"],"050101":["汉语言文学","汉语言文学","中国语言文学类","文学","同名指南"],"050102":["汉语言","中国语言文学","中国语言文学类","文学","共用指南"],"050103":["汉语国际教育","中国语言文学","中国语言文学类","文学","共用指南"],"050104":["中国少数民族语言文学","中国语言文学","中国语言文学类","文学","共用指南"],"050105":["古典文献学","中国语言文学","中国语言文学类","文学","共用指南"],"050106T":["应用语言学","语言学","中国语言文学类","文学","共用指南"],"050107T":["秘书学","中国语言文学","中国语言文学类","文学","共用指南"],"050108T":["中国语言与文化","中国语言文学","中国语言文学类","文学","共用指南"],"050109T":["手语翻译","中国语言文学","中国语言文学类","文学","共用指南"],"050110T":["数字人文","中国语言文学","中国语言文学类","文学","共用指南"],"050111T":["中国古典学","中国语言文学","中国语言文学类","文学","共用指南"],"050112T":["汉学与中国学","中国语言文学","中国语言文学类","文学","共用指南"],"050113T":["应用中文","中国语言文学","中国语言文学类","文学","共用指南"],"050114TK":["语言科学","中国语言文学","中国语言文学类","文学","共用指南"],"050201":["英语","英语","外国语言文学类","文学","同名指南"],"050202":["俄语","外国语言文学","外国语言文学类","文学","共用指南"],"050203":["德语","外国语言文学","外国语言文学类","文学","共用指南"],"050204":["法语","外国语言文学","外国语言文学类","文学","共用指南"],"050205":["西班牙语","外国语言文学","外国语言文学类","文学","共用指南"],"050206":["阿拉伯语","外国语言文学","外国语言文学类","文学","共用指南"],"050207":["日语","外国语言文学","外国语言文学类","文学","共用指南"],"050208":["波斯语","外国语言文学","外国语言文学类","文学","共用指南"],"050209":["朝鲜语","外国语言文学","外国语言文学类","文学","共用指南"],"050210":["菲律宾语","外国语言文学","外国语言文学类","文学","共用指南"],"050211":["梵语巴利语","外国语言文学","外国语言文学类","文学","共用指南"],"050212":["印度尼西亚语","外国语言文学","外国语言文学类","文学","共用指南"],"050213":["印地语","外国语言文学","外国语言文学类","文学","共用指南"],"050214":["柬埔寨语","外国语言文学","外国语言文学类","文学","共用指南"],"050215":["老挝语","外国语言文学","外国语言文学类","文学","共用指南"],"050216":["缅甸语","外国语言文学","外国语言文学类","文学","共用指南"],"050217":["马来语","外国语言文学","外国语言文学类","文学","共用指南"],"050218":["蒙古语","外国语言文学","外国语言文学类","文学","共用指南"],"050219":["僧伽罗语","外国语言文学","外国语言文学类","文学","共用指南"],"050220":["泰语","外国语言文学","外国语言文学类","文学","共用指南"],"050221":["乌尔都语","外国语言文学","外国语言文学类","文学","共用指南"],"050222":["希伯来语","外国语言文学","外国语言文学类","文学","共用指南"],"050223":["越南语","外国语言文学","外国语言文学类","文学","共用指南"],"050224":["豪萨语","外国语言文学","外国语言文学类","文学","共用指南"],"050225":["斯瓦希里语","外国语言文学","外国语言文学类","文学","共用指南"],"050226":["阿尔巴尼亚语","外国语言文学","外国语言文学类","文学","共用指南"],"050227":["保加利亚语","外国语言文学","外国语言文学类","文学","共用指南"],"050228":["波兰语","外国语言文学","外国语言文学类","文学","共用指南"],"050229":["捷克语","外国语言文学","外国语言文学类","文学","共用指南"],"050230":["斯洛伐克语","外国语言文学","外国语言文学类","文学","共用指南"],"050231":["罗马尼亚语","外国语言文学","外国语言文学类","文学","共用指南"],"050232":["葡萄牙语","外国语言文学","外国语言文学类","文学","共用指南"],"050233":["瑞典语","外国语言文学","外国语言文学类","文学","共用指南"],"050234":["塞尔维亚语","外国语言文学","外国语言文学类","文学","共用指南"],"050235":["土耳其语","外国语言文学","外国语言文学类","文学","共用指南"],"050236":["希腊语","外国语言文学","外国语言文学类","文学","共用指南"],"050237":["匈牙利语","外国语言文学","外国语言文学类","文学","共用指南"],"050238":["意大利语","外国语言文学","外国语言文学类","文学","共用指南"],"050239":["泰米尔语","外国语言文学","外国语言文学类","文学","共用指南"],"050240":["普什图语","外国语言文学","外国语言文学类","文学","共用指南"],"050241":["世界语","外国语言文学","外国语言文学类","文学","共用指南"],"050242":["孟加拉语","外国语言文学","外国语言文学类","文学","共用指南"],"050243":["尼泊尔语","外国语言文学","外国语言文学类","文学","共用指南"],"050244":["克罗地亚语","外国语言文学","外国语言文学类","文学","共用指南"],"050245":["荷兰语","外国语言文学","外国语言文学类","文学","共用指南"],"050246":["芬兰语","外国语言文学","外国语言文学类","文学","共用指南"],"050247":["乌克兰语","外国语言文学","外国语言文学类","文学","共用指南"],"050248":["挪威语","外国语言文学","外国语言文学类","文学","共用指南"],"050249":["丹麦语","外国语言文学","外国语言文学类","文学","共用指南"],"050250":["冰岛语","外国语言文学","外国语言文学类","文学","共用指南"],"050251":["爱尔兰语","外国语言文学","外国语言文学类","文学","共用指南"],"050252":["拉脱维亚语","外国语言文学","外国语言文学类","文学","共用指南"],"050253":["立陶宛语","外国语言文学","外国语言文学类","文学","共用指南"],"050254":["斯洛文尼亚语","外国语言文学","外国语言文学类","文学","共用指南"],"050255":["爱沙尼亚语","外国语言文学","外国语言文学类","文学","共用指南"],"050256":["马耳他语","外国语言文学","外国语言文学类","文学","共用指南"],"050257":["哈萨克语","外国语言文学","外国语言文学类","文学","共用指南"],"050258":["乌兹别克语","外国语言文学","外国语言文学类","文学","共用指南"],"050259":["祖鲁语","外国语言文学","外国语言文学类","文学","共用指南"],"050260":["拉丁语","外国语言文学","外国语言文学类","文学","共用指南"],"050261":["翻译","翻译","外国语言文学类","文学","同名指南"],"050262":["商务英语","英语","外国语言文学类","文学","共用指南"],"050263T":["阿姆哈拉语","外国语言文学","外国语言文学类","文学","共用指南"],"050264T":["吉尔吉斯语","外国语言文学","外国语言文学类","文学","共用指南"],"050265T":["索马里语","外国语言文学","外国语言文学类","文学","共用指南"],"050266T":["土库曼语","外国语言文学","外国语言文学类","文学","共用指南"],"050267T":["加泰罗尼亚语","外国语言文学","外国语言文学类","文学","共用指南"],"050268T":["约鲁巴语","外国语言文学","外国语言文学类","文学","共用指南"],"050269T":["亚美尼亚语","外国语言文学","外国语言文学类","文学","共用指南"],"050270T":["马达加斯加语","外国语言文学","外国语言文学类","文学","共用指南"],"050271T":["格鲁吉亚语","外国语言文学","外国语言文学类","文学","共用指南"],"050272T":["阿塞拜疆语","外国语言文学","外国语言文学类","文学","共用指南"],"050273T":["阿非利卡语","外国语言文学","外国语言文学类","文学","共用指南"],"050274T":["马其顿语","外国语言文学","外国语言文学类","文学","共用指南"],"050275T":["塔吉克语","外国语言文学","外国语言文学类","文学","共用指南"],"050276T":["茨瓦纳语","外国语言文学","外国语言文学类","文学","共用指南"],"050277T":["恩德贝莱语","外国语言文学","外国语言文学类","文学","共用指南"],"050278T":["科摩罗语","外国语言文学","外国语言文学类","文学","共用指南"],"050279T":["克里奥尔语","外国语言文学","外国语言文学类","文学","共用指南"],"050280T":["绍纳语","外国语言文学","外国语言文学类","文学","共用指南"],"050281T":["提格雷尼亚语","外国语言文学","外国语言文学类","文学","共用指南"],"050282T":["白俄罗斯语","外国语言文学","外国语言文学类","文学","共用指南"],"050283T":["毛利语","外国语言文学","外国语言文学类","文学","共用指南"],"050284T":["汤加语","外国语言文学","外国语言文学类","文学","共用指南"],"050285T":["萨摩亚语","外国语言文学","外国语言文学类","文学","共用指南"],"050286T":["库尔德语","外国语言文学","外国语言文学类","文学","共用指南"],"050287T":["比斯拉马语","外国语言文学","外国语言文学类","文学","共用指南"],"050288T":["达里语","外国语言文学","外国语言文学类","文学","共用指南"],"050289T":["德顿语","外国语言文学","外国语言文学类","文学","共用指南"],"050290T":["迪维希语","外国语言文学","外国语言文学类","文学","共用指南"],"050291T":["斐济语","外国语言文学","外国语言文学类","文学","共用指南"],"050292T":["库克群岛毛利语","外国语言文学","外国语言文学类","文学","共用指南"],"050293T":["隆迪语","外国语言文学","外国语言文学类","文学","共用指南"],"050294T":["卢森堡语","外国语言文学","外国语言文学类","文学","共用指南"],"050295T":["卢旺达语","外国语言文学","外国语言文学类","文学","共用指南"],"050296T":["纽埃语","外国语言文学","外国语言文学类","文学","共用指南"],"050297T":["皮金语","外国语言文学","外国语言文学类","文学","共用指南"],"050298T":["切瓦语","外国语言文学","外国语言文学类","文学","共用指南"],"050299T":["塞苏陀语","外国语言文学","外国语言文学类","文学","共用指南"],"050200T":["桑戈语","外国语言文学","外国语言文学类","文学","共用指南"],"0502100T":["语言学","语言学","外国语言文学类","文学","同名指南"],"0502101T":["塔玛齐格特语","外国语言文学","外国语言文学类","文学","共用指南"],"0502102T":["爪哇语","外国语言文学","外国语言文学类","文学","共用指南"],"0502103T":["旁遮普语","外国语言文学","外国语言文学类","文学","共用指南"],"0502104TK":["区域国别学","政治学","外国语言文学类","文学","共用指南"],"0502105T":["法律英语","翻译","外国语言文学类","文学","共用指南"],"0502106TK":["计算语言学","语言学","外国语言文学类","文学","共用指南"],"0502107TK":["语言智能","语言学","外国语言文学类","文学","共用指南"],"050301":["新闻学","新闻传播","新闻传播学类","文学","共用指南"],"050302":["广播电视学","新闻传播","新闻传播学类","文学","共用指南"],"050303":["广告学","新闻传播","新闻传播学类","文学","共用指南"],"050304":["传播学","新闻传播","新闻传播学类","文学","共用指南"],"050305":["编辑出版学","新闻传播","新闻传播学类","文学","共用指南"],"050306T":["网络与新媒体","网络与新媒体","新闻传播学类","文学","同名指南"],"050307T":["数字出版","新闻传播","新闻传播学类","文学","共用指南"],"050308T":["时尚传播","新闻传播","新闻传播学类","文学","共用指南"],"050309T":["国际新闻与传播","新闻传播","新闻传播学类","文学","共用指南"],"050310T":["会展","新闻传播","新闻传播学类","文学","共用指南"],"060101":["历史学","历史学","历史学类","历史学","同名指南"],"060102":["世界史","历史学","历史学类","历史学","共用指南"],"060103":["考古学","考古学","历史学类","历史学","同名指南"],"060104":["文物与博物馆学","考古学","历史学类","历史学","共用指南"],"060105T":["文物保护技术","历史学","历史学类","历史学","共用指南"],"060106T":["外国语言与外国历史","历史学","历史学类","历史学","共用指南"],"060107T":["文化遗产","历史学","历史学类","历史学","共用指南"],"060108T":["古文字学","历史学","历史学类","历史学","共用指南"],"060109T":["科学史","历史学","历史学类","历史学","共用指南"],"070101":["数学与应用数学","数学","数学类","理学","共用指南"],"070102":["信息与计算科学","数学","数学类","理学","共用指南"],"070103T":["数理基础科学","数学","数学类","理学","共用指南"],"070104T":["数据计算及应用","数学","数学类","理学","共用指南"],"070105TK":["智能计算","数学","数学类","理学","共用指南"],"070201":["物理学","物理学","物理学类","理学","同名指南"],"070202":["应用物理学","物理学","物理学类","理学","共用指南"],"070203":["核物理","物理学","物理学类","理学","共用指南"],"070204T":["声学","物理学","物理学类","理学","共用指南"],"070205T":["系统科学与工程","物理学","物理学类","理学","共用指南"],"070206T":["量子信息科学","物理学","物理学类","理学","共用指南"],"070301":["化学","化学","化学类","理学","同名指南"],"070302":["应用化学","化学","化学类","理学","共用指南"],"070303T":["化学生物学","化学","化学类","理学","共用指南"],"070304T":["分子科学与工程","化学","化学类","理学","共用指南"],"070305T":["能源化学","化学","化学类","理学","共用指南"],"070306T":["化学测量学与技术","化学","化学类","理学","共用指南"],"070307T":["资源化学","化学","化学类","理学","共用指南"],"070401":["天文学","天文学","天文学类","理学","同名指南"],"070501":["地理科学","地理科学","地理科学类","理学","同名指南"],"070502":["自然地理与资源环境","地理科学","地理科学类","理学","共用指南"],"070503":["人文地理与城乡规划","地理科学","地理科学类","理学","共用指南"],"070504":["地理信息科学","地理科学","地理科学类","理学","共用指南"],"070601":["大气科学","大气科学","大气科学类","理学","同名指南"],"070602":["应用气象学","大气科学","大气科学类","理学","共用指南"],"070603T":["气象技术与工程","大气科学","大气科学类","理学","共用指南"],"070604T":["地球系统科学","大气科学","大气科学类","理学","共用指南"],"070701":["海洋科学","海洋科学","海洋科学类","理学","同名指南"],"070702":["海洋技术","海洋科学","海洋科学类","理学","共用指南"],"070703T":["海洋资源与环境","海洋科学","海洋科学类","理学","共用指南"],"070704T":["军事海洋学","海洋科学","海洋科学类","理学","共用指南"],"070705T":["海洋科学与技术","海洋科学","海洋科学类","理学","共用指南"],"070801":["地球物理学","地球物理学","地球物理学类","理学","同名指南"],"070802":["空间科学与技术","地球物理学","地球物理学类","理学","共用指南"],"070803T":["防灾减灾科学与工程","地球物理学","地球物理学类","理学","共用指南"],"070804TK":["行星科学","地球物理学","地球物理学类","理学","共用指南"],"070901":["地质学","地质学","地质学类","理学","同名指南"],"070902":["地球化学","地质学","地质学类","理学","共用指南"],"070903T":["地球信息科学与技术","地质学","地质学类","理学","共用指南"],"070904T":["古生物学","地质学","地质学类","理学","共用指南"],"071001":["生物科学","生物科学","生物科学类","理学","同名指南"],"071002":["生物技术","生物科学","生物科学类","理学","共用指南"],"071003":["生物信息学","生物科学","生物科学类","理学","共用指南"],"071004":["生态学","生态学","生物科学类","理学","同名指南"],"071005T":["整合科学","生物科学","生物科学类","理学","共用指南"],"071006T":["神经科学","生物科学","生物科学类","理学","共用指南"],"071101":["心理学","心理学","心理学类","理学","同名指南"],"071102":["应用心理学","心理学","心理学类","理学","共用指南"],"071103TK":["心理、脑与认知科学","心理学","心理学类","理学","共用指南"],"071201":["统计学","统计学","统计学类","理学","同名指南"],"071202":["应用统计学","统计学","统计学类","理学","共用指南"],"071203T":["数据科学","数据科学","统计学类","理学","同名指南"],"071204T":["生物统计学","统计学","统计学类","理学","共用指南"],"080101":["理论与应用力学","力学","力学类","工学","共用指南"],"080102":["工程力学","力学","力学类","工学","共用指南"],"080201":["机械工程","机械工程","机械类","工学","同名指南"],"080202":["机械设计制造及其自动化","机械工程","机械类","工学","共用指南"],"080203":["材料成型及控制工程","机械工程","机械类","工学","共用指南"],"080204":["机械电子工程","机械工程","机械类","工学","共用指南"],"080205":["工业设计","工业设计","机械类","工学","同名指南"],"080206":["过程装备与控制工程","机械工程","机械类","工学","共用指南"],"080207":["车辆工程","车辆工程","机械类","工学","同名指南"],"080208":["汽车服务工程","机械工程","机械类","工学","共用指南"],"080209T":["机械工艺技术","机械工程","机械类","工学","共用指南"],"080210T":["微机电系统工程","机械工程","机械类","工学","共用指南"],"080211T":["机电技术教育","机械工程","机械类","工学","共用指南"],"080212T":["汽车维修工程教育","机械工程","机械类","工学","共用指南"],"080213T":["智能制造工程","智能制造","机械类","工学","共用指南"],"080214T":["智能车辆工程","车辆工程","机械类","工学","共用指南"],"080215T":["仿生科学与工程","机械工程","机械类","工学","共用指南"],"080216T":["新能源汽车工程","车辆工程","机械类","工学","共用指南"],"080217T":["增材制造工程","机械工程","机械类","工学","共用指南"],"080218T":["智能交互设计","机械工程","机械类","工学","共用指南"],"080219T":["应急装备技术与工程","机械工程","机械类","工学","共用指南"],"080220T":["农林智能装备工程","农业工程","机械类","工学","共用指南"],"080221T":["真空工程与技术","机械工程","机械类","工学","共用指南"],"080301":["测控技术与仪器","仪器科学","仪器类","工学","共用指南"],"080302T":["精密仪器","仪器科学","仪器类","工学","共用指南"],"080303T":["智能感知工程","仪器科学","仪器类","工学","共用指南"],"080401":["材料科学与工程","材料工程","材料类","工学","共用指南"],"080402":["材料物理","材料工程","材料类","工学","共用指南"],"080403":["材料化学","材料工程","材料类","工学","共用指南"],"080404":["冶金工程","材料工程","材料类","工学","共用指南"],"080405":["金属材料工程","材料工程","材料类","工学","共用指南"],"080406":["无机非金属材料工程","材料工程","材料类","工学","共用指南"],"080407":["高分子材料与工程","材料工程","材料类","工学","共用指南"],"080408":["复合材料与工程","材料工程","材料类","工学","共用指南"],"080409T":["粉体材料科学与工程","材料工程","材料类","工学","共用指南"],"080410T":["宝石及材料工艺学","材料工程","材料类","工学","共用指南"],"080411T":["焊接技术与工程","材料工程","材料类","工学","共用指南"],"080412T":["功能材料","材料工程","材料类","工学","共用指南"],"080413T":["纳米材料与技术","材料工程","材料类","工学","共用指南"],"080414T":["新能源材料与器件","材料工程","材料类","工学","共用指南"],"080415T":["材料设计科学与工程","材料工程","材料类","工学","共用指南"],"080416T":["复合材料成型工程","材料工程","材料类","工学","共用指南"],"080417T":["智能材料与结构","材料工程","材料类","工学","共用指南"],"080418T":["光电信息材料与器件","材料工程","材料类","工学","共用指南"],"080419T":["生物材料","材料工程","材料类","工学","共用指南"],"080420T":["材料智能技术","材料工程","材料类","工学","共用指南"],"080421T":["电子信息材料","材料工程","材料类","工学","共用指南"],"080422T":["软物质科学与工程","材料工程","材料类","工学","共用指南"],"080423T":["稀土材料科学与工程","材料工程","材料类","工学","共用指南"],"080501":["能源与动力工程","能源动力","能源动力类","工学","共用指南"],"080502T":["能源与环境系统工程","能源动力","能源动力类","工学","共用指南"],"080503T":["新能源科学与工程","能源动力","能源动力类","工学","共用指南"],"080504T":["储能科学与工程","能源动力","能源动力类","工学","共用指南"],"080505T":["能源服务工程","能源动力","能源动力类","工学","共用指南"],"080506TK":["氢能科学与工程","能源动力","能源动力类","工学","共用指南"],"080507TK":["可持续能源","能源动力","能源动力类","工学","共用指南"],"080508T":["能源科学与工程","能源动力","能源动力类","工学","共用指南"],"080601":["电气工程及其自动化","电气工程","电气类","工学","共用指南"],"080602T":["智能电网信息工程","电气工程","电气类","工学","共用指南"],"080603T":["光源与照明","电气工程","电气类","工学","共用指南"],"080604T":["电气工程与智能控制","电气工程","电气类","工学","共用指南"],"080605T":["电机电器智能化","电气工程","电气类","工学","共用指南"],"080606T":["电缆工程","电气工程","电气类","工学","共用指南"],"080607T":["能源互联网工程","电气工程","电气类","工学","共用指南"],"080608TK":["智慧能源工程","电气工程","电气类","工学","共用指南"],"080609T":["电动载运工程","电气工程","电气类","工学","共用指南"],"080610TK":["大功率半导体科学与工程","电气工程","电气类","工学","共用指南"],"080701":["电子信息工程","电子信息","电子信息类","工学","共用指南"],"080702":["电子科学与技术","电子信息","电子信息类","工学","共用指南"],"080703":["通信工程","通信工程","电子信息类","工学","同名指南"],"080704":["微电子科学与工程","电子信息","电子信息类","工学","共用指南"],"080705":["光电信息科学与工程","电子信息","电子信息类","工学","共用指南"],"080706":["信息工程","电子信息","电子信息类","工学","共用指南"],"080707T":["广播电视工程","电子信息","电子信息类","工学","共用指南"],"080708T":["水声工程","电子信息","电子信息类","工学","共用指南"],"080709T":["电子封装技术","电子信息","电子信息类","工学","共用指南"],"080710T":["集成电路设计与集成系统","集成电路","电子信息类","工学","共用指南"],"080711T":["医学信息工程","电子信息","电子信息类","工学","共用指南"],"080712T":["电磁场与无线技术","电子信息","电子信息类","工学","共用指南"],"080713T":["电波传播与天线","电子信息","电子信息类","工学","共用指南"],"080714T":["电子信息科学与技术","电子信息","电子信息类","工学","共用指南"],"080715T":["电信工程及管理","电子信息","电子信息类","工学","共用指南"],"080716T":["应用电子技术教育","电子信息","电子信息类","工学","共用指南"],"080717T":["人工智能","人工智能","电子信息类","工学","同名指南"],"080718T":["海洋信息工程","电子信息","电子信息类","工学","共用指南"],"080719T":["柔性电子学","电子信息","电子信息类","工学","共用指南"],"080720T":["智能测控工程","电子信息","电子信息类","工学","共用指南"],"080721T":["智能视觉工程","电子信息","电子信息类","工学","共用指南"],"080722T":["智能视听工程","电子信息","电子信息类","工学","共用指南"],"080723TK":["半导体工艺与装备","电子信息","电子信息类","工学","共用指南"],"080801":["自动化","自动化","自动化类","工学","同名指南"],"080802T":["轨道交通信号与控制","自动化","自动化类","工学","共用指南"],"080803T":["机器人工程","机器人工程","自动化类","工学","同名指南"],"080804T":["邮政工程","自动化","自动化类","工学","共用指南"],"080805T":["核电技术与控制工程","自动化","自动化类","工学","共用指南"],"080806T":["智能装备与系统","自动化","自动化类","工学","共用指南"],"080807T":["工业智能","人工智能","自动化类","工学","共用指南"],"080808T":["智能工程与创意设计","自动化","自动化类","工学","共用指南"],"080901":["计算机科学与技术","计算机","计算机类","工学","共用指南"],"080902":["软件工程","软件工程","计算机类","工学","同名指南"],"080903":["网络工程","计算机","计算机类","工学","共用指南"],"080904K":["信息安全","信息安全","计算机类","工学","同名指南"],"080905":["物联网工程","物联网","计算机类","工学","共用指南"],"080906":["数字媒体技术","计算机","计算机类","工学","共用指南"],"080907T":["智能科学与技术","人工智能","计算机类","工学","共用指南"],"080908T":["空间信息与数字技术","计算机","计算机类","工学","共用指南"],"080909T":["电子与计算机工程","计算机","计算机类","工学","共用指南"],"080910T":["数据科学与大数据技术","数据科学","计算机类","工学","共用指南"],"080911TK":["网络空间安全","信息安全","计算机类","工学","共用指南"],"080912T":["新媒体技术","计算机","计算机类","工学","共用指南"],"080913T":["电影制作","计算机","计算机类","工学","共用指南"],"080914TK":["保密技术","计算机","计算机类","工学","共用指南"],"080915T":["服务科学与工程","计算机","计算机类","工学","共用指南"],"080916T":["虚拟现实技术","计算机","计算机类","工学","共用指南"],"080917T":["区块链工程","计算机","计算机类","工学","共用指南"],"080918TK":["密码科学与技术","计算机","计算机类","工学","共用指南"],"080919T":["工业软件","计算机","计算机类","工学","共用指南"],"081001":["土木工程","土木工程","土木类","工学","同名指南"],"081002":["建筑环境与能源应用工程","土木工程","土木类","工学","共用指南"],"081003":["给排水科学与工程","土木工程","土木类","工学","共用指南"],"081004":["建筑电气与智能化","土木工程","土木类","工学","共用指南"],"081005T":["城市地下空间工程","土木工程","土木类","工学","共用指南"],"081006T":["道路桥梁与渡河工程","土木工程","土木类","工学","共用指南"],"081007T":["铁道工程","土木工程","土木类","工学","共用指南"],"081008T":["智能建造","土木工程","土木类","工学","共用指南"],"081009T":["土木、水利与海洋工程","土木工程","土木类","工学","共用指南"],"081010T":["土木、水利与交通工程","土木工程","土木类","工学","共用指南"],"081011T":["城市水系统工程","土木工程","土木类","工学","共用指南"],"081012T":["智能建造与智慧交通","土木工程","土木类","工学","共用指南"],"081013T":["工程软件","土木工程","土木类","工学","共用指南"],"081014T":["城市更新","土木工程","土木类","工学","共用指南"],"081101":["水利水电工程","水利工程","水利类","工学","共用指南"],"081102":["水文与水资源工程","水利工程","水利类","工学","共用指南"],"081103":["港口航道与海岸工程","水利工程","水利类","工学","共用指南"],"081104T":["水务工程","水利工程","水利类","工学","共用指南"],"081105T":["水利科学与工程","水利工程","水利类","工学","共用指南"],"081106T":["智慧水利","水利工程","水利类","工学","共用指南"],"081201":["测绘工程","测绘工程","测绘类","工学","同名指南"],"081202":["遥感科学与技术","测绘工程","测绘类","工学","共用指南"],"081203T":["导航工程","测绘工程","测绘类","工学","共用指南"],"081204T":["地理国情监测","测绘工程","测绘类","工学","共用指南"],"081205T":["地理空间信息工程","测绘工程","测绘类","工学","共用指南"],"081206TK":["时空信息工程","测绘工程","测绘类","工学","共用指南"],"081301":["化学工程与工艺","化学工程","化工与制药类","工学","共用指南"],"081302":["制药工程","化学工程","化工与制药类","工学","共用指南"],"081303T":["资源循环科学与工程","化学工程","化工与制药类","工学","共用指南"],"081304T":["能源化学工程","化学工程","化工与制药类","工学","共用指南"],"081305T":["化学工程与工业生物工程","化学工程","化工与制药类","工学","共用指南"],"081306T":["化工安全工程","化学工程","化工与制药类","工学","共用指南"],"081307T":["涂料工程","化学工程","化工与制药类","工学","共用指南"],"081308T":["精细化工","化学工程","化工与制药类","工学","共用指南"],"081309T":["智能分子工程","化学工程","化工与制药类","工学","共用指南"],"081401":["地质工程","地质工程","地质类","工学","同名指南"],"081402":["勘查技术与工程","地质工程","地质类","工学","共用指南"],"081403K":["资源勘查工程","地质工程","地质类","工学","共用指南"],"081404T":["地下水科学与工程","地质工程","地质类","工学","共用指南"],"081405T":["旅游地学与规划工程","地质工程","地质类","工学","共用指南"],"081406T":["智能地球探测","地质工程","地质类","工学","共用指南"],"081407T":["资源环境大数据工程","地质工程","地质类","工学","共用指南"],"081501":["采矿工程","矿业工程","矿业类","工学","共用指南"],"081502":["石油工程","矿业工程","矿业类","工学","共用指南"],"081503":["矿物加工工程","矿业工程","矿业类","工学","共用指南"],"081504":["油气储运工程","矿业工程","矿业类","工学","共用指南"],"081505T":["矿物资源工程","矿业工程","矿业类","工学","共用指南"],"081506T":["海洋油气工程","矿业工程","矿业类","工学","共用指南"],"081507T":["智能采矿工程","矿业工程","矿业类","工学","共用指南"],"081508TK":["碳储科学与工程","矿业工程","矿业类","工学","共用指南"],"081509TK":["稀土科学与工程","矿业工程","矿业类","工学","共用指南"],"081601":["纺织工程","纺织工程","纺织类","工学","同名指南"],"081602":["服装设计与工程","纺织工程","纺织类","工学","共用指南"],"081603T":["非织造材料与工程","纺织工程","纺织类","工学","共用指南"],"081604T":["服装设计与工艺教育","纺织工程","纺织类","工学","共用指南"],"081605T":["丝绸设计与工程","纺织工程","纺织类","工学","共用指南"],"081606T":["纤维科学与智能制造","纺织工程","纺织类","工学","共用指南"],"081701":["轻化工程","轻工技术","轻工类","工学","共用指南"],"081702":["包装工程","轻工技术","轻工类","工学","共用指南"],"081703":["印刷工程","轻工技术","轻工类","工学","共用指南"],"081704T":["香料香精技术与工程","轻工技术","轻工类","工学","共用指南"],"081705T":["化妆品技术与工程","轻工技术","轻工类","工学","共用指南"],"081706TK":["生物质能源与材料","轻工技术","轻工类","工学","共用指南"],"081707T":["生物质技术与工程","轻工技术","轻工类","工学","共用指南"],"081801":["交通运输","交通运输","交通运输类","工学","同名指南"],"081802":["交通工程","交通运输","交通运输类","工学","共用指南"],"081803K":["航海技术","交通运输","交通运输类","工学","共用指南"],"081804K":["轮机工程","交通运输","交通运输类","工学","共用指南"],"081805K":["飞行技术","交通运输","交通运输类","工学","共用指南"],"081806T":["交通设备与控制工程","交通运输","交通运输类","工学","共用指南"],"081807T":["救助与打捞工程","交通运输","交通运输类","工学","共用指南"],"081808TK":["船舶电子电气工程","交通运输","交通运输类","工学","共用指南"],"081809T":["轨道交通电气与控制","交通运输","交通运输类","工学","共用指南"],"081810T":["邮轮工程与管理","交通运输","交通运输类","工学","共用指南"],"081811T":["智慧交通","交通运输","交通运输类","工学","共用指南"],"081812T":["智能运输工程","交通运输","交通运输类","工学","共用指南"],"081813T":["交通能源融合工程","交通运输","交通运输类","工学","共用指南"],"081901":["船舶与海洋工程","海洋工程","海洋工程类","工学","共用指南"],"081902T":["海洋工程与技术","海洋工程","海洋工程类","工学","共用指南"],"081903T":["海洋资源开发技术","海洋工程","海洋工程类","工学","共用指南"],"081904T":["海洋机器人","海洋工程","海洋工程类","工学","共用指南"],"081905T":["智慧海洋技术","海洋工程","海洋工程类","工学","共用指南"],"081906T":["智能海洋装备","海洋工程","海洋工程类","工学","共用指南"],"081907T":["海洋智能与无人技术","海洋工程","海洋工程类","工学","共用指南"],"082001":["航空航天工程","航空航天","航空航天类","工学","共用指南"],"082002":["飞行器设计与工程","航空航天","航空航天类","工学","共用指南"],"082003":["飞行器制造工程","航空航天","航空航天类","工学","共用指南"],"082004":["飞行器动力工程","航空航天","航空航天类","工学","共用指南"],"082005":["飞行器环境与生命保障工程","航空航天","航空航天类","工学","共用指南"],"082006T":["飞行器质量与可靠性","航空航天","航空航天类","工学","共用指南"],"082007T":["飞行器适航技术","航空航天","航空航天类","工学","共用指南"],"082008T":["飞行器控制与信息工程","航空航天","航空航天类","工学","共用指南"],"082009T":["无人驾驶航空器系统工程","航空航天","航空航天类","工学","共用指南"],"082010T":["智能飞行器技术","航空航天","航空航天类","工学","共用指南"],"082011T":["空天智能电推进技术","航空航天","航空航天类","工学","共用指南"],"082012T":["飞行器运维工程","航空航天","航空航天类","工学","共用指南"],"082101":["武器系统与工程","工程伦理与科技史","兵器类","工学","共用指南"],"082102":["武器发射工程","工程伦理与科技史","兵器类","工学","共用指南"],"082103":["探测制导与控制技术","工程伦理与科技史","兵器类","工学","共用指南"],"082104":["弹药工程与爆炸技术","工程伦理与科技史","兵器类","工学","共用指南"],"082105":["特种能源技术与工程","工程伦理与科技史","兵器类","工学","共用指南"],"082106":["装甲车辆工程","工程伦理与科技史","兵器类","工学","共用指南"],"082107":["信息对抗技术","工程伦理与科技史","兵器类","工学","共用指南"],"082108T":["智能无人系统技术","工程伦理与科技史","兵器类","工学","共用指南"],"082201":["核工程与核技术","核工程公共政策","核工程类","工学","共用指南"],"082202":["辐射防护与核安全","核工程公共政策","核工程类","工学","共用指南"],"082203":["工程物理","核工程公共政策","核工程类","工学","共用指南"],"082204":["核化工与核燃料工程","核工程公共政策","核工程类","工学","共用指南"],"082301":["农业工程","农业工程","农业工程类","工学","同名指南"],"082302":["农业机械化及其自动化","农业工程","农业工程类","工学","共用指南"],"082303":["农业电气化","农业工程","农业工程类","工学","共用指南"],"082304":["农业建筑环境与能源工程","农业工程","农业工程类","工学","共用指南"],"082305":["农业水利工程","农业工程","农业工程类","工学","共用指南"],"082306T":["土地整治工程","农业工程","农业工程类","工学","共用指南"],"082307T":["农业智能装备工程","农业工程","农业工程类","工学","共用指南"],"082308T":["农业机器人","农业工程","农业工程类","工学","共用指南"],"082401":["森林工程","林业工程","林业工程类","工学","共用指南"],"082402":["木材科学与工程","林业工程","林业工程类","工学","共用指南"],"082403":["林产化工","林业工程","林业工程类","工学","共用指南"],"082404T":["家具设计与工程","林业工程","林业工程类","工学","共用指南"],"082405T":["木结构建筑与材料","林业工程","林业工程类","工学","共用指南"],"082501":["环境科学与工程","环境工程","环境科学与工程类","工学","共用指南"],"082502":["环境工程","环境工程","环境科学与工程类","工学","同名指南"],"082503":["环境科学","环境工程","环境科学与工程类","工学","共用指南"],"082504":["环境生态工程","环境工程","环境科学与工程类","工学","共用指南"],"082505T":["环保设备工程","环境工程","环境科学与工程类","工学","共用指南"],"082506T":["资源环境科学","环境工程","环境科学与工程类","工学","共用指南"],"082507T":["水质科学与技术","环境工程","环境科学与工程类","工学","共用指南"],"082601":["生物医学工程","生物医学工程","生物医学工程类","工学","同名指南"],"082602T":["假肢矫形工程","生物医学工程","生物医学工程类","工学","共用指南"],"082603T":["临床工程技术","生物医学工程","生物医学工程类","工学","共用指南"],"082604T":["康复工程","生物医学工程","生物医学工程类","工学","共用指南"],"082605T":["健康科学与技术","生物医学工程","生物医学工程类","工学","共用指南"],"082701":["食品科学与工程","食品工程","食品科学与工程类","工学","共用指南"],"082702":["食品质量与安全","食品工程","食品科学与工程类","工学","共用指南"],"082703":["粮食工程","食品工程","食品科学与工程类","工学","共用指南"],"082704":["乳品工程","食品工程","食品科学与工程类","工学","共用指南"],"082705":["酿酒工程","食品工程","食品科学与工程类","工学","共用指南"],"082706T":["葡萄与葡萄酒工程","食品工程","食品科学与工程类","工学","共用指南"],"082707T":["食品营养与检验教育","食品工程","食品科学与工程类","工学","共用指南"],"082708T":["烹饪与营养教育","食品工程","食品科学与工程类","工学","共用指南"],"082709T":["食品安全与检测","食品工程","食品科学与工程类","工学","共用指南"],"082710T":["食品营养与健康","食品工程","食品科学与工程类","工学","共用指南"],"082711T":["食用菌科学与工程","食品工程","食品科学与工程类","工学","共用指南"],"082712T":["白酒酿造工程","食品工程","食品科学与工程类","工学","共用指南"],"082713T":["咖啡科学与工程","食品工程","食品科学与工程类","工学","共用指南"],"082801":["建筑学","建筑学","建筑类","工学","同名指南"],"082802":["城乡规划","建筑学","建筑类","工学","共用指南"],"082803":["风景园林","建筑学","建筑类","工学","共用指南"],"082804T":["历史建筑保护工程","建筑学","建筑类","工学","共用指南"],"082805T":["人居环境科学与技术","建筑学","建筑类","工学","共用指南"],"082806T":["城市设计","建筑学","建筑类","工学","共用指南"],"082807T":["智慧建筑与建造","建筑学","建筑类","工学","共用指南"],"082808T":["智慧景观营造","建筑学","建筑类","工学","共用指南"],"082901":["安全工程","安全工程","安全科学与工程类","工学","同名指南"],"082902T":["应急技术与管理","安全工程","安全科学与工程类","工学","共用指南"],"082903T":["职业卫生工程","安全工程","安全科学与工程类","工学","共用指南"],"082904T":["安全生产监管","安全工程","安全科学与工程类","工学","共用指南"],"082905TK":["智慧应急","安全工程","安全科学与工程类","工学","共用指南"],"083001":["生物工程","生物工程文献评价","生物工程类","工学","共用指南"],"083002T":["生物制药","生物工程文献评价","生物工程类","工学","共用指南"],"083003T":["合成生物学","生物工程文献评价","生物工程类","工学","共用指南"],"083004T":["生物制造","生物工程文献评价","生物工程类","工学","共用指南"],"083101K":["刑事科学技术","公共安全治理","公安技术类","工学","共用指南"],"083102K":["消防工程","公共安全治理","公安技术类","工学","共用指南"],"083103TK":["交通管理工程","公共安全治理","公安技术类","工学","共用指南"],"083104TK":["安全防范工程","公共安全治理","公安技术类","工学","共用指南"],"083105TK":["公安视听技术","公共安全治理","公安技术类","工学","共用指南"],"083106TK":["抢险救援指挥与技术","公共安全治理","公安技术类","工学","共用指南"],"083107TK":["火灾勘查","公共安全治理","公安技术类","工学","共用指南"],"083108TK":["网络安全与执法","公共安全治理","公安技术类","工学","共用指南"],"083109TK":["核生化消防","公共安全治理","公安技术类","工学","共用指南"],"083110TK":["海警舰艇指挥与技术","公共安全治理","公安技术类","工学","共用指南"],"083111TK":["数据警务技术","公共安全治理","公安技术类","工学","共用指南"],"083112TK":["食品药品环境犯罪侦查技术","公共安全治理","公安技术类","工学","共用指南"],"083113TK":["低空安全管理","公共安全治理","公安技术类","工学","共用指南"],"090101":["农学","农学","植物生产类","农学","同名指南"],"090102":["园艺","农学","植物生产类","农学","共用指南"],"090103":["植物保护","农学","植物生产类","农学","共用指南"],"090104":["植物科学与技术","农学","植物生产类","农学","共用指南"],"090105":["种子科学与工程","农学","植物生产类","农学","共用指南"],"090106":["设施农业科学与工程","农学","植物生产类","农学","共用指南"],"090107T":["茶学","农学","植物生产类","农学","共用指南"],"090108T":["烟草","农学","植物生产类","农学","共用指南"],"090109T":["应用生物科学","农学","植物生产类","农学","共用指南"],"090110T":["农艺教育","农学","植物生产类","农学","共用指南"],"090111T":["园艺教育","农学","植物生产类","农学","共用指南"],"090112T":["智慧农业","农学","植物生产类","农学","共用指南"],"090113T":["菌物科学与工程","农学","植物生产类","农学","共用指南"],"090114T":["农药化肥","农学","植物生产类","农学","共用指南"],"090115T":["生物农药科学与工程","农学","植物生产类","农学","共用指南"],"090116TK":["生物育种科学","农学","植物生产类","农学","共用指南"],"090117TK":["生物育种技术","农学","植物生产类","农学","共用指南"],"090201":["农业资源与环境","生态学","自然保护与环境生态类","农学","共用指南"],"090202":["野生动物与自然保护区管理","生态学","自然保护与环境生态类","农学","共用指南"],"090203":["水土保持与荒漠化防治","生态学","自然保护与环境生态类","农学","共用指南"],"090204T":["生物质科学与工程","生态学","自然保护与环境生态类","农学","共用指南"],"090205T":["土地科学与技术","生态学","自然保护与环境生态类","农学","共用指南"],"090206T":["湿地保护与恢复","生态学","自然保护与环境生态类","农学","共用指南"],"090207TK":["国家公园建设与管理","生态学","自然保护与环境生态类","农学","共用指南"],"090208TK":["生态修复学","生态学","自然保护与环境生态类","农学","共用指南"],"090209T":["盐碱地科学与工程","生态学","自然保护与环境生态类","农学","共用指南"],"090301":["动物科学","动物科学","动物生产类","农学","同名指南"],"090302T":["蚕学","动物科学","动物生产类","农学","共用指南"],"090303T":["蜂学","动物科学","动物生产类","农学","共用指南"],"090304T":["经济动物学","动物科学","动物生产类","农学","共用指南"],"090305T":["马业科学","动物科学","动物生产类","农学","共用指南"],"090306T":["饲料工程","动物科学","动物生产类","农学","共用指南"],"090307T":["智慧牧业科学与工程","动物科学","动物生产类","农学","共用指南"],"090401":["动物医学","动物医学","动物医学类","农学","同名指南"],"090402":["动物药学","动物医学","动物医学类","农学","共用指南"],"090403T":["动植物检疫","动物医学","动物医学类","农学","共用指南"],"090404T":["实验动物学","动物医学","动物医学类","农学","共用指南"],"090405T":["中兽医学","动物医学","动物医学类","农学","共用指南"],"090406TK":["兽医公共卫生","动物医学","动物医学类","农学","共用指南"],"090501":["林学","林学","林学类","农学","同名指南"],"090502":["园林","林学","林学类","农学","共用指南"],"090503":["森林保护","林学","林学类","农学","共用指南"],"090504T":["经济林","林学","林学类","农学","共用指南"],"090505T":["智慧林业","林学","林学类","农学","共用指南"],"090601":["水产养殖学","水产学","水产类","农学","共用指南"],"090602":["海洋渔业科学与技术","水产学","水产类","农学","共用指南"],"090603T":["水族科学与技术","水产学","水产类","农学","共用指南"],"090604TK":["水生动物医学","水产学","水产类","农学","共用指南"],"090605T":["智慧渔业","水产学","水产类","农学","共用指南"],"090701":["草业科学","草学","草学类","农学","共用指南"],"090702T":["草坪科学与工程","草学","草学类","农学","共用指南"],"100101K":["基础医学","基础医学","基础医学类","医学","同名指南"],"100102TK":["生物医学","基础医学","基础医学类","医学","共用指南"],"100103T":["生物医学科学","基础医学","基础医学类","医学","共用指南"],"100201K":["临床医学","医学","临床医学类","医学","共用指南"],"100202TK":["麻醉学","医学","临床医学类","医学","共用指南"],"100203TK":["医学影像学","医学","临床医学类","医学","共用指南"],"100204TK":["眼视光医学","医学","临床医学类","医学","共用指南"],"100205TK":["精神医学","医学","临床医学类","医学","共用指南"],"100206TK":["放射医学","医学","临床医学类","医学","共用指南"],"100207TK":["儿科学","医学","临床医学类","医学","共用指南"],"100301K":["口腔医学","口腔医学","口腔医学类","医学","同名指南"],"100401K":["预防医学","公共卫生","公共卫生与预防医学类","医学","共用指南"],"100402":["食品卫生与营养学","公共卫生","公共卫生与预防医学类","医学","共用指南"],"100403TK":["妇幼保健医学","公共卫生","公共卫生与预防医学类","医学","共用指南"],"100404TK":["卫生监督","公共卫生","公共卫生与预防医学类","医学","共用指南"],"100405TK":["全球健康学","公共卫生","公共卫生与预防医学类","医学","共用指南"],"100406T":["运动与公共健康","公共卫生","公共卫生与预防医学类","医学","共用指南"],"100501K":["中医学","中医学","中医学类","医学","同名指南"],"100502K":["针灸推拿学","中医学","中医学类","医学","共用指南"],"100503K":["藏医学","中医学","中医学类","医学","共用指南"],"100504K":["蒙医学","中医学","中医学类","医学","共用指南"],"100505K":["维医学","中医学","中医学类","医学","共用指南"],"100506K":["壮医学","中医学","中医学类","医学","共用指南"],"100507K":["哈医学","中医学","中医学类","医学","共用指南"],"100508TK":["傣医学","中医学","中医学类","医学","共用指南"],"100509TK":["回医学","中医学","中医学类","医学","共用指南"],"100510TK":["中医康复学","中医学","中医学类","医学","共用指南"],"100511TK":["中医养生学","中医学","中医学类","医学","共用指南"],"100512TK":["中医儿科学","中医学","中医学类","医学","共用指南"],"100513TK":["中医骨伤科学","中医学","中医学类","医学","共用指南"],"100601K":["中西医临床医学","中西医结合","中西医结合类","医学","共用指南"],"100701":["药学","药学","药学类","医学","同名指南"],"100702":["药物制剂","药学","药学类","医学","共用指南"],"100703TK":["临床药学","药学","药学类","医学","共用指南"],"100704T":["药事管理","药学","药学类","医学","共用指南"],"100705T":["药物分析","药学","药学类","医学","共用指南"],"100706T":["药物化学","药学","药学类","医学","共用指南"],"100707T":["海洋药学","药学","药学类","医学","共用指南"],"100708T":["化妆品科学与技术","药学","药学类","医学","共用指南"],"100709TK":["药物经济与管理","药学","药学类","医学","共用指南"],"100801":["中药学","中药学","中药学类","医学","同名指南"],"100802":["中药资源与开发","中药学","中药学类","医学","共用指南"],"100803T":["藏药学","中药学","中药学类","医学","共用指南"],"100804T":["蒙药学","中药学","中药学类","医学","共用指南"],"100805T":["中药制药","中药学","中药学类","医学","共用指南"],"100806T":["中草药栽培与鉴定","中药学","中药学类","医学","共用指南"],"100901K":["法医学","法医学","法医学类","医学","同名指南"],"101001":["医学检验技术","医学技术","医学技术类","医学","共用指南"],"101002":["医学实验技术","医学技术","医学技术类","医学","共用指南"],"101003":["医学影像技术","医学技术","医学技术类","医学","共用指南"],"101004":["眼视光学","医学技术","医学技术类","医学","共用指南"],"101005":["康复治疗学","医学技术","医学技术类","医学","共用指南"],"101006":["口腔医学技术","医学技术","医学技术类","医学","共用指南"],"101007":["卫生检验与检疫","医学技术","医学技术类","医学","共用指南"],"101008T":["听力与言语康复学","医学技术","医学技术类","医学","共用指南"],"101009T":["康复物理治疗","医学技术","医学技术类","医学","共用指南"],"101010T":["康复作业治疗","医学技术","医学技术类","医学","共用指南"],"101016TK":["健康与医疗保障","医学技术","医学技术类","医学","共用指南"],"101017TK":["老年医学与健康","医学技术","医学技术类","医学","共用指南"],"101018TK":["核医学工程","医学技术","医学技术类","医学","共用指南"],"101101K":["护理学","护理","护理学类","医学","共用指南"],"101102TK":["助产学","护理","护理学类","医学","共用指南"],"120101":["管理科学","管理科学与工程","管理科学与工程类","管理学","共用指南"],"120102":["信息管理与信息系统","管理科学与工程","管理科学与工程类","管理学","共用指南"],"120103":["工程管理","工程管理","管理科学与工程类","管理学","同名指南"],"120104":["房地产开发与管理","管理科学与工程","管理科学与工程类","管理学","共用指南"],"120105":["工程造价","工程造价","管理科学与工程类","管理学","同名指南"],"120106TK":["保密管理","管理科学与工程","管理科学与工程类","管理学","共用指南"],"120107T":["邮政管理","管理科学与工程","管理科学与工程类","管理学","共用指南"],"120108T":["大数据管理与应用","数据科学","管理科学与工程类","管理学","共用指南"],"120109T":["工程审计","审计学","管理科学与工程类","管理学","共用指南"],"120110T":["计算金融","金融","管理科学与工程类","管理学","共用指南"],"120111T":["应急管理","管理科学与工程","管理科学与工程类","管理学","共用指南"],"120201K":["工商管理","管理学","工商管理类","管理学","共用指南"],"120202":["市场营销","市场营销","工商管理类","管理学","同名指南"],"120203K":["会计学","会计","工商管理类","管理学","共用指南"],"120204":["财务管理","会计","工商管理类","管理学","共用指南"],"120205":["国际商务","国际商务","工商管理类","管理学","同名指南"],"120206":["人力资源管理","管理学","工商管理类","管理学","共用指南"],"120207":["审计学","审计学","工商管理类","管理学","同名指南"],"120208":["资产评估","会计","工商管理类","管理学","共用指南"],"120209":["物业管理","管理学","工商管理类","管理学","共用指南"],"120210":["文化产业管理","管理学","工商管理类","管理学","共用指南"],"120211T":["劳动关系","管理学","工商管理类","管理学","共用指南"],"120212T":["体育经济与管理","管理学","工商管理类","管理学","共用指南"],"120213T":["财务会计教育","会计","工商管理类","管理学","共用指南"],"120214T":["市场营销教育","市场营销","工商管理类","管理学","共用指南"],"120215T":["零售业管理","管理学","工商管理类","管理学","共用指南"],"120216T":["创业管理","管理学","工商管理类","管理学","共用指南"],"120217TK":["海关稽查","管理学","工商管理类","管理学","共用指南"],"120218T":["内部审计","审计学","工商管理类","管理学","共用指南"],"120219TK":["商业人工智能","管理学","工商管理类","管理学","共用指南"],"120301":["农林经济管理","农业经济管理","农业经济管理类","管理学","共用指南"],"120302":["农村区域发展","农业经济管理","农业经济管理类","管理学","共用指南"],"120303TK":["乡村治理","农业经济管理","农业经济管理类","管理学","共用指南"],"120401":["公共事业管理","公共管理","公共管理类","管理学","共用指南"],"120402":["行政管理","公共管理","公共管理类","管理学","共用指南"],"120403":["劳动与社会保障","公共管理","公共管理类","管理学","共用指南"],"120404":["土地资源管理","公共管理","公共管理类","管理学","共用指南"],"120405":["城市管理","公共管理","公共管理类","管理学","共用指南"],"120406TK":["海关管理","公共管理","公共管理类","管理学","共用指南"],"120407T":["交通管理","公共管理","公共管理类","管理学","共用指南"],"120408T":["海事管理","公共管理","公共管理类","管理学","共用指南"],"120409T":["公共关系学","公共管理","公共管理类","管理学","共用指南"],"120410T":["健康服务与管理","公共管理","公共管理类","管理学","共用指南"],"120411TK":["海警后勤管理","公共管理","公共管理类","管理学","共用指南"],"120412T":["医疗产品管理","公共管理","公共管理类","管理学","共用指南"],"120413T":["医疗保险","公共管理","公共管理类","管理学","共用指南"],"120414T":["养老服务管理","公共管理","公共管理类","管理学","共用指南"],"120415TK":["海关检验检疫安全","公共管理","公共管理类","管理学","共用指南"],"120416TK":["海外安全管理","公共管理","公共管理类","管理学","共用指南"],"120417T":["自然资源登记与管理","公共管理","公共管理类","管理学","共用指南"],"120418T":["慈善管理","公共管理","公共管理类","管理学","共用指南"],"120419TK":["航空安防管理","公共管理","公共管理类","管理学","共用指南"],"120420TK":["无障碍管理","公共管理","公共管理类","管理学","共用指南"],"120421TK":["人才发展与管理","公共管理","公共管理类","管理学","共用指南"],"120422TK":["数字公共治理","公共管理","公共管理类","管理学","共用指南"],"120501":["图书馆学","图书情报与档案管理","图书情报与档案管理类","管理学","共用指南"],"120502":["档案学","图书情报与档案管理","图书情报与档案管理类","管理学","共用指南"],"120503":["信息资源管理","图书情报与档案管理","图书情报与档案管理类","管理学","共用指南"],"120504T":["数据资源与数据智能","图书情报与档案管理","图书情报与档案管理类","管理学","共用指南"],"120601":["物流管理","物流工程","物流管理与工程类","管理学","共用指南"],"120602":["物流工程","物流工程","物流管理与工程类","管理学","同名指南"],"120603T":["采购管理","物流工程","物流管理与工程类","管理学","共用指南"],"120604T":["供应链管理","物流工程","物流管理与工程类","管理学","共用指南"],"120701":["工业工程","工业工程","工业工程类","管理学","同名指南"],"120702T":["标准化工程","工业工程","工业工程类","管理学","共用指南"],"120703T":["质量管理工程","工业工程","工业工程类","管理学","共用指南"],"120801":["电子商务","电子商务","电子商务类","管理学","同名指南"],"120802T":["电子商务及法律","电子商务","电子商务类","管理学","共用指南"],"120803T":["跨境电子商务","电子商务","电子商务类","管理学","共用指南"],"120901K":["旅游管理","旅游管理","旅游管理类","管理学","同名指南"],"120902":["酒店管理","旅游管理","旅游管理类","管理学","共用指南"],"120903":["会展经济与管理","旅游管理","旅游管理类","管理学","共用指南"],"120904T":["旅游管理与服务教育","旅游管理","旅游管理类","管理学","共用指南"],"120905TK":["国际邮轮管理","旅游管理","旅游管理类","管理学","共用指南"],"120906TK":["数字文旅","旅游管理","旅游管理类","管理学","共用指南"],"130101":["艺术史论","艺术学","艺术学理论类","艺术学","共用指南"],"130102T":["艺术管理","艺术学","艺术学理论类","艺术学","共用指南"],"130103T":["非物质文化遗产保护","艺术学","艺术学理论类","艺术学","共用指南"],"130201":["音乐表演","音乐与舞蹈学","音乐与舞蹈学类","艺术学","共用指南"],"130202":["音乐学","音乐与舞蹈学","音乐与舞蹈学类","艺术学","共用指南"],"130203":["作曲与作曲技术理论","音乐与舞蹈学","音乐与舞蹈学类","艺术学","共用指南"],"130204":["舞蹈表演","音乐与舞蹈学","音乐与舞蹈学类","艺术学","共用指南"],"130205":["舞蹈学","音乐与舞蹈学","音乐与舞蹈学类","艺术学","共用指南"],"130206":["舞蹈编导","音乐与舞蹈学","音乐与舞蹈学类","艺术学","共用指南"],"130207T":["舞蹈教育","音乐与舞蹈学","音乐与舞蹈学类","艺术学","共用指南"],"130208TK":["航空服务艺术与管理","音乐与舞蹈学","音乐与舞蹈学类","艺术学","共用指南"],"130209T":["流行音乐","音乐与舞蹈学","音乐与舞蹈学类","艺术学","共用指南"],"130210T":["音乐治疗","音乐与舞蹈学","音乐与舞蹈学类","艺术学","共用指南"],"130211T":["流行舞蹈","音乐与舞蹈学","音乐与舞蹈学类","艺术学","共用指南"],"130212T":["音乐教育","音乐与舞蹈学","音乐与舞蹈学类","艺术学","共用指南"],"130213TK":["冰雪舞蹈表演","音乐与舞蹈学","音乐与舞蹈学类","艺术学","共用指南"],"130214TK":["舞蹈治疗","音乐与舞蹈学","音乐与舞蹈学类","艺术学","共用指南"],"130215T":["音乐科技","音乐与舞蹈学","音乐与舞蹈学类","艺术学","共用指南"],"130216T":["乐器智造","音乐与舞蹈学","音乐与舞蹈学类","艺术学","共用指南"],"130301":["表演","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130302":["戏剧学","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130303":["电影学","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130304":["戏剧影视文学","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130305":["广播电视编导","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130306":["戏剧影视导演","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130307":["戏剧影视美术设计","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130308":["录音艺术","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130309":["播音与主持艺术","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130310":["动画","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130311T":["影视摄影与制作","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130312T":["影视技术","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130313T":["戏剧教育","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130314TK":["曲艺","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130315TK":["音乐剧","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130316T":["数字戏剧","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130317T":["数字演艺设计","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130318T":["智能影像艺术","戏剧与影视学","戏剧与影视学类","艺术学","共用指南"],"130401":["美术学","美术学","美术学类","艺术学","同名指南"],"130402":["绘画","美术学","美术学类","艺术学","共用指南"],"130403":["雕塑","美术学","美术学类","艺术学","共用指南"],"130404":["摄影","美术学","美术学类","艺术学","共用指南"],"130405T":["书法学","美术学","美术学类","艺术学","共用指南"],"130406T":["中国画","美术学","美术学类","艺术学","共用指南"],"130407TK":["实验艺术","美术学","美术学类","艺术学","共用指南"],"130408TK":["跨媒体艺术","美术学","美术学类","艺术学","共用指南"],"130409T":["文物保护与修复","美术学","美术学类","艺术学","共用指南"],"130410T":["漫画","美术学","美术学类","艺术学","共用指南"],"130411T":["纤维艺术","美术学","美术学类","艺术学","共用指南"],"130412TK":["科技艺术","美术学","美术学类","艺术学","共用指南"],"130413TK":["美术教育","美术学","美术学类","艺术学","共用指南"],"130414T":["虚拟空间艺术","美术学","美术学类","艺术学","共用指南"],"130415T":["艺术治疗","美术学","美术学类","艺术学","共用指南"],"130501":["艺术设计学","设计学","设计学类","艺术学","共用指南"],"130502":["视觉传达设计","设计学","设计学类","艺术学","共用指南"],"130503":["环境设计","设计学","设计学类","艺术学","共用指南"],"130504":["产品设计","设计学","设计学类","艺术学","共用指南"],"130505":["服装与服饰设计","设计学","设计学类","艺术学","共用指南"],"130506":["公共艺术","设计学","设计学类","艺术学","共用指南"],"130507":["工艺美术","设计学","设计学类","艺术学","共用指南"],"130508":["数字媒体艺术","设计学","设计学类","艺术学","共用指南"],"130509T":["艺术与科技","设计学","设计学类","艺术学","共用指南"],"130510TK":["陶瓷艺术设计","设计学","设计学类","艺术学","共用指南"],"130511T":["新媒体艺术","设计学","设计学类","艺术学","共用指南"],"130512T":["包装设计","设计学","设计学类","艺术学","共用指南"],"130513TK":["珠宝首饰设计与工艺","设计学","设计学类","艺术学","共用指南"],"130514T":["人居设计","设计学","设计学类","艺术学","共用指南"],"130515TK":["游戏艺术设计","设计学","设计学类","艺术学","共用指南"],"140001TK":["未来机器人","机器人工程","交叉学科","交叉学科","共用指南"],"140002TK":["交叉工程","交叉学科","交叉学科","交叉学科","共用指南"],"140003TK":["低空技术与工程","航空航天","交叉学科","交叉学科","共用指南"],"140004TK":["集成电路科学与工程","集成电路","交叉学科","交叉学科","共用指南"],"140005T":["碳中和科学与工程","碳中和科学与工程","交叉学科","交叉学科","同名指南"],"140006T":["智慧城市与空间规划","智慧城市与空间规划","交叉学科","交叉学科","同名指南"],"140007T":["智能医学工程","生物医学工程","交叉学科","交叉学科","共用指南"],"140008T":["生物医药数据科学","数据科学","交叉学科","交叉学科","共用指南"],"140009T":["智能影像工程","医学技术","交叉学科","交叉学科","共用指南"],"140010TK":["医工学","生物医学工程","交叉学科","交叉学科","共用指南"],"140011TK":["医疗器械与装备工程","生物医学工程","交叉学科","交叉学科","共用指南"],"140012TK":["具身智能","具身智能","交叉学科","交叉学科","同名指南"],"140013TK":["脑机科学与技术","生物医学工程","交叉学科","交叉学科","共用指南"],"140014T":["工程互联网","物联网","交叉学科","交叉学科","共用指南"],"140015T":["深地科学与工程","地质工程","交叉学科","交叉学科","共用指南"]};
const researchGuides = {
  "犯罪学": {
    "aliases": [
      "犯罪学专业"
    ],
    "question": "同一地区不同年份公开裁判文书中的案件构成有何变化？",
    "queries": [
      "裁判文书 AND 样本偏差 AND 犯罪学",
      "sentencing AND selection bias AND court records"
    ],
    "method": "在裁判文书公开平台记录检索日、案由、法院层级和时间范围。按案件或被告择一计数，关联一审与二审，抽一批文书让两人独立编码。",
    "materials": [
      "筛选与去重日志",
      "匿名案件编码表",
      "分歧复核记录"
    ],
    "risk": "公开文书有选择性。没有总体分母时，只报告样本文书构成。",
    "layout": "样本筛选图列出排除数，个案引文去除可识别线索。",
    "templateVariables": [
      "case_id",
      "date",
      "region"
    ],
    "discipline": "犯罪学",
    "skill": "paper-criminology",
    "focus": "裁判文书样本与案件编码",
    "scenarios": [
      {
        "topic": "一案多份文书如何计数",
        "procedure": "先按匿名案组连接不同审级，再保留文书级明细。报告案件数时每组计一次，报告被告人时另建人案对应表。"
      },
      {
        "topic": "不同地区公开量能否比较",
        "procedure": "固定裁判日期与检索截止日，列出检索平台、地区覆盖、重复和缺失。只掌握公开样本时将结论限于样本。"
      }
    ],
    "example": "同案一审和二审跨年，按裁判年统计文书会出现两条。做案件趋势时预先选择首次或终审年份，再换另一口径作敏感性检查。",
    "fields": [
      "匿名案组",
      "文书编号",
      "审级",
      "裁判日期",
      "纳入理由",
      "编码依据段落",
      "复核人"
    ],
    "deliverable": "文书与案件计数对照表",
    "checks": [
      "一案多人能否追溯到同一案组？",
      "是否把公开数量误写为地区发生率？"
    ],
    "references": [
      {
        "name": "联合国毒品和犯罪问题办公室 · ICCS 2015",
        "url": "https://www.unodc.org/documents/data-and-analysis/statistics/crime/ICCS/ICCS_2015_web.pdf",
        "use": "核对犯罪事件、人员等不同计数单位和记录规则。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      },
      {
        "name": "密歇根大学 NACJD · 数据整理示例",
        "url": "https://www.icpsr.umich.edu/files/NACJD/gis/excel.pdf",
        "use": "从电子编码簿核对字段和地理标识，移植时保留本地编码体系。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      }
    ],
    "instructions": "# 犯罪学研究\n\n先读[本专业知识库](references/knowledge.json)，按任务书确认研究对象、观察单位与资料权限。材料不足时标出缺项，先交付分析方案和空表。只用真实来源与作者提供的材料，练习情境不能作为项目事实。\n\n## 一案多份文书如何计数\n\n先按匿名案组连接不同审级，再保留文书级明细。报告案件数时每组计一次，报告被告人时另建人案对应表。\n\n## 不同地区公开量能否比较\n\n固定裁判日期与检索截止日，列出检索平台、地区覆盖、重复和缺失。只掌握公开样本时将结论限于样本。\n\n## 向作者交付\n\n用[空白底稿](assets/worksheet.csv)整理文书与案件计数对照表。按研究设计增减字段，给每个判断附上原文位置、数据行或计算步骤。知识库中的 references 是方法和项目线索，正式引用前打开原文核对适用范围。原稿修改保留作者观点与不确定性，不代写提交稿。\n\n- 一案多人能否追溯到同一案组？\n- 是否把公开数量误写为地区发生率？\n- 样本筛选图列出排除数，个案引文去除可识别线索。"
  },
  "法学": {
    "aliases": [
      "法学专业"
    ],
    "question": "同类合同纠纷对通知义务的认定为何不同？",
    "queries": [
      "合同解除 AND 通知义务 AND 裁判理由",
      "contract termination AND notice requirement"
    ],
    "method": "在国家法律法规数据库按案涉时间核对条文版本。按争点对读支持和相反裁判，分别摘录事实、规范和法院推理。",
    "materials": [
      "规范效力与版本表",
      "可比案例清单",
      "争点对照表"
    ],
    "risk": "裁判理由与当事人诉称要分开。核对案件审级、是否改判和案例效力。",
    "layout": "脚注标出条款项、文书定位及版本日期，逐条核对引号范围。",
    "templateVariables": [
      "case_id",
      "rule"
    ],
    "discipline": "法学",
    "skill": "paper-law",
    "focus": "规范解释与类案比较",
    "scenarios": [
      {
        "topic": "如何判断两案可比",
        "procedure": "先对齐请求权基础、关键事实与争点，核实是否生效。逐项摘录法院认定及理由，分离当事人主张和作者评价。"
      },
      {
        "topic": "新旧规范如何选取",
        "procedure": "列出行为发生、争议产生与裁判时间，查规范的生效、修订、过渡规定。逐条写明选择某一版本的依据。"
      }
    ],
    "example": "两案均涉及解除通知，一案有签收证据，另一案仅能证明发出。先讨论到达事实，再判断是否存在规则冲突。",
    "fields": [
      "案号或入库编号",
      "审级与效力",
      "争点",
      "关键事实",
      "条款及版本",
      "裁判理由定位",
      "相反理由"
    ],
    "deliverable": "争点与反例矩阵",
    "checks": [
      "是否将案例要旨误作普遍适用条文？",
      "相反裁判能否由事实差异解释？"
    ],
    "references": [
      {
        "name": "最高人民法院 · 关于统一法律适用加强类案检索的指导意见（试行）",
        "url": "https://www.court.gov.cn/fabu/xiangqing/243981.html",
        "use": "按基本事实、争议焦点和法律适用问题筛选生效裁判，核对适用时点。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      },
      {
        "name": "人民法院案例库",
        "url": "https://rmfyalk.court.gov.cn/",
        "use": "按争点查入库案例，沿入库编号回查裁判理由与要旨。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      }
    ],
    "instructions": "# 法学研究\n\n先读[本专业知识库](references/knowledge.json)，按任务书确认研究对象、观察单位与资料权限。材料不足时标出缺项，先交付分析方案和空表。只用真实来源与作者提供的材料，练习情境不能作为项目事实。\n\n## 如何判断两案可比\n\n先对齐请求权基础、关键事实与争点，核实是否生效。逐项摘录法院认定及理由，分离当事人主张和作者评价。\n\n## 新旧规范如何选取\n\n列出行为发生、争议产生与裁判时间，查规范的生效、修订、过渡规定。逐条写明选择某一版本的依据。\n\n## 向作者交付\n\n用[空白底稿](assets/worksheet.csv)整理争点与反例矩阵。按研究设计增减字段，给每个判断附上原文位置、数据行或计算步骤。知识库中的 references 是方法和项目线索，正式引用前打开原文核对适用范围。原稿修改保留作者观点与不确定性，不代写提交稿。\n\n- 是否将案例要旨误作普遍适用条文？\n- 相反裁判能否由事实差异解释？\n- 脚注标出条款项、文书定位及版本日期，逐条核对引号范围。"
  },
  "国际商务": {
    "aliases": [
      "国际经济与贸易",
      "国际贸易",
      "国际商务专业"
    ],
    "question": "同一产品对两个目的市场的出口份额如何变化？",
    "queries": [
      "出口结构 AND 目的市场 AND 海关统计",
      "export market share AND HS classification"
    ],
    "method": "从海关统计或 UN Comtrade 取相同报告国、流向和年份的数据。先对齐 HS 版本，再用目的地出口额除以该产品全球出口额。",
    "materials": [
      "贸易数据下载记录",
      "HS版本对照表",
      "份额计算底稿"
    ],
    "risk": "进口与出口可能采用不同计价基础。核查转口、币种和缺报，分母为零时留空。",
    "layout": "表下注明报告国、伙伴国、HS 位数、计价币种和下载日期。",
    "templateVariables": [
      "indicator",
      "year"
    ],
    "discipline": "国际商务",
    "skill": "paper-international-business",
    "focus": "贸易数据与商品编码",
    "scenarios": [
      {
        "topic": "商品编码跨版如何衔接",
        "procedure": "按年份列 HS 版本，标注一对一、拆分和合并。无法精确分摊时聚合到共同层级，保留转换前后金额供复算。"
      },
      {
        "topic": "如何比较市场份额",
        "procedure": "固定报告国、流向、产品和币种。用目的地金额除以同口径全球金额，世界合计行不再与各国明细相加。"
      }
    ],
    "example": "旧编码拆成两个新编码，先核查新编码是否完整覆盖原范围。覆盖不全时缩短可比期或并入上级类目，不能按一半分配。",
    "fields": [
      "报告国",
      "伙伴",
      "流向",
      "年度",
      "HS版本",
      "产品编码",
      "金额及币种",
      "换码依据",
      "分母"
    ],
    "deliverable": "商品换码与出口份额底稿",
    "checks": [
      "分母是否重复包含世界合计？",
      "镜像数据是否混用到岸与离岸价格？"
    ],
    "references": [
      {
        "name": "联合国统计司 · 分类对应表与转换表的使用",
        "url": "https://unstats.un.org/wiki/spaces/I2CG/pages/6325442/E.+Correspondence+and+conversion+tables+and+their+use",
        "use": "区分严格对应与近似转换，处理跨版商品编码。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      },
      {
        "name": "UN Comtrade · API 文档",
        "url": "https://comtradeplus.un.org/en/api-docs",
        "use": "核查报告方、伙伴、时期、频率和分类参数，保留请求条件。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      }
    ],
    "instructions": "# 国际商务研究\n\n先读[本专业知识库](references/knowledge.json)，按任务书确认研究对象、观察单位与资料权限。材料不足时标出缺项，先交付分析方案和空表。只用真实来源与作者提供的材料，练习情境不能作为项目事实。\n\n## 商品编码跨版如何衔接\n\n按年份列 HS 版本，标注一对一、拆分和合并。无法精确分摊时聚合到共同层级，保留转换前后金额供复算。\n\n## 如何比较市场份额\n\n固定报告国、流向、产品和币种。用目的地金额除以同口径全球金额，世界合计行不再与各国明细相加。\n\n## 向作者交付\n\n用[空白底稿](assets/worksheet.csv)整理商品换码与出口份额底稿。按研究设计增减字段，给每个判断附上原文位置、数据行或计算步骤。知识库中的 references 是方法和项目线索，正式引用前打开原文核对适用范围。原稿修改保留作者观点与不确定性，不代写提交稿。\n\n- 分母是否重复包含世界合计？\n- 镜像数据是否混用到岸与离岸价格？\n- 表下注明报告国、伙伴国、HS 位数、计价币种和下载日期。"
  },
  "管理学": {
    "aliases": [
      "工商管理",
      "企业管理",
      "人力资源管理"
    ],
    "question": "实习生情绪劳动与离职意愿的关联是否因岗位而异？",
    "queries": [
      "情绪劳动 AND 离职意愿 AND 实习生",
      "emotional labor AND turnover intention AND interns"
    ],
    "method": "从量表原文核对维度和授权。预先写明反向计分、缺项处理和岗位分组，复核每组有效人数再比较。",
    "materials": [
      "量表出处与计分表",
      "匿名问卷",
      "样本筛选日志"
    ],
    "risk": "同期自评存在共同方法偏差。横截面关联不能直接推出离职原因。",
    "layout": "变量表列出题项来源和分值方向，结果表标注各组有效人数。",
    "templateVariables": [
      "variable",
      "sample_id"
    ],
    "discipline": "管理学",
    "skill": "paper-management",
    "focus": "组织行为问卷与量表",
    "scenarios": [
      {
        "topic": "原量表能否用于新岗位",
        "procedure": "核对构念、量表版本、使用条件和译文。让目标岗位受访者试答并解释题意，把歧义和修订原因记入版本表。"
      },
      {
        "topic": "怎样比较岗位组",
        "procedure": "先冻结题项方向与缺项规则，分别报接触、符合条件、完成、进入分析的人数。跨组推断前核对测量可比性。"
      }
    ],
    "example": "实习生把情绪掩饰理解为服从制度。先检查题项语义和岗位语境，未解决前不把组间差异解读为情绪劳动差异。",
    "fields": [
      "匿名编号",
      "岗位组",
      "构念",
      "题项版本",
      "计分方向",
      "有效范围",
      "缺项处理",
      "纳入标记"
    ],
    "deliverable": "量表计分表和样本流转表",
    "checks": [
      "反向题是否只反转一次？",
      "便利抽样能否支持对全行业的推断？"
    ],
    "references": [
      {
        "name": "AAPOR / WAPOR · 比较调查质量工作组报告",
        "url": "https://aapor.org/wp-content/uploads/2022/11/AAPOR-WAPOR-Task-Force-Report-on-Quality-in-Comparative-Surveys_Full-Report.pdf",
        "use": "问卷跨群体使用前要核实构念可比性、翻译与预测试。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      },
      {
        "name": "AAPOR · Response Rates — An Overview",
        "url": "https://aapor.org/wp-content/uploads/2022/12/Response-Rates-Overview-508.pdf",
        "use": "核对调查对象资格和响应口径，避免用回收率替代偏差评估。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      }
    ],
    "instructions": "# 管理学研究\n\n先读[本专业知识库](references/knowledge.json)，按任务书确认研究对象、观察单位与资料权限。材料不足时标出缺项，先交付分析方案和空表。只用真实来源与作者提供的材料，练习情境不能作为项目事实。\n\n## 原量表能否用于新岗位\n\n核对构念、量表版本、使用条件和译文。让目标岗位受访者试答并解释题意，把歧义和修订原因记入版本表。\n\n## 怎样比较岗位组\n\n先冻结题项方向与缺项规则，分别报接触、符合条件、完成、进入分析的人数。跨组推断前核对测量可比性。\n\n## 向作者交付\n\n用[空白底稿](assets/worksheet.csv)整理量表计分表和样本流转表。按研究设计增减字段，给每个判断附上原文位置、数据行或计算步骤。知识库中的 references 是方法和项目线索，正式引用前打开原文核对适用范围。原稿修改保留作者观点与不确定性，不代写提交稿。\n\n- 反向题是否只反转一次？\n- 便利抽样能否支持对全行业的推断？\n- 变量表列出题项来源和分值方向，结果表标注各组有效人数。"
  },
  "经济学": {
    "aliases": [
      "应用经济学",
      "经济学专业"
    ],
    "question": "试点政策前后不同地区的就业指标走势有何差异？",
    "queries": [
      "政策试点 AND 就业 AND 平行趋势",
      "staggered adoption AND employment AND difference in differences"
    ],
    "method": "按统计年鉴口径构建地区年度面板。核实政策生效批次，先画组别趋势，再评估对照组、提前反应和同期冲击。",
    "materials": [
      "政策时点清单",
      "面板数据字典",
      "分析代码与输出"
    ],
    "risk": "分批实施时检查已处理地区是否进入对照组。识别条件不足时只作描述。",
    "layout": "回归表交代固定效应、标准误聚类层级、样本量和单位。",
    "templateVariables": [
      "y",
      "x",
      "year"
    ],
    "discipline": "经济学",
    "skill": "paper-economics",
    "focus": "面板数据与分批政策评估",
    "scenarios": [
      {
        "topic": "谁是同一时期的对照组",
        "procedure": "为地区记录首次实施期和观察期，逐期列出从未处理或尚未处理的可比组。检查提前反应和共同冲击。"
      },
      {
        "topic": "怎样解释估计结果",
        "procedure": "先画原始走势，再按实施批次与时期估计处理效应，说明聚合权重、聚类层级和置信区间。无合适对照时只做描述。"
      }
    ],
    "example": "最后一批地区实施后，样本中已没有尚未处理地区。明确哪些事件期缺少对照支持，截断对应估计或更换有依据的设计。",
    "fields": [
      "地区",
      "时期",
      "首次实施期",
      "结果指标",
      "单位",
      "对照资格",
      "数据版本",
      "依据文件"
    ],
    "deliverable": "政策批次与对照可用性表",
    "checks": [
      "是否把已处理地区当作未处理对照？",
      "是否把趋势检验不显著写成假设已证实？"
    ],
    "references": [
      {
        "name": "Callaway 与 Sant’Anna · did 软件包入门",
        "url": "https://bcallaway11.github.io/did/articles/did-basics.md",
        "use": "参考多期双重差分的组别、时期与聚合方式。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      },
      {
        "name": "国家统计局 · 分省年度数据查询答复",
        "url": "https://www.stats.gov.cn/hd/lyzx/zxgk/202405/t20240524_1953670.html",
        "use": "定位分省年度数据和指标口径，正式分析需另存实际数据表。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      }
    ],
    "instructions": "# 经济学研究\n\n先读[本专业知识库](references/knowledge.json)，按任务书确认研究对象、观察单位与资料权限。材料不足时标出缺项，先交付分析方案和空表。只用真实来源与作者提供的材料，练习情境不能作为项目事实。\n\n## 谁是同一时期的对照组\n\n为地区记录首次实施期和观察期，逐期列出从未处理或尚未处理的可比组。检查提前反应和共同冲击。\n\n## 怎样解释估计结果\n\n先画原始走势，再按实施批次与时期估计处理效应，说明聚合权重、聚类层级和置信区间。无合适对照时只做描述。\n\n## 向作者交付\n\n用[空白底稿](assets/worksheet.csv)整理政策批次与对照可用性表。按研究设计增减字段，给每个判断附上原文位置、数据行或计算步骤。知识库中的 references 是方法和项目线索，正式引用前打开原文核对适用范围。原稿修改保留作者观点与不确定性，不代写提交稿。\n\n- 是否把已处理地区当作未处理对照？\n- 是否把趋势检验不显著写成假设已证实？\n- 回归表交代固定效应、标准误聚类层级、样本量和单位。"
  },
  "教育学": {
    "aliases": [
      "小学教育",
      "学前教育",
      "教育学专业"
    ],
    "question": "不同课堂活动中学生参与方式有何差异？",
    "queries": [
      "课堂观察 AND 学生参与 AND 编码",
      "classroom observation AND student engagement"
    ],
    "method": "先确认知情同意与未成年人保护要求。固定观察时段和行为定义，双人试编码后再汇总班级差异。",
    "materials": [
      "授权与伦理说明",
      "匿名观察记录",
      "行为编码手册"
    ],
    "risk": "同班多次观察相互关联。核对缺勤、观察者效应和班级抽样范围。",
    "layout": "观察摘录用匿名编号，表格分别列班级数、学生数和观察次数。",
    "templateVariables": [
      "participant_id",
      "theme"
    ],
    "discipline": "教育学",
    "skill": "paper-education",
    "focus": "课堂观察与教学干预评价",
    "scenarios": [
      {
        "topic": "怎样记录课堂参与",
        "procedure": "确定观察单位和时段，以可观察行为定义代码。先核对授权与匿名化，再对同一片段独立试编码，登记分歧。"
      },
      {
        "topic": "怎样评估教学干预",
        "procedure": "核对分组发生在班级还是学生，列出基线、退出和有效追踪人数。分开报告整体流失与两组流失差异。"
      }
    ],
    "example": "一个班反复观察多节课，观察次数增加并没有增加独立班级数。按班级和学生分别汇总，注明重复测量。",
    "fields": [
      "匿名班级",
      "匿名参与者",
      "观察时段",
      "活动类型",
      "行为代码",
      "观察员",
      "缺席原因",
      "基线"
    ],
    "deliverable": "课堂观察记录与分组流失表",
    "checks": [
      "缺席是否误记成零参与？",
      "样本数是否区分学生、班级与观察次数？"
    ],
    "references": [
      {
        "name": "世界银行 · Teach 课堂观察项目实施简报",
        "url": "https://documents1.worldbank.org/curated/en/689911542659690667/pdf/132205-WP-PUBLIC-Teach-Implementation-Brief-English.pdf",
        "use": "用行为记录描述课堂实践，核对观察工具适用对象。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      },
      {
        "name": "美国教育科学研究院 · WWC 手册第 5 版",
        "url": "https://ies.ed.gov/ncee/wwc/Docs/referenceresources/Final_WWC-HandbookVer5_0-0-508.pdf",
        "use": "比较组设计时核对基线可比性、总体流失与组间流失差异。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      }
    ],
    "instructions": "# 教育学研究\n\n先读[本专业知识库](references/knowledge.json)，按任务书确认研究对象、观察单位与资料权限。材料不足时标出缺项，先交付分析方案和空表。只用真实来源与作者提供的材料，练习情境不能作为项目事实。\n\n## 怎样记录课堂参与\n\n确定观察单位和时段，以可观察行为定义代码。先核对授权与匿名化，再对同一片段独立试编码，登记分歧。\n\n## 怎样评估教学干预\n\n核对分组发生在班级还是学生，列出基线、退出和有效追踪人数。分开报告整体流失与两组流失差异。\n\n## 向作者交付\n\n用[空白底稿](assets/worksheet.csv)整理课堂观察记录与分组流失表。按研究设计增减字段，给每个判断附上原文位置、数据行或计算步骤。知识库中的 references 是方法和项目线索，正式引用前打开原文核对适用范围。原稿修改保留作者观点与不确定性，不代写提交稿。\n\n- 缺席是否误记成零参与？\n- 样本数是否区分学生、班级与观察次数？\n- 观察摘录用匿名编号，表格分别列班级数、学生数和观察次数。"
  },
  "计算机": {
    "aliases": [
      "计算机科学与技术",
      "计算机应用技术"
    ],
    "question": "同等负载下两种实现的响应时间和错误率如何变化？",
    "queries": [
      "性能测试 AND 并发负载 AND 响应时间",
      "benchmarking AND tail latency AND throughput"
    ],
    "method": "查框架官方文档与版本记录。固定硬件、数据规模和并发数，预热后重复运行基线与候选实现，保留逐次日志。",
    "materials": [
      "环境与版本清单",
      "可复现实验脚本",
      "原始测试日志"
    ],
    "risk": "统计超时和失败请求，不能只计算成功样本均值。注明 P95 所用样本与算法。",
    "layout": "架构图标明边界，测试表列负载、单位、重复次数和版本。",
    "templateVariables": [
      "test_id",
      "metric"
    ],
    "discipline": "计算机",
    "skill": "paper-computer-science",
    "focus": "软件系统评测与可复现交付",
    "scenarios": [
      {
        "topic": "性能是否真的改善",
        "procedure": "固定版本、硬件、并发、测试数据与预热条件。在获授权的本地环境重复比较基线和候选，按场景并列 P95、吞吐与失败率。"
      },
      {
        "topic": "他人能否重现实验",
        "procedure": "记录代码版本、依赖锁文件、启动参数与输入摘要。在干净目录按说明复跑最小样例，核对预期与实际结果。"
      }
    ],
    "example": "缓存开启后延迟降低但超时请求被过滤。把失败数和请求总数放回表格，分冷启动与稳定期重新比较。",
    "fields": [
      "场景编号",
      "提交版本",
      "环境",
      "负载",
      "请求数",
      "失败数",
      "P95毫秒",
      "吞吐单位",
      "日志位置"
    ],
    "deliverable": "实验复现清单与基线对照表",
    "checks": [
      "P95 是否错误地由多轮分位数直接平均？",
      "是否保留失败和超时日志？"
    ],
    "references": [
      {
        "name": "Grafana k6 · Thresholds",
        "url": "https://grafana.com/docs/k6/latest/using-k6/thresholds/",
        "use": "区分请求错误率与耗时分位数，按场景预先定义测试标准。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      },
      {
        "name": "ACM · Artifact Review and Badging",
        "url": "https://www.acm.org/publications/policies/artifact-review-and-badging-current",
        "use": "区分材料可获取、可运行与结果被复现，交接时分别验收。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      }
    ],
    "instructions": "# 计算机研究\n\n先读[本专业知识库](references/knowledge.json)，按任务书确认研究对象、观察单位与资料权限。材料不足时标出缺项，先交付分析方案和空表。只用真实来源与作者提供的材料，练习情境不能作为项目事实。\n\n## 性能是否真的改善\n\n固定版本、硬件、并发、测试数据与预热条件。在获授权的本地环境重复比较基线和候选，按场景并列 P95、吞吐与失败率。\n\n## 他人能否重现实验\n\n记录代码版本、依赖锁文件、启动参数与输入摘要。在干净目录按说明复跑最小样例，核对预期与实际结果。\n\n## 向作者交付\n\n用[空白底稿](assets/worksheet.csv)整理实验复现清单与基线对照表。按研究设计增减字段，给每个判断附上原文位置、数据行或计算步骤。知识库中的 references 是方法和项目线索，正式引用前打开原文核对适用范围。原稿修改保留作者观点与不确定性，不代写提交稿。\n\n- P95 是否错误地由多轮分位数直接平均？\n- 是否保留失败和超时日志？\n- 架构图标明边界，测试表列负载、单位、重复次数和版本。"
  },
  "护理": {
    "aliases": [
      "护理学"
    ],
    "question": "出院后不同随访时点的自我管理评分如何变化？",
    "queries": [
      "延续护理 AND 自我管理 AND 随访",
      "transitional care AND self management AND follow up"
    ],
    "method": "先核对伦理审批或豁免范围和量表使用条件。按匿名编号配对，分时点核对有效样本与失访原因。",
    "materials": [
      "伦理与数据使用说明",
      "量表计分依据",
      "脱敏随访表"
    ],
    "risk": "区分失访与零分，比较留存者和失访者基线。单组前后变化不足以证明干预有效。",
    "layout": "流程图列出各时点人数，表注写明量表方向与配对样本量。",
    "templateVariables": [
      "participant_id",
      "outcome"
    ],
    "discipline": "护理",
    "skill": "paper-nursing",
    "focus": "随访量表与护理访谈",
    "scenarios": [
      {
        "topic": "随访评分如何比较",
        "procedure": "依据目标人群、测量属性与可行性选择量表。按匿名编号配对基线和随访，区分退出、漏答与真正零分。"
      },
      {
        "topic": "访谈如何支持主题",
        "procedure": "按 COREQ 核对招募、访谈者关系、记录方式和编码过程。主题同时连接脱敏引语与不符合主题的片段。"
      }
    ],
    "example": "出院后部分对象未接通电话，不能把未接通填为症状消失。按时点列实际配对人数和失访原因。",
    "fields": [
      "匿名编号",
      "工具版本",
      "随访时间窗",
      "量表方向",
      "配对状态",
      "缺失原因",
      "证据定位"
    ],
    "deliverable": "随访配对清单或主题证据表",
    "checks": [
      "是否已确认伦理审批或豁免及资料使用范围？",
      "是否隐去罕见病史和时间地点组合导致的识别风险？"
    ],
    "references": [
      {
        "name": "COSMIN · 结局测量工具的选择",
        "url": "https://www.cosmin.nl/finding-right-tool/select-best-measurement-instrument/",
        "use": "从可靠性、效度、反应度和可行性审查量表。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      },
      {
        "name": "EQUATOR · COREQ 访谈与焦点小组报告清单",
        "url": "https://www.equator-network.org/reporting-guidelines/coreq/",
        "use": "质性研究交代研究团队、受访者关系、抽样和分析过程。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      }
    ],
    "instructions": "# 护理研究\n\n先读[本专业知识库](references/knowledge.json)，按任务书确认研究对象、观察单位与资料权限。材料不足时标出缺项，先交付分析方案和空表。只用真实来源与作者提供的材料，练习情境不能作为项目事实。\n\n## 随访评分如何比较\n\n依据目标人群、测量属性与可行性选择量表。按匿名编号配对基线和随访，区分退出、漏答与真正零分。\n\n## 访谈如何支持主题\n\n按 COREQ 核对招募、访谈者关系、记录方式和编码过程。主题同时连接脱敏引语与不符合主题的片段。\n\n## 向作者交付\n\n用[空白底稿](assets/worksheet.csv)整理随访配对清单或主题证据表。按研究设计增减字段，给每个判断附上原文位置、数据行或计算步骤。知识库中的 references 是方法和项目线索，正式引用前打开原文核对适用范围。原稿修改保留作者观点与不确定性，不代写提交稿。\n\n- 是否已确认伦理审批或豁免及资料使用范围？\n- 是否隐去罕见病史和时间地点组合导致的识别风险？\n- 流程图列出各时点人数，表注写明量表方向与配对样本量。"
  },
  "医学": {
    "aliases": [
      "临床医学"
    ],
    "question": "观察性队列对同一结局的定义和随访窗口是否一致？",
    "queries": [
      "队列研究 AND 结局定义 AND 失访",
      "cohort studies AND outcome ascertainment AND attrition"
    ],
    "method": "在 PubMed 检索并对照原始方案。逐篇核对入组起点、结局判定、随访长度和混杂调整，按可比性分层整理。",
    "materials": [
      "检索与筛选记录",
      "研究特征提取表",
      "偏倚评价依据"
    ],
    "risk": "不同时间窗或效应量不能直接合并。重叠队列需核对重复入组。",
    "layout": "证据表列分母、效应量及置信区间，区分粗估计与调整估计。",
    "templateVariables": [
      "case_id",
      "endpoint"
    ],
    "discipline": "医学",
    "skill": "paper-medicine",
    "focus": "观察性研究与系统综述",
    "scenarios": [
      {
        "topic": "观察性研究如何选清单",
        "procedure": "根据入组方式区分队列、病例对照与横断面。核对时间起点、结局定义、混杂调整及缺失，分列粗估计和调整估计。"
      },
      {
        "topic": "如何追踪综述样本",
        "procedure": "保存每个数据库的检索日期和原式。去重后区分文献记录、全文报告与独立研究，列出全文排除理由。"
      }
    ],
    "example": "同一队列在不同年份发布短期和长期结果。关联为同一研究下的两份报告，按预设时间窗提取，避免重复计人。",
    "fields": [
      "研究编号",
      "报告编号",
      "研究设计",
      "入组起点",
      "结局及窗口",
      "分母",
      "效应量及区间",
      "排除理由"
    ],
    "deliverable": "研究与报告映射表",
    "checks": [
      "是否混合不同随访期或不同效应尺度？",
      "是否把报告清单当作偏倚评分？"
    ],
    "references": [
      {
        "name": "STROBE · 观察性研究分设计清单",
        "url": "https://www.strobe-statement.org/checklists/",
        "use": "按队列、病例对照或横断面设计选择报告条目。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      },
      {
        "name": "PRISMA 2020 · 文献筛选流程图",
        "url": "https://www.prisma-statement.org/prisma-2020-flow-diagram",
        "use": "系统综述区分记录、报告与研究，记录各阶段排除原因。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      }
    ],
    "instructions": "# 医学研究\n\n先读[本专业知识库](references/knowledge.json)，按任务书确认研究对象、观察单位与资料权限。材料不足时标出缺项，先交付分析方案和空表。只用真实来源与作者提供的材料，练习情境不能作为项目事实。\n\n## 观察性研究如何选清单\n\n根据入组方式区分队列、病例对照与横断面。核对时间起点、结局定义、混杂调整及缺失，分列粗估计和调整估计。\n\n## 如何追踪综述样本\n\n保存每个数据库的检索日期和原式。去重后区分文献记录、全文报告与独立研究，列出全文排除理由。\n\n## 向作者交付\n\n用[空白底稿](assets/worksheet.csv)整理研究与报告映射表。按研究设计增减字段，给每个判断附上原文位置、数据行或计算步骤。知识库中的 references 是方法和项目线索，正式引用前打开原文核对适用范围。原稿修改保留作者观点与不确定性，不代写提交稿。\n\n- 是否混合不同随访期或不同效应尺度？\n- 是否把报告清单当作偏倚评分？\n- 证据表列分母、效应量及置信区间，区分粗估计与调整估计。"
  },
  "新闻传播": {
    "aliases": [
      "新闻学",
      "传播学",
      "新闻与传播"
    ],
    "question": "同一事件在不同媒介的报道框架有何差异？",
    "queries": [
      "新闻框架 AND 内容分析 AND 编码一致性",
      "news framing AND content analysis AND intercoder reliability"
    ],
    "method": "固定媒体、日期和关键词，记录检索排序。区分原创与转载，以篇或段为单位独立编码，保留分歧处理前的记录。",
    "materials": [
      "样本链接与采集时间",
      "框架编码手册",
      "独立编码记录"
    ],
    "risk": "推荐流可能随账号变化。互动量不等于受众认同，转载也不等于独立观点。",
    "layout": "截图隐去账号信息，表注说明多选编码时比例可能超过百分之百。",
    "templateVariables": [
      "item_id",
      "theme"
    ],
    "discipline": "新闻传播",
    "skill": "paper-communication",
    "focus": "媒介样本与内容分析",
    "scenarios": [
      {
        "topic": "如何抽取报道",
        "procedure": "固定平台、媒体、时间窗、关键词和排序。用原始链接或内容指纹识别转载，分别记录文本来源与传播次数。"
      },
      {
        "topic": "如何核对编码一致性",
        "procedure": "冻结编码手册，保留两人独立判断。按变量量尺选择一致性指标，先计算再协商，逐类列出分歧。"
      }
    ],
    "example": "同稿被多家媒体转载。分析框架多样性时按独立稿件归并，研究扩散时保留转载关系，并分别说明分母。",
    "fields": [
      "稿件编号",
      "原稿组",
      "采集时间",
      "媒体",
      "编码员",
      "框架代码",
      "手册版本",
      "分歧说明"
    ],
    "deliverable": "转载关系表与独立编码矩阵",
    "checks": [
      "是否把互动数等同于认同？",
      "一致性是否用协商后的编码虚高计算？"
    ],
    "references": [
      {
        "name": "宾夕法尼亚大学 · Systematic and Random Disagreement and the Reliability of Nominal Data",
        "url": "https://repository.upenn.edu/entities/publication/01edc743-ca61-44fe-8eb0-37923026b390",
        "use": "区分系统分歧与随机分歧，解释名义编码的可靠性。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      },
      {
        "name": "CRAN · irrCAC 软件包示例",
        "url": "https://cran.r-project.org/web/packages/irrCAC/readme/README.html",
        "use": "核对编码矩阵、量尺与可用的一致性统计量。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      }
    ],
    "instructions": "# 新闻传播研究\n\n先读[本专业知识库](references/knowledge.json)，按任务书确认研究对象、观察单位与资料权限。材料不足时标出缺项，先交付分析方案和空表。只用真实来源与作者提供的材料，练习情境不能作为项目事实。\n\n## 如何抽取报道\n\n固定平台、媒体、时间窗、关键词和排序。用原始链接或内容指纹识别转载，分别记录文本来源与传播次数。\n\n## 如何核对编码一致性\n\n冻结编码手册，保留两人独立判断。按变量量尺选择一致性指标，先计算再协商，逐类列出分歧。\n\n## 向作者交付\n\n用[空白底稿](assets/worksheet.csv)整理转载关系表与独立编码矩阵。按研究设计增减字段，给每个判断附上原文位置、数据行或计算步骤。知识库中的 references 是方法和项目线索，正式引用前打开原文核对适用范围。原稿修改保留作者观点与不确定性，不代写提交稿。\n\n- 是否把互动数等同于认同？\n- 一致性是否用协商后的编码虚高计算？\n- 截图隐去账号信息，表注说明多选编码时比例可能超过百分之百。"
  },
  "会计": {
    "aliases": [
      "会计学",
      "财务管理"
    ],
    "question": "存货周转变化来自成本变动还是库存规模变动？",
    "queries": [
      "存货周转率 AND 营业成本 AND 年报",
      "inventory turnover AND cost of sales"
    ],
    "method": "用交易所公告或巨潮资讯的年报核对合并范围。以同期营业成本除以期初期末存货平均值，回查附注和重述数据。",
    "materials": [
      "年报页码索引",
      "科目口径对照表",
      "周转率计算底稿"
    ],
    "risk": "检查合并与母公司口径、跌价准备及非完整会计年度。平均存货为零时不计算。",
    "layout": "财务表标出币种、金额单位、会计期间及重述标识。",
    "templateVariables": [
      "company",
      "indicator"
    ],
    "discipline": "会计",
    "skill": "paper-accounting",
    "focus": "财报附注与存货分析",
    "scenarios": [
      {
        "topic": "怎样复算周转率",
        "procedure": "锁定合并报表、期间和单位。把同期营业成本与期初期末存货账面价值对齐，记录重述和来源页码，再计算周转率。"
      },
      {
        "topic": "怎样解释存货变动",
        "procedure": "从附注分别提取余额、跌价准备与账面价值，核对适用准则和比较期。把经营变化与计量影响分开。"
      }
    ],
    "example": "期末存货账面价值下降但实物数量未降。回看跌价准备和产品结构，在取得数量记录前不把周转改善归因于去库存。",
    "fields": [
      "企业",
      "期间",
      "报表范围",
      "单位",
      "营业成本",
      "期初存货",
      "期末存货",
      "跌价准备",
      "附注页码"
    ],
    "deliverable": "财报勾稽与周转率复算表",
    "checks": [
      "重述前后的期初数是否混用？",
      "净额是否被重复扣减跌价准备？"
    ],
    "references": [
      {
        "name": "财政部 · 企业会计准则第 1 号——存货",
        "url": "http://kjs.mof.gov.cn/zt/kjzzss/kuaijizhunzeshishi/200806/t20080618_46216.htm",
        "use": "第十五条涉及成本与可变现净值孰低，实际研究核对报告年度有效规定。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      },
      {
        "name": "巨潮资讯 · 威帝股份 2025 年年度报告",
        "url": "https://www.cninfo.com.cn/new/disclosure/detail?announcementId=1225259149&announcementTime=2026-04-30&orgId=9900023114&stockCode=603023",
        "use": "以公告编号和报告期定位真实披露文件，示范从年报回查科目与附注。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      }
    ],
    "instructions": "# 会计研究\n\n先读[本专业知识库](references/knowledge.json)，按任务书确认研究对象、观察单位与资料权限。材料不足时标出缺项，先交付分析方案和空表。只用真实来源与作者提供的材料，练习情境不能作为项目事实。\n\n## 怎样复算周转率\n\n锁定合并报表、期间和单位。把同期营业成本与期初期末存货账面价值对齐，记录重述和来源页码，再计算周转率。\n\n## 怎样解释存货变动\n\n从附注分别提取余额、跌价准备与账面价值，核对适用准则和比较期。把经营变化与计量影响分开。\n\n## 向作者交付\n\n用[空白底稿](assets/worksheet.csv)整理财报勾稽与周转率复算表。按研究设计增减字段，给每个判断附上原文位置、数据行或计算步骤。知识库中的 references 是方法和项目线索，正式引用前打开原文核对适用范围。原稿修改保留作者观点与不确定性，不代写提交稿。\n\n- 重述前后的期初数是否混用？\n- 净额是否被重复扣减跌价准备？\n- 财务表标出币种、金额单位、会计期间及重述标识。"
  },
  "金融": {
    "aliases": [
      "金融学",
      "金融工程"
    ],
    "question": "公司公告前后的异常收益对事件窗口是否敏感？",
    "queries": [
      "事件研究法 AND 公告效应 AND 异常收益",
      "event study AND abnormal returns AND announcement"
    ],
    "method": "核实交易所公告时间，按交易日对齐盘后公告。分开估计窗和事件窗，固定基准与复权口径后比较多个预设窗口。",
    "materials": [
      "公告时间索引",
      "交易日行情与基准",
      "事件窗口计算底稿"
    ],
    "risk": "检查停牌、同期重大公告和幸存者偏差，避免事后挑选收益最高的窗口。",
    "layout": "事件图以相对交易日为横轴，注明收益单位和区间估计方法。",
    "templateVariables": [
      "asset",
      "return"
    ],
    "discipline": "金融",
    "skill": "paper-finance",
    "focus": "公告事件研究与市场数据",
    "scenarios": [
      {
        "topic": "事件日如何确定",
        "procedure": "保存首次披露来源、时区和时点。用交易日历标记公告后首个可交易时点，单列停牌、补充公告及同日其他事件。"
      },
      {
        "topic": "怎样计算异常收益",
        "procedure": "将估计窗、间隔和事件窗分开。统一复权与基准口径，按日核对实际和预期收益，预先确定替代窗口。"
      }
    ],
    "example": "周五收盘后公告且下周一休市。以真实交易日历确定首个可反应交易日，只有日期时保留两种对齐方案对比。",
    "fields": [
      "证券代码",
      "披露时点",
      "交易日",
      "估计窗",
      "事件窗",
      "实际收益",
      "预期收益",
      "异常收益",
      "重叠事件"
    ],
    "deliverable": "事件日历与异常收益表",
    "checks": [
      "估计窗是否包含事件日信息？",
      "是否只留下显著的窗口？"
    ],
    "references": [
      {
        "name": "沃顿 WRDS · CIZ 事件研究宏",
        "url": "https://wrds-www.wharton.upenn.edu/pages/wrds-research/macros/run-an-event-study-ciz-format-macro/",
        "use": "核对估计窗、间隔和事件窗的交易日参数，示例设置不能直接当作项目要求。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      },
      {
        "name": "上海证券交易所 · 科创板公司公告示例",
        "url": "https://star.sse.com.cn/star/market/stocklist/info/announcement/index.shtml?COMPANY_CODE=688057",
        "use": "按证券代码定位公告并核对披露日期，精确时点另查原始披露。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      }
    ],
    "instructions": "# 金融研究\n\n先读[本专业知识库](references/knowledge.json)，按任务书确认研究对象、观察单位与资料权限。材料不足时标出缺项，先交付分析方案和空表。只用真实来源与作者提供的材料，练习情境不能作为项目事实。\n\n## 事件日如何确定\n\n保存首次披露来源、时区和时点。用交易日历标记公告后首个可交易时点，单列停牌、补充公告及同日其他事件。\n\n## 怎样计算异常收益\n\n将估计窗、间隔和事件窗分开。统一复权与基准口径，按日核对实际和预期收益，预先确定替代窗口。\n\n## 向作者交付\n\n用[空白底稿](assets/worksheet.csv)整理事件日历与异常收益表。按研究设计增减字段，给每个判断附上原文位置、数据行或计算步骤。知识库中的 references 是方法和项目线索，正式引用前打开原文核对适用范围。原稿修改保留作者观点与不确定性，不代写提交稿。\n\n- 估计窗是否包含事件日信息？\n- 是否只留下显著的窗口？\n- 事件图以相对交易日为横轴，注明收益单位和区间估计方法。"
  },
  "市场营销": {
    "aliases": [
      "营销管理",
      "市场营销专业"
    ],
    "question": "不同获客渠道的到访用户在相同观察期内转化率有何差异？",
    "queries": [
      "渠道归因 AND 转化率 AND 用户行为",
      "marketing attribution AND conversion rate AND acquisition channel"
    ],
    "method": "查平台指标说明，固定归因窗口和用户去重规则。按首次到访分组，计算完成目标的唯一用户数占同组到访用户数的比例。",
    "materials": [
      "渠道归因规则",
      "匿名事件汇总",
      "转化漏斗底稿"
    ],
    "risk": "排查跨渠道重复用户和窗口未满的样本。渠道差异可能来自客群选择。",
    "layout": "漏斗表逐层写明分母和观察期，区分订单数与购买人数。",
    "templateVariables": [
      "respondent_id",
      "construct"
    ],
    "discipline": "市场营销",
    "skill": "paper-marketing",
    "focus": "渠道归因与转化实验",
    "scenarios": [
      {
        "topic": "渠道转化率如何定义",
        "procedure": "先定获客用户或会话口径。固定归因窗口和去重键，同一人跨渠道访问时分别留存首触和成交会话。"
      },
      {
        "topic": "何时可以说明增量",
        "procedure": "若有随机实验，核对分流单位、组间污染、预定主指标和观察期。若只有日志，报告渠道关联和客群差异。"
      }
    ],
    "example": "用户首次从搜索进入，后从广告回访购买。首触归因与成交会话归因可能不同，不把两套结果相加。",
    "fields": [
      "匿名用户",
      "会话编号",
      "首触渠道",
      "本次渠道",
      "到访时间",
      "观察截止",
      "目标事件",
      "实验组"
    ],
    "deliverable": "渠道分母表与归因对照表",
    "checks": [
      "是否把订单数当成购买人数？",
      "新用户的转化窗口是否已经完整？"
    ],
    "references": [
      {
        "name": "Google Analytics · 用户获取与流量获取报告",
        "url": "https://support.google.com/analytics/answer/14731736?hl=zh-Hans",
        "use": "区分首次用户来源和会话来源，避免分母跨口径。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      },
      {
        "name": "Kohavi · 在线对照实验课程材料",
        "url": "https://www.exp-platform.com/Documents/2014-10-11MITCodeKohaviExP.pdf",
        "use": "核对随机分流、对照组与评价指标，区分观察性比较与实验。",
        "checked": "2026-12-14",
        "basis": "公开检索记录与摘要，引用前复核原文"
      }
    ],
    "instructions": "# 市场营销研究\n\n先读[本专业知识库](references/knowledge.json)，按任务书确认研究对象、观察单位与资料权限。材料不足时标出缺项，先交付分析方案和空表。只用真实来源与作者提供的材料，练习情境不能作为项目事实。\n\n## 渠道转化率如何定义\n\n先定获客用户或会话口径。固定归因窗口和去重键，同一人跨渠道访问时分别留存首触和成交会话。\n\n## 何时可以说明增量\n\n若有随机实验，核对分流单位、组间污染、预定主指标和观察期。若只有日志，报告渠道关联和客群差异。\n\n## 向作者交付\n\n用[空白底稿](assets/worksheet.csv)整理渠道分母表与归因对照表。按研究设计增减字段，给每个判断附上原文位置、数据行或计算步骤。知识库中的 references 是方法和项目线索，正式引用前打开原文核对适用范围。原稿修改保留作者观点与不确定性，不代写提交稿。\n\n- 是否把订单数当成购买人数？\n- 新用户的转化窗口是否已经完整？\n- 漏斗表逐层写明分母和观察期，区分订单数与购买人数。"
  },
  "力学": {
    "aliases": [
      "理论力学"
    ],
    "discipline": "力学",
    "skill": "paper-mechanics",
    "focus": "梁挠度与边界假设",
    "fields": [
      "支承类型",
      "载荷单位",
      "解析解",
      "数值解",
      "相对误差"
    ],
    "deliverable": "梁挠度与边界假设底稿",
    "question": "研究梁挠度与边界假设时，如何从支承类型追溯到相对误差，哪些记录不能直接比较？",
    "queries": [
      "力学 AND 梁挠度与边界假设",
      "梁挠度与边界假设 AND 相对误差"
    ],
    "method": "对照简支与固支假设，手算极限工况后再比较位移。",
    "risk": "解析值接近零时改报绝对误差，检查坐标正方向。",
    "layout": "以支承类型为索引，单列相对误差和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "支承类型来源记录",
      "梁挠度与边界假设工作表",
      "相对误差复核说明"
    ],
    "templateVariables": [
      "支承类型",
      "载荷单位",
      "解析解",
      "数值解",
      "相对误差"
    ],
    "scenarios": [
      {
        "topic": "整理梁挠度与边界假设的证据",
        "procedure": "对照简支与固支假设，手算极限工况后再比较位移。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "解析值接近零时改报绝对误差，检查坐标正方向。"
      }
    ],
    "checks": [
      "支承类型与载荷单位能否定位到同一份原始材料？",
      "调整解析解的口径后，相对误差的解释是否仍然成立？"
    ],
    "example": "抽取一条支承类型记录，沿“支承类型 → 载荷单位 → 解析解 → 数值解 → 相对误差”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "COMSOL 模型收敛与精度",
        "url": "https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_modeling.19.043.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 力学 · 梁挠度与边界假设\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理梁挠度与边界假设底稿\n\n对照简支与固支假设，手算极限工况后再比较位移。用[空白表格](assets/worksheet.csv)记录支承类型、载荷单位、解析解、数值解、相对误差。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究梁挠度与边界假设时，如何从支承类型追溯到相对误差，哪些记录不能直接比较？ 抽取一条支承类型记录，沿“支承类型 → 载荷单位 → 解析解 → 数值解 → 相对误差”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n解析值接近零时改报绝对误差，检查坐标正方向。以支承类型为索引，单列相对误差和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "机械工程": {
    "aliases": [
      "机械设计"
    ],
    "discipline": "机械工程",
    "skill": "paper-mechanical",
    "focus": "零件静力分析与设计复核",
    "fields": [
      "图号",
      "材料牌号",
      "载荷工况",
      "网格尺寸",
      "位移",
      "应力位置"
    ],
    "deliverable": "零件静力分析与设计复核底稿",
    "question": "网格细化后位移与应力为何表现不同？",
    "queries": [
      "机械工程 AND 零件静力分析与设计复核",
      "finite element mesh convergence displacement"
    ],
    "method": "从装配图追踪载荷路径，核对尺寸链和约束自由度，再与简化计算对照。",
    "risk": "网格细化后峰值持续升高时检查尖角奇异性，另报远离奇点的位移。",
    "layout": "以图号为索引，单列应力位置和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "图纸与版本",
      "材料及边界条件表",
      "网格与测点结果"
    ],
    "templateVariables": [
      "图号",
      "材料牌号",
      "载荷工况",
      "网格尺寸",
      "位移",
      "应力位置"
    ],
    "scenarios": [
      {
        "topic": "整理零件静力分析与设计复核的证据",
        "procedure": "从装配图追踪载荷路径，核对尺寸链和约束自由度，再与简化计算对照。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "网格细化后峰值持续升高时检查尖角奇异性，另报远离奇点的位移。"
      },
      {
        "topic": "网格收敛",
        "procedure": "固定测点，用相邻两轮位移差的绝对值除以细网格位移绝对值；分母接近零时报告绝对差。"
      }
    ],
    "checks": [
      "载荷和反力能否闭合？",
      "仿真工况是否与图纸版次一致？"
    ],
    "example": "若位移趋稳但尖角峰值持续增加，把峰值位置与圆角建模假设一起列出。",
    "references": [
      {
        "name": "COMSOL 模型收敛与精度",
        "url": "https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_modeling.19.043.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST 材料数据仓库",
        "url": "https://www.nist.gov/programs-projects/materials-data-repository",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 机械工程 · 零件静力分析与设计复核\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理零件静力分析与设计复核底稿\n\n从装配图追踪载荷路径，核对尺寸链和约束自由度，再与简化计算对照。用[空白表格](assets/worksheet.csv)记录图号、材料牌号、载荷工况、网格尺寸、位移、应力位置。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n网格细化后位移与应力为何表现不同？ 若位移趋稳但尖角峰值持续增加，把峰值位置与圆角建模假设一起列出。\n\n## 复核\n\n网格细化后峰值持续升高时检查尖角奇异性，另报远离奇点的位移。以图号为索引，单列应力位置和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "仪器科学": {
    "aliases": [
      "测控技术"
    ],
    "discipline": "仪器科学",
    "skill": "paper-instrumentation",
    "focus": "传感器校准曲线",
    "fields": [
      "量程",
      "参考值",
      "示值",
      "升降程",
      "重复次数",
      "不确定度"
    ],
    "deliverable": "传感器校准曲线底稿",
    "question": "研究传感器校准曲线时，如何从量程追溯到不确定度，哪些记录不能直接比较？",
    "queries": [
      "仪器科学 AND 传感器校准曲线",
      "传感器校准曲线 AND 不确定度"
    ],
    "method": "按升程和降程分别绘制残差，区分回程差和重复性。",
    "risk": "未记录参考器具校准状态时保留相对比较，避免宣称绝对精度。",
    "layout": "以量程为索引，单列不确定度和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "量程来源记录",
      "传感器校准曲线工作表",
      "不确定度复核说明"
    ],
    "templateVariables": [
      "量程",
      "参考值",
      "示值",
      "升降程",
      "重复次数",
      "不确定度"
    ],
    "scenarios": [
      {
        "topic": "整理传感器校准曲线的证据",
        "procedure": "按升程和降程分别绘制残差，区分回程差和重复性。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "未记录参考器具校准状态时保留相对比较，避免宣称绝对精度。"
      }
    ],
    "checks": [
      "量程与参考值能否定位到同一份原始材料？",
      "调整示值的口径后，不确定度的解释是否仍然成立？"
    ],
    "example": "抽取一条量程记录，沿“量程 → 参考值 → 示值 → 升降程 → 重复次数 → 不确定度”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "SciPy Welch 功率谱估计",
        "url": "https://docs.scipy.org/doc/scipy-0.17.0/reference/generated/scipy.signal.welch.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 仪器科学 · 传感器校准曲线\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理传感器校准曲线底稿\n\n按升程和降程分别绘制残差，区分回程差和重复性。用[空白表格](assets/worksheet.csv)记录量程、参考值、示值、升降程、重复次数、不确定度。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究传感器校准曲线时，如何从量程追溯到不确定度，哪些记录不能直接比较？ 抽取一条量程记录，沿“量程 → 参考值 → 示值 → 升降程 → 重复次数 → 不确定度”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n未记录参考器具校准状态时保留相对比较，避免宣称绝对精度。以量程为索引，单列不确定度和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "材料工程": {
    "aliases": [
      "材料学"
    ],
    "discipline": "材料工程",
    "skill": "paper-materials",
    "focus": "材料批次与性能离散",
    "fields": [
      "样品编号",
      "批次",
      "状态",
      "试样尺寸",
      "性能单位",
      "失效模式"
    ],
    "deliverable": "材料批次与性能离散底稿",
    "question": "工况差异还是批次变化导致性能离散？",
    "queries": [
      "材料工程 AND 材料批次与性能离散",
      "materials property variability batch effects"
    ],
    "method": "按批次关联表征图和测试曲线，标明取样位置与方向。",
    "risk": "同一试样多次读数不能充当多个独立试样，异常点需保留原始记录。",
    "layout": "以样品编号为索引，单列失效模式和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "材料批次表",
      "试样记录",
      "原始测试曲线"
    ],
    "templateVariables": [
      "样品编号",
      "批次",
      "状态",
      "试样尺寸",
      "性能单位",
      "失效模式"
    ],
    "scenarios": [
      {
        "topic": "整理材料批次与性能离散的证据",
        "procedure": "按批次关联表征图和测试曲线，标明取样位置与方向。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "同一试样多次读数不能充当多个独立试样，异常点需保留原始记录。"
      },
      {
        "topic": "材料性能",
        "procedure": "按试样编号连接制备记录和已取得的测试曲线，分别报告批内与批间变化。"
      }
    ],
    "checks": [
      "独立试样数是否可复算？",
      "表征图是否有比例尺？"
    ],
    "example": "同一根试样重复测量多次，仅用于估计重复性。",
    "references": [
      {
        "name": "NIST 材料数据仓库",
        "url": "https://www.nist.gov/programs-projects/materials-data-repository",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 材料工程 · 材料批次与性能离散\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理材料批次与性能离散底稿\n\n按批次关联表征图和测试曲线，标明取样位置与方向。用[空白表格](assets/worksheet.csv)记录样品编号、批次、状态、试样尺寸、性能单位、失效模式。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n工况差异还是批次变化导致性能离散？ 同一根试样重复测量多次，仅用于估计重复性。\n\n## 复核\n\n同一试样多次读数不能充当多个独立试样，异常点需保留原始记录。以样品编号为索引，单列失效模式和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "能源动力": {
    "aliases": [
      "能源动力工程"
    ],
    "discipline": "能源动力",
    "skill": "paper-energy",
    "focus": "换热系统能量收支",
    "fields": [
      "工况",
      "入口温度",
      "出口温度",
      "质量流量",
      "热负荷",
      "平衡偏差"
    ],
    "deliverable": "换热系统能量收支底稿",
    "question": "换热器两侧计算热负荷为何不一致？",
    "queries": [
      "能源动力 AND 换热系统能量收支",
      "heat exchanger energy balance uncertainty"
    ],
    "method": "统一单位后按冷热侧分别算热量变化，列明稳态判定与散热假设。",
    "risk": "热量不闭合时先核查时间对齐和物性参数，仿真另做网格敏感性分析。",
    "layout": "以工况为索引，单列平衡偏差和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "系统边界图",
      "温度流量记录",
      "物性与热平衡表"
    ],
    "templateVariables": [
      "工况",
      "入口温度",
      "出口温度",
      "质量流量",
      "热负荷",
      "平衡偏差"
    ],
    "scenarios": [
      {
        "topic": "整理换热系统能量收支的证据",
        "procedure": "统一单位后按冷热侧分别算热量变化，列明稳态判定与散热假设。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "热量不闭合时先核查时间对齐和物性参数，仿真另做网格敏感性分析。"
      },
      {
        "topic": "换热系统",
        "procedure": "单相、比热近似恒定时按质量流量乘比热乘温差估算热负荷，明确正负号和热损失边界。"
      }
    ],
    "checks": [
      "是否发生相变？",
      "质量流量和体积流量是否混用？"
    ],
    "example": "若测点来自不同采样时刻，先对齐稳态时间窗后再讨论散热。",
    "references": [
      {
        "name": "OpenFOAM 离散格式示例",
        "url": "https://doc.openfoam.com/2606/tools/processing/numerics/schemes/divergence/example",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "COMSOL 模型收敛与精度",
        "url": "https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_modeling.19.043.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 能源动力 · 换热系统能量收支\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理换热系统能量收支底稿\n\n统一单位后按冷热侧分别算热量变化，列明稳态判定与散热假设。用[空白表格](assets/worksheet.csv)记录工况、入口温度、出口温度、质量流量、热负荷、平衡偏差。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n换热器两侧计算热负荷为何不一致？ 若测点来自不同采样时刻，先对齐稳态时间窗后再讨论散热。\n\n## 复核\n\n热量不闭合时先核查时间对齐和物性参数，仿真另做网格敏感性分析。以工况为索引，单列平衡偏差和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "电气工程": {
    "aliases": [
      "电气自动化"
    ],
    "discipline": "电气工程",
    "skill": "paper-electrical",
    "focus": "配电负荷与能耗核算",
    "fields": [
      "回路",
      "电压口径",
      "功率因数",
      "有功功率",
      "时段",
      "电量"
    ],
    "deliverable": "配电负荷与能耗核算底稿",
    "question": "设备铭牌功率为何不能直接作为月电量？",
    "queries": [
      "电气工程 AND 配电负荷与能耗核算",
      "electrical energy metering active power"
    ],
    "method": "用已有测量记录核对单相与三相口径，比较分项积分和总表电量。",
    "risk": "峰值功率与周期平均功率不能直接相加，先对齐采样间隔。",
    "layout": "以回路为索引，单列电量和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "回路清单",
      "分项功率记录",
      "电表起止读数"
    ],
    "templateVariables": [
      "回路",
      "电压口径",
      "功率因数",
      "有功功率",
      "时段",
      "电量"
    ],
    "scenarios": [
      {
        "topic": "整理配电负荷与能耗核算的证据",
        "procedure": "用已有测量记录核对单相与三相口径，比较分项积分和总表电量。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "峰值功率与周期平均功率不能直接相加，先对齐采样间隔。"
      },
      {
        "topic": "能耗核算",
        "procedure": "等间隔记录按各时段平均有功功率乘以小时数后求和，注明千瓦与千瓦时。"
      }
    ],
    "checks": [
      "有功与视在功率是否分开？",
      "是否标注采样间隔？"
    ],
    "example": "照明分表与总表有差额时先查计量范围和时间戳，再查计量偏差。",
    "references": [
      {
        "name": "MIT 电路定律课程材料",
        "url": "https://ocw.mit.edu/courses/6-071j-introduction-to-electronics-signals-and-measurement-spring-2006/resources/03_kirchhoff1/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 电气工程 · 配电负荷与能耗核算\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理配电负荷与能耗核算底稿\n\n用已有测量记录核对单相与三相口径，比较分项积分和总表电量。用[空白表格](assets/worksheet.csv)记录回路、电压口径、功率因数、有功功率、时段、电量。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n设备铭牌功率为何不能直接作为月电量？ 照明分表与总表有差额时先查计量范围和时间戳，再查计量偏差。\n\n## 复核\n\n峰值功率与周期平均功率不能直接相加，先对齐采样间隔。以回路为索引，单列电量和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "电子信息": {
    "aliases": [
      "电子工程"
    ],
    "discipline": "电子信息",
    "skill": "paper-electronics",
    "focus": "采样信号频谱与噪声",
    "fields": [
      "通道",
      "采样率",
      "窗函数",
      "段长",
      "频率",
      "谱密度单位"
    ],
    "deliverable": "采样信号频谱与噪声底稿",
    "question": "采样频率和分段长度如何影响谱峰分辨？",
    "queries": [
      "电子信息 AND 采样信号频谱与噪声",
      "Welch power spectral density frequency resolution"
    ],
    "method": "保留时域记录，说明去趋势、窗长、重叠比例和频率分辨率。",
    "risk": "更换段长复核谱峰，区分功率谱与功率谱密度的单位。",
    "layout": "以通道为索引，单列谱密度单位和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "波形记录",
      "采样与窗口参数",
      "频谱图及单位"
    ],
    "templateVariables": [
      "通道",
      "采样率",
      "窗函数",
      "段长",
      "频率",
      "谱密度单位"
    ],
    "scenarios": [
      {
        "topic": "整理采样信号频谱与噪声的证据",
        "procedure": "保留时域记录，说明去趋势、窗长、重叠比例和频率分辨率。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "更换段长复核谱峰，区分功率谱与功率谱密度的单位。"
      },
      {
        "topic": "频谱分析",
        "procedure": "对实值信号核查奈奎斯特频率和有效带宽。标出 FFT 频率栅格间隔与实际窗分辨能力。"
      }
    ],
    "checks": [
      "幅度和功率是否混用？",
      "不同通道的增益是否可比？"
    ],
    "example": "零填充后谱线变密时，不能据此认定已经分开两个相邻信号。",
    "references": [
      {
        "name": "SciPy Welch 功率谱估计",
        "url": "https://docs.scipy.org/doc/scipy-0.17.0/reference/generated/scipy.signal.welch.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "MIT 电路定律课程材料",
        "url": "https://ocw.mit.edu/courses/6-071j-introduction-to-electronics-signals-and-measurement-spring-2006/resources/03_kirchhoff1/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 电子信息 · 采样信号频谱与噪声\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理采样信号频谱与噪声底稿\n\n保留时域记录，说明去趋势、窗长、重叠比例和频率分辨率。用[空白表格](assets/worksheet.csv)记录通道、采样率、窗函数、段长、频率、谱密度单位。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n采样频率和分段长度如何影响谱峰分辨？ 零填充后谱线变密时，不能据此认定已经分开两个相邻信号。\n\n## 复核\n\n更换段长复核谱峰，区分功率谱与功率谱密度的单位。以通道为索引，单列谱密度单位和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "通信工程": {
    "aliases": [
      "通信技术"
    ],
    "discipline": "通信工程",
    "skill": "paper-communications",
    "focus": "数字通信误码曲线",
    "fields": [
      "调制方式",
      "信噪比定义",
      "比特数",
      "错误数",
      "随机种子",
      "置信区间"
    ],
    "deliverable": "数字通信误码曲线底稿",
    "question": "有限比特测试能支持怎样的误码率判断？",
    "queries": [
      "通信工程 AND 数字通信误码曲线",
      "bit error rate confidence interval"
    ],
    "method": "固定信道假设与编码率，逐个信噪点记录错误数和总比特数。",
    "risk": "零错误样本仍报告试验规模与误码率上界，不能写成零风险。",
    "layout": "以调制方式为索引，单列置信区间和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "信道与调制设置",
      "逐点错误计数",
      "置信区间底稿"
    ],
    "templateVariables": [
      "调制方式",
      "信噪比定义",
      "比特数",
      "错误数",
      "随机种子",
      "置信区间"
    ],
    "scenarios": [
      {
        "topic": "整理数字通信误码曲线的证据",
        "procedure": "固定信道假设与编码率，逐个信噪点记录错误数和总比特数。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "零错误样本仍报告试验规模与误码率上界，不能写成零风险。"
      },
      {
        "topic": "误码评估",
        "procedure": "逐个信噪点以错误比特数除以有效总比特数，说明置信度与独立性假设。"
      }
    ],
    "checks": [
      "横轴是 Eb/N0 还是 SNR？",
      "是否区分误包与误比特？"
    ],
    "example": "低误码区若仅跑很短序列，曲线末端须同时标注试验规模。",
    "references": [
      {
        "name": "MathWorks 误码率置信区间",
        "url": "https://kr.mathworks.com/help/releases/R2025a/comm/ref/berconfint.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "SciPy Welch 功率谱估计",
        "url": "https://docs.scipy.org/doc/scipy-0.17.0/reference/generated/scipy.signal.welch.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 通信工程 · 数字通信误码曲线\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理数字通信误码曲线底稿\n\n固定信道假设与编码率，逐个信噪点记录错误数和总比特数。用[空白表格](assets/worksheet.csv)记录调制方式、信噪比定义、比特数、错误数、随机种子、置信区间。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n有限比特测试能支持怎样的误码率判断？ 低误码区若仅跑很短序列，曲线末端须同时标注试验规模。\n\n## 复核\n\n零错误样本仍报告试验规模与误码率上界，不能写成零风险。以调制方式为索引，单列置信区间和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "自动化": {
    "aliases": [
      "控制工程"
    ],
    "discipline": "自动化",
    "skill": "paper-automation",
    "focus": "控制系统阶跃响应",
    "fields": [
      "模型版本",
      "采样周期",
      "参考值",
      "超调量",
      "调节时间",
      "稳态误差"
    ],
    "deliverable": "控制系统阶跃响应底稿",
    "question": "两套控制方案谁更快进入允许误差带？",
    "queries": [
      "自动化 AND 控制系统阶跃响应",
      "step response settling time overshoot"
    ],
    "method": "统一初始条件、允许误差带和仿真时长，比较基线与候选控制器。",
    "risk": "输出未进入并保持在误差带内时标为未稳定，核查饱和与噪声。",
    "layout": "以模型版本为索引，单列稳态误差和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "仿真模型版本",
      "输入与采样配置",
      "阶跃响应记录"
    ],
    "templateVariables": [
      "模型版本",
      "采样周期",
      "参考值",
      "超调量",
      "调节时间",
      "稳态误差"
    ],
    "scenarios": [
      {
        "topic": "整理控制系统阶跃响应的证据",
        "procedure": "统一初始条件、允许误差带和仿真时长，比较基线与候选控制器。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "输出未进入并保持在误差带内时标为未稳定，核查饱和与噪声。"
      },
      {
        "topic": "动态响应",
        "procedure": "先约定误差带，调节时间取进入后不再越界的最早时刻，记录观察窗长度。"
      }
    ],
    "checks": [
      "稳态定义一致吗？",
      "观察期是否足够？"
    ],
    "example": "曲线两次穿过误差带时，第一次穿越不能作为调节时间。",
    "references": [
      {
        "name": "MathWorks 时域响应指标",
        "url": "https://de.mathworks.com/help/control/ug/obtain-system-characteristics.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "ACM · Artifact Review and Badging",
        "url": "https://www.acm.org/publications/policies/artifact-review-and-badging-current",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 自动化 · 控制系统阶跃响应\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理控制系统阶跃响应底稿\n\n统一初始条件、允许误差带和仿真时长，比较基线与候选控制器。用[空白表格](assets/worksheet.csv)记录模型版本、采样周期、参考值、超调量、调节时间、稳态误差。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n两套控制方案谁更快进入允许误差带？ 曲线两次穿过误差带时，第一次穿越不能作为调节时间。\n\n## 复核\n\n输出未进入并保持在误差带内时标为未稳定，核查饱和与噪声。以模型版本为索引，单列稳态误差和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "机器人工程": {
    "aliases": [
      "机器人技术"
    ],
    "discipline": "机器人工程",
    "skill": "paper-robotics",
    "focus": "教学机械臂仿真轨迹",
    "fields": [
      "参考坐标系",
      "时间戳",
      "目标位姿",
      "实际位姿",
      "位置误差",
      "角度误差"
    ],
    "deliverable": "教学机械臂仿真轨迹底稿",
    "question": "轨迹偏差来自运动模型还是时间同步？",
    "queries": [
      "机器人工程 AND 教学机械臂仿真轨迹",
      "ROS tf2 trajectory alignment"
    ],
    "method": "把仿真轨迹转换到同一坐标系并对齐时间，再分别统计姿态与位置误差。",
    "risk": "坐标系方向、角度单位或时钟不一致时先修正数据映射。",
    "layout": "以参考坐标系为索引，单列角度误差和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "仿真场景",
      "坐标变换树",
      "轨迹与时间戳"
    ],
    "templateVariables": [
      "参考坐标系",
      "时间戳",
      "目标位姿",
      "实际位姿",
      "位置误差",
      "角度误差"
    ],
    "scenarios": [
      {
        "topic": "整理教学机械臂仿真轨迹的证据",
        "procedure": "把仿真轨迹转换到同一坐标系并对齐时间，再分别统计姿态与位置误差。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "坐标系方向、角度单位或时钟不一致时先修正数据映射。"
      },
      {
        "topic": "教学仿真",
        "procedure": "按时间戳查询坐标变换，把目标与实际位姿统一到同一参考系，分别报告平移误差和角度误差。"
      }
    ],
    "checks": [
      "是否混用弧度和角度？",
      "缺失变换的时刻是否单列？"
    ],
    "example": "时钟固定偏移会使动态误差变大，先用静止段和时间戳核对。",
    "references": [
      {
        "name": "ROS 2 tf2 坐标系",
        "url": "https://docs.ros.org/en/rolling/ROS-Framework/interfaces/Working-with-interfaces/About-Tf2/About-Tf2.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "MathWorks 时域响应指标",
        "url": "https://de.mathworks.com/help/control/ug/obtain-system-characteristics.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 机器人工程 · 教学机械臂仿真轨迹\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理教学机械臂仿真轨迹底稿\n\n把仿真轨迹转换到同一坐标系并对齐时间，再分别统计姿态与位置误差。用[空白表格](assets/worksheet.csv)记录参考坐标系、时间戳、目标位姿、实际位姿、位置误差、角度误差。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n轨迹偏差来自运动模型还是时间同步？ 时钟固定偏移会使动态误差变大，先用静止段和时间戳核对。\n\n## 复核\n\n坐标系方向、角度单位或时钟不一致时先修正数据映射。以参考坐标系为索引，单列角度误差和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "人工智能": {
    "aliases": [
      "机器学习"
    ],
    "discipline": "人工智能",
    "skill": "paper-artificial-intelligence",
    "focus": "模型泛化与消融实验",
    "fields": [
      "数据版本",
      "分组键",
      "训练划分",
      "模型版本",
      "随机种子",
      "主指标"
    ],
    "deliverable": "模型泛化与消融实验底稿",
    "question": "模型提升能否在未见过的主体上保持？",
    "queries": [
      "人工智能 AND 模型泛化与消融实验",
      "grouped cross validation data leakage ablation"
    ],
    "method": "按主体或时间隔离测试集，只用训练数据拟合预处理，保持基线预算一致。",
    "risk": "消融每次仅改变一个因素，类别不均衡时补充分组召回率与混淆矩阵。",
    "layout": "以数据版本为索引，单列主指标和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "数据划分清单",
      "训练配置版本",
      "逐次评估结果"
    ],
    "templateVariables": [
      "数据版本",
      "分组键",
      "训练划分",
      "模型版本",
      "随机种子",
      "主指标"
    ],
    "scenarios": [
      {
        "topic": "整理模型泛化与消融实验的证据",
        "procedure": "按主体或时间隔离测试集，只用训练数据拟合预处理，保持基线预算一致。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "消融每次仅改变一个因素，类别不均衡时补充分组召回率与混淆矩阵。"
      },
      {
        "topic": "模型评估",
        "procedure": "按主体分组后划分训练和测试集，同一划分比较基线与候选模型。记录每个随机种子的差值。"
      }
    ],
    "checks": [
      "是否用测试集选超参数？",
      "是否报告失败类别？"
    ],
    "example": "同一人多张图片随机拆分会泄漏身份线索，改按主体划分后重测。",
    "references": [
      {
        "name": "scikit-learn 数据泄漏与常见误区",
        "url": "https://scikit-learn.org/dev/_sources/common_pitfalls.rst.txt",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "ACM · Artifact Review and Badging",
        "url": "https://www.acm.org/publications/policies/artifact-review-and-badging-current",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 人工智能 · 模型泛化与消融实验\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理模型泛化与消融实验底稿\n\n按主体或时间隔离测试集，只用训练数据拟合预处理，保持基线预算一致。用[空白表格](assets/worksheet.csv)记录数据版本、分组键、训练划分、模型版本、随机种子、主指标。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n模型提升能否在未见过的主体上保持？ 同一人多张图片随机拆分会泄漏身份线索，改按主体划分后重测。\n\n## 复核\n\n消融每次仅改变一个因素，类别不均衡时补充分组召回率与混淆矩阵。以数据版本为索引，单列主指标和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "数据科学": {
    "aliases": [
      "大数据技术"
    ],
    "discipline": "数据科学",
    "skill": "paper-data-science",
    "focus": "数据治理与预测评估",
    "fields": [
      "样本键",
      "数据时间",
      "标签窗口",
      "缺失规则",
      "特征可用时点",
      "验证误差"
    ],
    "deliverable": "数据治理与预测评估底稿",
    "question": "预测准确率是否受未来信息泄漏影响？",
    "queries": [
      "数据科学 AND 数据治理与预测评估",
      "temporal validation feature leakage"
    ],
    "method": "检查联表前后行数与唯一键，按预测时点重建可见特征。",
    "risk": "删除预测后才产生的字段，用时间外样本复算误差。",
    "layout": "以样本键为索引，单列验证误差和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "数据字典",
      "特征时间表",
      "时间外验证集说明"
    ],
    "templateVariables": [
      "样本键",
      "数据时间",
      "标签窗口",
      "缺失规则",
      "特征可用时点",
      "验证误差"
    ],
    "scenarios": [
      {
        "topic": "整理数据治理与预测评估的证据",
        "procedure": "检查联表前后行数与唯一键，按预测时点重建可见特征。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "删除预测后才产生的字段，用时间外样本复算误差。"
      },
      {
        "topic": "预测时点",
        "procedure": "为样本保留预测时点、特征生成时间与标签观察截止，确保所有特征在预测时已经可得。"
      }
    ],
    "checks": [
      "联表是否重复样本？",
      "特征编码是否只拟合训练集？"
    ],
    "example": "把订单最终退款状态作为下单当天的特征会高估模型效果。",
    "references": [
      {
        "name": "scikit-learn 数据泄漏与常见误区",
        "url": "https://scikit-learn.org/dev/_sources/common_pitfalls.rst.txt",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "国家统计局 · 分省年度数据查询答复",
        "url": "https://www.stats.gov.cn/hd/lyzx/zxgk/202405/t20240524_1953670.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 数据科学 · 数据治理与预测评估\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理数据治理与预测评估底稿\n\n检查联表前后行数与唯一键，按预测时点重建可见特征。用[空白表格](assets/worksheet.csv)记录样本键、数据时间、标签窗口、缺失规则、特征可用时点、验证误差。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n预测准确率是否受未来信息泄漏影响？ 把订单最终退款状态作为下单当天的特征会高估模型效果。\n\n## 复核\n\n删除预测后才产生的字段，用时间外样本复算误差。以样本键为索引，单列验证误差和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "物联网": {
    "aliases": [
      "物联网技术"
    ],
    "discipline": "物联网",
    "skill": "paper-iot",
    "focus": "传感器消息可靠性",
    "fields": [
      "设备匿名号",
      "消息序号",
      "发送时间",
      "到达时间",
      "服务质量等级",
      "重复标记"
    ],
    "deliverable": "传感器消息可靠性底稿",
    "question": "网络重连时的重复上报如何影响采集完整率？",
    "queries": [
      "物联网 AND 传感器消息可靠性",
      "MQTT duplicate delivery telemetry completeness"
    ],
    "method": "对齐时钟后按消息序号去重，分开统计设备上报与应用层接收。",
    "risk": "断线重连后核对缓存补发，重复消息不计为新增样本。",
    "layout": "以设备匿名号为索引，单列重复标记和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "设备与采样计划",
      "消息日志",
      "重连事件记录"
    ],
    "templateVariables": [
      "设备匿名号",
      "消息序号",
      "发送时间",
      "到达时间",
      "服务质量等级",
      "重复标记"
    ],
    "scenarios": [
      {
        "topic": "整理传感器消息可靠性的证据",
        "procedure": "对齐时钟后按消息序号去重，分开统计设备上报与应用层接收。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "断线重连后核对缓存补发，重复消息不计为新增样本。"
      },
      {
        "topic": "设备数据",
        "procedure": "用设备、启动周期和消息序号组成去重键。按有效唯一消息数除以计划上报数计算完整率。"
      }
    ],
    "checks": [
      "是否区分消息重发和新采样？",
      "时钟偏差是否可估计？"
    ],
    "example": "设备重启后序号归零，只用设备号加序号会误删新记录。",
    "references": [
      {
        "name": "MQTT 协议规范入口",
        "url": "https://mqtt.org/mqtt-specification/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "Grafana k6 · Thresholds",
        "url": "https://grafana.com/docs/k6/latest/using-k6/thresholds/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 物联网 · 传感器消息可靠性\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理传感器消息可靠性底稿\n\n对齐时钟后按消息序号去重，分开统计设备上报与应用层接收。用[空白表格](assets/worksheet.csv)记录设备匿名号、消息序号、发送时间、到达时间、服务质量等级、重复标记。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n网络重连时的重复上报如何影响采集完整率？ 设备重启后序号归零，只用设备号加序号会误删新记录。\n\n## 复核\n\n断线重连后核对缓存补发，重复消息不计为新增样本。以设备匿名号为索引，单列重复标记和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "土木工程": {
    "aliases": [
      "土木"
    ],
    "discipline": "土木工程",
    "skill": "paper-civil",
    "focus": "结构模型与图纸一致性",
    "fields": [
      "构件编号",
      "图纸版次",
      "截面",
      "材料等级",
      "计算工况",
      "复核差异"
    ],
    "deliverable": "结构模型与图纸一致性底稿",
    "question": "设计变更后哪些计算结果必须复查？",
    "queries": [
      "土木工程 AND 结构模型与图纸一致性",
      "IFC model validation structural consistency"
    ],
    "method": "用构件编号连接图纸、模型与计算书，逐项核对边界条件和单位。",
    "risk": "支座或截面变更后重查受影响构件，工程验收另核现行规范与资质要求。",
    "layout": "以构件编号为索引，单列复核差异和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "图纸版本表",
      "模型导出清单",
      "计算书定位表"
    ],
    "templateVariables": [
      "构件编号",
      "图纸版次",
      "截面",
      "材料等级",
      "计算工况",
      "复核差异"
    ],
    "scenarios": [
      {
        "topic": "整理结构模型与图纸一致性的证据",
        "procedure": "用构件编号连接图纸、模型与计算书，逐项核对边界条件和单位。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "支座或截面变更后重查受影响构件，工程验收另核现行规范与资质要求。"
      },
      {
        "topic": "模型对照",
        "procedure": "按构件唯一编号列设计版、建模版、计算版的截面与支承差异，记录修改传递路径。"
      }
    ],
    "checks": [
      "几何和荷载单位一致吗？",
      "每项结论是否有对应规范版本？"
    ],
    "example": "同名构件在不同楼层尺寸不同，应用楼层和构件编号组成联合键。",
    "references": [
      {
        "name": "buildingSMART IFC 数据管理指南",
        "url": "https://comms.buildingsmart.org/hubfs/BxLT%20IFC%20Guideline%20FM.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "COMSOL 模型收敛与精度",
        "url": "https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_modeling.19.043.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 土木工程 · 结构模型与图纸一致性\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理结构模型与图纸一致性底稿\n\n用构件编号连接图纸、模型与计算书，逐项核对边界条件和单位。用[空白表格](assets/worksheet.csv)记录构件编号、图纸版次、截面、材料等级、计算工况、复核差异。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n设计变更后哪些计算结果必须复查？ 同名构件在不同楼层尺寸不同，应用楼层和构件编号组成联合键。\n\n## 复核\n\n支座或截面变更后重查受影响构件，工程验收另核现行规范与资质要求。以构件编号为索引，单列复核差异和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "水利工程": {
    "aliases": [
      "水利水电"
    ],
    "discipline": "水利工程",
    "skill": "paper-hydraulics",
    "focus": "流域水量平衡",
    "fields": [
      "站点",
      "时间窗",
      "入流量",
      "出流量",
      "蓄水变化",
      "残差"
    ],
    "deliverable": "流域水量平衡底稿",
    "question": "研究流域水量平衡时，如何从站点追溯到残差，哪些记录不能直接比较？",
    "queries": [
      "水利工程 AND 流域水量平衡",
      "流域水量平衡 AND 残差"
    ],
    "method": "把流量积分为同一时段的体积，说明降雨和蒸发折算范围。",
    "risk": "区分缺测和零流量，核查上下游传播时差与未计支流。",
    "layout": "以站点为索引，单列残差和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "站点来源记录",
      "流域水量平衡工作表",
      "残差复核说明"
    ],
    "templateVariables": [
      "站点",
      "时间窗",
      "入流量",
      "出流量",
      "蓄水变化",
      "残差"
    ],
    "scenarios": [
      {
        "topic": "整理流域水量平衡的证据",
        "procedure": "把流量积分为同一时段的体积，说明降雨和蒸发折算范围。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "区分缺测和零流量，核查上下游传播时差与未计支流。"
      }
    ],
    "checks": [
      "站点与时间窗能否定位到同一份原始材料？",
      "调整入流量的口径后，残差的解释是否仍然成立？"
    ],
    "example": "抽取一条站点记录，沿“站点 → 时间窗 → 入流量 → 出流量 → 蓄水变化 → 残差”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "美国 EPA 水质数据考量",
        "url": "https://www.epa.gov/n-steps-online/data-considerations",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "Copernicus ERA5 逐时再分析",
        "url": "https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-timeseries",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 水利工程 · 流域水量平衡\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理流域水量平衡底稿\n\n把流量积分为同一时段的体积，说明降雨和蒸发折算范围。用[空白表格](assets/worksheet.csv)记录站点、时间窗、入流量、出流量、蓄水变化、残差。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究流域水量平衡时，如何从站点追溯到残差，哪些记录不能直接比较？ 抽取一条站点记录，沿“站点 → 时间窗 → 入流量 → 出流量 → 蓄水变化 → 残差”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n区分缺测和零流量，核查上下游传播时差与未计支流。以站点为索引，单列残差和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "测绘工程": {
    "aliases": [
      "遥感"
    ],
    "discipline": "测绘工程",
    "skill": "paper-surveying",
    "focus": "遥感变化检测",
    "fields": [
      "影像编号",
      "坐标系",
      "时相",
      "比例因子",
      "云掩膜",
      "验证点"
    ],
    "deliverable": "遥感变化检测底稿",
    "question": "研究遥感变化检测时，如何从影像编号追溯到验证点，哪些记录不能直接比较？",
    "queries": [
      "测绘工程 AND 遥感变化检测",
      "遥感变化检测 AND 验证点"
    ],
    "method": "统一投影、像元尺度和季节，按产品说明恢复实际值。",
    "risk": "检查配准偏移和云影，训练点不可兼作独立验证点。",
    "layout": "以影像编号为索引，单列验证点和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "影像编号来源记录",
      "遥感变化检测工作表",
      "验证点复核说明"
    ],
    "templateVariables": [
      "影像编号",
      "坐标系",
      "时相",
      "比例因子",
      "云掩膜",
      "验证点"
    ],
    "scenarios": [
      {
        "topic": "整理遥感变化检测的证据",
        "procedure": "统一投影、像元尺度和季节，按产品说明恢复实际值。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "检查配准偏移和云影，训练点不可兼作独立验证点。"
      }
    ],
    "checks": [
      "影像编号与坐标系能否定位到同一份原始材料？",
      "调整时相的口径后，验证点的解释是否仍然成立？"
    ],
    "example": "抽取一条影像编号记录，沿“影像编号 → 坐标系 → 时相 → 比例因子 → 云掩膜 → 验证点”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "USGS Landsat 比例因子",
        "url": "https://www.usgs.gov/faqs/how-do-i-use-a-scale-factor-landsat-level-2-science-products",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 测绘工程 · 遥感变化检测\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理遥感变化检测底稿\n\n统一投影、像元尺度和季节，按产品说明恢复实际值。用[空白表格](assets/worksheet.csv)记录影像编号、坐标系、时相、比例因子、云掩膜、验证点。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究遥感变化检测时，如何从影像编号追溯到验证点，哪些记录不能直接比较？ 抽取一条影像编号记录，沿“影像编号 → 坐标系 → 时相 → 比例因子 → 云掩膜 → 验证点”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n检查配准偏移和云影，训练点不可兼作独立验证点。以影像编号为索引，单列验证点和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "化学工程": {
    "aliases": [
      "化工"
    ],
    "discipline": "化学工程",
    "skill": "paper-chemical-engineering",
    "focus": "公开流程案例物料衡算",
    "fields": [
      "流程边界",
      "组分",
      "基准时段",
      "输入量",
      "输出量",
      "积累量"
    ],
    "deliverable": "公开流程案例物料衡算底稿",
    "question": "研究公开流程案例物料衡算时，如何从流程边界追溯到积累量，哪些记录不能直接比较？",
    "queries": [
      "化学工程 AND 公开流程案例物料衡算",
      "公开流程案例物料衡算 AND 积累量"
    ],
    "method": "依据已有工艺资料画物流边界，先算总体再核对分组分平衡。",
    "risk": "回流在系统内只作内部物流，区分质量分数和摩尔分数。",
    "layout": "以流程边界为索引，单列积累量和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "流程边界来源记录",
      "公开流程案例物料衡算工作表",
      "积累量复核说明"
    ],
    "templateVariables": [
      "流程边界",
      "组分",
      "基准时段",
      "输入量",
      "输出量",
      "积累量"
    ],
    "scenarios": [
      {
        "topic": "整理公开流程案例物料衡算的证据",
        "procedure": "依据已有工艺资料画物流边界，先算总体再核对分组分平衡。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "回流在系统内只作内部物流，区分质量分数和摩尔分数。"
      }
    ],
    "checks": [
      "流程边界与组分能否定位到同一份原始材料？",
      "调整基准时段的口径后，积累量的解释是否仍然成立？"
    ],
    "example": "抽取一条流程边界记录，沿“流程边界 → 组分 → 基准时段 → 输入量 → 输出量 → 积累量”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "OpenFOAM 离散格式示例",
        "url": "https://doc.openfoam.com/2606/tools/processing/numerics/schemes/divergence/example",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 化学工程 · 公开流程案例物料衡算\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理公开流程案例物料衡算底稿\n\n依据已有工艺资料画物流边界，先算总体再核对分组分平衡。用[空白表格](assets/worksheet.csv)记录流程边界、组分、基准时段、输入量、输出量、积累量。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究公开流程案例物料衡算时，如何从流程边界追溯到积累量，哪些记录不能直接比较？ 抽取一条流程边界记录，沿“流程边界 → 组分 → 基准时段 → 输入量 → 输出量 → 积累量”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n回流在系统内只作内部物流，区分质量分数和摩尔分数。以流程边界为索引，单列积累量和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "地质工程": {
    "aliases": [
      "工程地质"
    ],
    "discipline": "地质工程",
    "skill": "paper-geotechnical",
    "focus": "勘察资料与地层对比",
    "fields": [
      "钻孔编号",
      "孔口标高",
      "岩性",
      "顶底深度",
      "剖面位置",
      "资料等级"
    ],
    "deliverable": "勘察资料与地层对比底稿",
    "question": "研究勘察资料与地层对比时，如何从钻孔编号追溯到资料等级，哪些记录不能直接比较？",
    "queries": [
      "地质工程 AND 勘察资料与地层对比",
      "勘察资料与地层对比 AND 资料等级"
    ],
    "method": "按统一高程基准整理既有柱状图，沿剖面对比层界。",
    "risk": "相邻孔层位差异大时保留未确定区段，不直接外推连续地层。",
    "layout": "以钻孔编号为索引，单列资料等级和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "钻孔编号来源记录",
      "勘察资料与地层对比工作表",
      "资料等级复核说明"
    ],
    "templateVariables": [
      "钻孔编号",
      "孔口标高",
      "岩性",
      "顶底深度",
      "剖面位置",
      "资料等级"
    ],
    "scenarios": [
      {
        "topic": "整理勘察资料与地层对比的证据",
        "procedure": "按统一高程基准整理既有柱状图，沿剖面对比层界。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "相邻孔层位差异大时保留未确定区段，不直接外推连续地层。"
      }
    ],
    "checks": [
      "钻孔编号与孔口标高能否定位到同一份原始材料？",
      "调整岩性的口径后，资料等级的解释是否仍然成立？"
    ],
    "example": "抽取一条钻孔编号记录，沿“钻孔编号 → 孔口标高 → 岩性 → 顶底深度 → 剖面位置 → 资料等级”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "USGS Landsat 比例因子",
        "url": "https://www.usgs.gov/faqs/how-do-i-use-a-scale-factor-landsat-level-2-science-products",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 地质工程 · 勘察资料与地层对比\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理勘察资料与地层对比底稿\n\n按统一高程基准整理既有柱状图，沿剖面对比层界。用[空白表格](assets/worksheet.csv)记录钻孔编号、孔口标高、岩性、顶底深度、剖面位置、资料等级。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究勘察资料与地层对比时，如何从钻孔编号追溯到资料等级，哪些记录不能直接比较？ 抽取一条钻孔编号记录，沿“钻孔编号 → 孔口标高 → 岩性 → 顶底深度 → 剖面位置 → 资料等级”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n相邻孔层位差异大时保留未确定区段，不直接外推连续地层。以钻孔编号为索引，单列资料等级和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "矿业工程": {
    "aliases": [
      "矿业"
    ],
    "discipline": "矿业工程",
    "skill": "paper-mining",
    "focus": "矿区景观恢复评价",
    "fields": [
      "矿区边界",
      "时期",
      "覆盖类型",
      "面积",
      "影像来源",
      "对照区"
    ],
    "deliverable": "矿区景观恢复评价底稿",
    "question": "研究矿区景观恢复评价时，如何从矿区边界追溯到对照区，哪些记录不能直接比较？",
    "queries": [
      "矿业工程 AND 矿区景观恢复评价",
      "矿区景观恢复评价 AND 对照区"
    ],
    "method": "按同季节影像比较扰动区和对照区的覆盖变化。",
    "risk": "核查边界版本与云掩膜，植被覆盖恢复不等于生态功能恢复。",
    "layout": "以矿区边界为索引，单列对照区和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "矿区边界来源记录",
      "矿区景观恢复评价工作表",
      "对照区复核说明"
    ],
    "templateVariables": [
      "矿区边界",
      "时期",
      "覆盖类型",
      "面积",
      "影像来源",
      "对照区"
    ],
    "scenarios": [
      {
        "topic": "整理矿区景观恢复评价的证据",
        "procedure": "按同季节影像比较扰动区和对照区的覆盖变化。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "核查边界版本与云掩膜，植被覆盖恢复不等于生态功能恢复。"
      }
    ],
    "checks": [
      "矿区边界与时期能否定位到同一份原始材料？",
      "调整覆盖类型的口径后，对照区的解释是否仍然成立？"
    ],
    "example": "抽取一条矿区边界记录，沿“矿区边界 → 时期 → 覆盖类型 → 面积 → 影像来源 → 对照区”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "USGS Landsat 比例因子",
        "url": "https://www.usgs.gov/faqs/how-do-i-use-a-scale-factor-landsat-level-2-science-products",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "GBIF 数据质量建议",
        "url": "https://techdocs.gbif.org/en/data-publishing/data-quality-recommendations",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 矿业工程 · 矿区景观恢复评价\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理矿区景观恢复评价底稿\n\n按同季节影像比较扰动区和对照区的覆盖变化。用[空白表格](assets/worksheet.csv)记录矿区边界、时期、覆盖类型、面积、影像来源、对照区。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究矿区景观恢复评价时，如何从矿区边界追溯到对照区，哪些记录不能直接比较？ 抽取一条矿区边界记录，沿“矿区边界 → 时期 → 覆盖类型 → 面积 → 影像来源 → 对照区”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n核查边界版本与云掩膜，植被覆盖恢复不等于生态功能恢复。以矿区边界为索引，单列对照区和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "纺织工程": {
    "aliases": [
      "纺织"
    ],
    "discipline": "纺织工程",
    "skill": "paper-textiles",
    "focus": "织物性能比较",
    "fields": [
      "样布编号",
      "经纬方向",
      "纤维成分",
      "条件",
      "重复数",
      "性能单位"
    ],
    "deliverable": "织物性能比较底稿",
    "question": "研究织物性能比较时，如何从样布编号追溯到性能单位，哪些记录不能直接比较？",
    "queries": [
      "纺织工程 AND 织物性能比较",
      "织物性能比较 AND 性能单位"
    ],
    "method": "按经纬向和批次拆分原始数据，比较组内离散与组间差异。",
    "risk": "混合不同方向或不同调湿条件会掩盖结构差异。",
    "layout": "以样布编号为索引，单列性能单位和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "样布编号来源记录",
      "织物性能比较工作表",
      "性能单位复核说明"
    ],
    "templateVariables": [
      "样布编号",
      "经纬方向",
      "纤维成分",
      "条件",
      "重复数",
      "性能单位"
    ],
    "scenarios": [
      {
        "topic": "整理织物性能比较的证据",
        "procedure": "按经纬向和批次拆分原始数据，比较组内离散与组间差异。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "混合不同方向或不同调湿条件会掩盖结构差异。"
      }
    ],
    "checks": [
      "样布编号与经纬方向能否定位到同一份原始材料？",
      "调整纤维成分的口径后，性能单位的解释是否仍然成立？"
    ],
    "example": "抽取一条样布编号记录，沿“样布编号 → 经纬方向 → 纤维成分 → 条件 → 重复数 → 性能单位”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "NIST 材料数据仓库",
        "url": "https://www.nist.gov/programs-projects/materials-data-repository",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 纺织工程 · 织物性能比较\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理织物性能比较底稿\n\n按经纬向和批次拆分原始数据，比较组内离散与组间差异。用[空白表格](assets/worksheet.csv)记录样布编号、经纬方向、纤维成分、条件、重复数、性能单位。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究织物性能比较时，如何从样布编号追溯到性能单位，哪些记录不能直接比较？ 抽取一条样布编号记录，沿“样布编号 → 经纬方向 → 纤维成分 → 条件 → 重复数 → 性能单位”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n混合不同方向或不同调湿条件会掩盖结构差异。以样布编号为索引，单列性能单位和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "轻工技术": {
    "aliases": [
      "轻工"
    ],
    "discipline": "轻工技术",
    "skill": "paper-light-industry",
    "focus": "包装材料性能与资源消耗",
    "fields": [
      "材料",
      "功能单位",
      "单位质量",
      "性能记录",
      "损耗",
      "回收边界"
    ],
    "deliverable": "包装材料性能与资源消耗底稿",
    "question": "研究包装材料性能与资源消耗时，如何从材料追溯到回收边界，哪些记录不能直接比较？",
    "queries": [
      "轻工技术 AND 包装材料性能与资源消耗",
      "包装材料性能与资源消耗 AND 回收边界"
    ],
    "method": "按同等包装功能统一用料，纳入破损和运输损失。",
    "risk": "只按单件重量排序会忽略保护性能与重复使用次数。",
    "layout": "以材料为索引，单列回收边界和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "材料来源记录",
      "包装材料性能与资源消耗工作表",
      "回收边界复核说明"
    ],
    "templateVariables": [
      "材料",
      "功能单位",
      "单位质量",
      "性能记录",
      "损耗",
      "回收边界"
    ],
    "scenarios": [
      {
        "topic": "整理包装材料性能与资源消耗的证据",
        "procedure": "按同等包装功能统一用料，纳入破损和运输损失。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "只按单件重量排序会忽略保护性能与重复使用次数。"
      }
    ],
    "checks": [
      "材料与功能单位能否定位到同一份原始材料？",
      "调整单位质量的口径后，回收边界的解释是否仍然成立？"
    ],
    "example": "抽取一条材料记录，沿“材料 → 功能单位 → 单位质量 → 性能记录 → 损耗 → 回收边界”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "NIST 材料数据仓库",
        "url": "https://www.nist.gov/programs-projects/materials-data-repository",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 轻工技术 · 包装材料性能与资源消耗\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理包装材料性能与资源消耗底稿\n\n按同等包装功能统一用料，纳入破损和运输损失。用[空白表格](assets/worksheet.csv)记录材料、功能单位、单位质量、性能记录、损耗、回收边界。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究包装材料性能与资源消耗时，如何从材料追溯到回收边界，哪些记录不能直接比较？ 抽取一条材料记录，沿“材料 → 功能单位 → 单位质量 → 性能记录 → 损耗 → 回收边界”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n只按单件重量排序会忽略保护性能与重复使用次数。以材料为索引，单列回收边界和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "交通运输": {
    "aliases": [
      "交通工程技术"
    ],
    "discipline": "交通运输",
    "skill": "paper-transport",
    "focus": "路网流量与延误",
    "fields": [
      "路段",
      "时间片",
      "车辆数",
      "区间速度",
      "排队时长",
      "仿真种子"
    ],
    "deliverable": "路网流量与延误底稿",
    "question": "研究路网流量与延误时，如何从路段追溯到仿真种子，哪些记录不能直接比较？",
    "queries": [
      "交通运输 AND 路网流量与延误",
      "路网流量与延误 AND 仿真种子"
    ],
    "method": "用观测流量标定基线，独立时段验证后比较方案。",
    "risk": "仿真结束时仍在途车辆要单列，避免遗漏拥堵样本。",
    "layout": "以路段为索引，单列仿真种子和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "路段来源记录",
      "路网流量与延误工作表",
      "仿真种子复核说明"
    ],
    "templateVariables": [
      "路段",
      "时间片",
      "车辆数",
      "区间速度",
      "排队时长",
      "仿真种子"
    ],
    "scenarios": [
      {
        "topic": "整理路网流量与延误的证据",
        "procedure": "用观测流量标定基线，独立时段验证后比较方案。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "仿真结束时仍在途车辆要单列，避免遗漏拥堵样本。"
      }
    ],
    "checks": [
      "路段与时间片能否定位到同一份原始材料？",
      "调整车辆数的口径后，仿真种子的解释是否仍然成立？"
    ],
    "example": "抽取一条路段记录，沿“路段 → 时间片 → 车辆数 → 区间速度 → 排队时长 → 仿真种子”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "交通运输部 2025年行业统计公报",
        "url": "https://xxgk.mot.gov.cn/2020/jigou/zhghs/202606/t20260618_4207752.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "SUMO 道路车辆排放统计",
        "url": "https://sumo.dlr.de/userdoc/Simulation/Output/Lane-_or_Edge-based_Emissions_Measures.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 交通运输 · 路网流量与延误\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理路网流量与延误底稿\n\n用观测流量标定基线，独立时段验证后比较方案。用[空白表格](assets/worksheet.csv)记录路段、时间片、车辆数、区间速度、排队时长、仿真种子。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究路网流量与延误时，如何从路段追溯到仿真种子，哪些记录不能直接比较？ 抽取一条路段记录，沿“路段 → 时间片 → 车辆数 → 区间速度 → 排队时长 → 仿真种子”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n仿真结束时仍在途车辆要单列，避免遗漏拥堵样本。以路段为索引，单列仿真种子和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "车辆工程": {
    "aliases": [
      "汽车工程"
    ],
    "discipline": "车辆工程",
    "skill": "paper-automotive",
    "focus": "车辆工况与能耗",
    "fields": [
      "车型",
      "工况编号",
      "行驶距离",
      "速度序列",
      "能耗",
      "环境条件"
    ],
    "deliverable": "车辆工况与能耗底稿",
    "question": "两条行驶记录的能耗能否直接比较？",
    "queries": [
      "车辆工程 AND 车辆工况与能耗",
      "vehicle drive cycle normalized energy consumption"
    ],
    "method": "对齐工况长度与采样周期，统一单位里程能耗。",
    "risk": "短程测试单列起步与怠速，仿真排放量不可直接当成实测值。",
    "layout": "以车型为索引，单列环境条件和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "车辆与工况说明",
      "逐时速度功率记录",
      "里程核对表"
    ],
    "templateVariables": [
      "车型",
      "工况编号",
      "行驶距离",
      "速度序列",
      "能耗",
      "环境条件"
    ],
    "scenarios": [
      {
        "topic": "整理车辆工况与能耗的证据",
        "procedure": "对齐工况长度与采样周期，统一单位里程能耗。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "短程测试单列起步与怠速，仿真排放量不可直接当成实测值。"
      },
      {
        "topic": "工况比较",
        "procedure": "按时间积分功率得到净能量，再除以行程并统一为每百公里。声明是否包含回收能量与辅助负载。"
      }
    ],
    "checks": [
      "是否计入怠速或等待？",
      "是否区分仿真与实测？"
    ],
    "example": "车辆原地等待仍消耗能量，零距离片段不能单独算每公里能耗。",
    "references": [
      {
        "name": "SUMO 道路车辆排放统计",
        "url": "https://sumo.dlr.de/userdoc/Simulation/Output/Lane-_or_Edge-based_Emissions_Measures.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 车辆工程 · 车辆工况与能耗\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理车辆工况与能耗底稿\n\n对齐工况长度与采样周期，统一单位里程能耗。用[空白表格](assets/worksheet.csv)记录车型、工况编号、行驶距离、速度序列、能耗、环境条件。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n两条行驶记录的能耗能否直接比较？ 车辆原地等待仍消耗能量，零距离片段不能单独算每公里能耗。\n\n## 复核\n\n短程测试单列起步与怠速，仿真排放量不可直接当成实测值。以车型为索引，单列环境条件和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "海洋工程": {
    "aliases": [
      "船舶工程"
    ],
    "discipline": "海洋工程",
    "skill": "paper-marine-engineering",
    "focus": "船舶运输与环境条件",
    "fields": [
      "航段",
      "航次",
      "船型",
      "货运量",
      "风浪时段",
      "能耗记录"
    ],
    "deliverable": "船舶运输与环境条件底稿",
    "question": "研究船舶运输与环境条件时，如何从航段追溯到能耗记录，哪些记录不能直接比较？",
    "queries": [
      "海洋工程 AND 船舶运输与环境条件",
      "船舶运输与环境条件 AND 能耗记录"
    ],
    "method": "以航次为单位对齐气象和运输记录，按船型与负载分层。",
    "risk": "逆向航段的海况不同，先核对航行时间和载重再比单位运输能耗。",
    "layout": "以航段为索引，单列能耗记录和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "航段来源记录",
      "船舶运输与环境条件工作表",
      "能耗记录复核说明"
    ],
    "templateVariables": [
      "航段",
      "航次",
      "船型",
      "货运量",
      "风浪时段",
      "能耗记录"
    ],
    "scenarios": [
      {
        "topic": "整理船舶运输与环境条件的证据",
        "procedure": "以航次为单位对齐气象和运输记录，按船型与负载分层。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "逆向航段的海况不同，先核对航行时间和载重再比单位运输能耗。"
      }
    ],
    "checks": [
      "航段与航次能否定位到同一份原始材料？",
      "调整船型的口径后，能耗记录的解释是否仍然成立？"
    ],
    "example": "抽取一条航段记录，沿“航段 → 航次 → 船型 → 货运量 → 风浪时段 → 能耗记录”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "Copernicus ERA5 逐时再分析",
        "url": "https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-timeseries",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "交通运输部 2025年行业统计公报",
        "url": "https://xxgk.mot.gov.cn/2020/jigou/zhghs/202606/t20260618_4207752.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 海洋工程 · 船舶运输与环境条件\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理船舶运输与环境条件底稿\n\n以航次为单位对齐气象和运输记录，按船型与负载分层。用[空白表格](assets/worksheet.csv)记录航段、航次、船型、货运量、风浪时段、能耗记录。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究船舶运输与环境条件时，如何从航段追溯到能耗记录，哪些记录不能直接比较？ 抽取一条航段记录，沿“航段 → 航次 → 船型 → 货运量 → 风浪时段 → 能耗记录”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n逆向航段的海况不同，先核对航行时间和载重再比单位运输能耗。以航段为索引，单列能耗记录和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "航空航天": {
    "aliases": [
      "航空工程"
    ],
    "discipline": "航空航天",
    "skill": "paper-aerospace",
    "focus": "民航运营与气象延误",
    "fields": [
      "航班匿名号",
      "计划时刻",
      "实际时刻",
      "机场",
      "天气",
      "取消标志"
    ],
    "deliverable": "民航运营与气象延误底稿",
    "question": "研究民航运营与气象延误时，如何从航班匿名号追溯到取消标志，哪些记录不能直接比较？",
    "queries": [
      "航空航天 AND 民航运营与气象延误",
      "民航运营与气象延误 AND 取消标志"
    ],
    "method": "统一机场本地时区与跨日规则，分开计算取消率和已飞航班延误。",
    "risk": "遗漏取消班次会低估异常天气影响，另报航线与季节构成。",
    "layout": "以航班匿名号为索引，单列取消标志和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "航班匿名号来源记录",
      "民航运营与气象延误工作表",
      "取消标志复核说明"
    ],
    "templateVariables": [
      "航班匿名号",
      "计划时刻",
      "实际时刻",
      "机场",
      "天气",
      "取消标志"
    ],
    "scenarios": [
      {
        "topic": "整理民航运营与气象延误的证据",
        "procedure": "统一机场本地时区与跨日规则，分开计算取消率和已飞航班延误。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "遗漏取消班次会低估异常天气影响，另报航线与季节构成。"
      }
    ],
    "checks": [
      "航班匿名号与计划时刻能否定位到同一份原始材料？",
      "调整实际时刻的口径后，取消标志的解释是否仍然成立？"
    ],
    "example": "抽取一条航班匿名号记录，沿“航班匿名号 → 计划时刻 → 实际时刻 → 机场 → 天气 → 取消标志”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "交通运输部 2025年行业统计公报",
        "url": "https://xxgk.mot.gov.cn/2020/jigou/zhghs/202606/t20260618_4207752.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "Copernicus ERA5 逐时再分析",
        "url": "https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-timeseries",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 航空航天 · 民航运营与气象延误\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理民航运营与气象延误底稿\n\n统一机场本地时区与跨日规则，分开计算取消率和已飞航班延误。用[空白表格](assets/worksheet.csv)记录航班匿名号、计划时刻、实际时刻、机场、天气、取消标志。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究民航运营与气象延误时，如何从航班匿名号追溯到取消标志，哪些记录不能直接比较？ 抽取一条航班匿名号记录，沿“航班匿名号 → 计划时刻 → 实际时刻 → 机场 → 天气 → 取消标志”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n遗漏取消班次会低估异常天气影响，另报航线与季节构成。以航班匿名号为索引，单列取消标志和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "工程伦理与科技史": {
    "aliases": [
      "工程技术史"
    ],
    "discipline": "工程伦理与科技史",
    "skill": "paper-engineering-history",
    "focus": "科技史与行业伦理文献",
    "fields": [
      "档案号",
      "成文日期",
      "机构",
      "公开版本",
      "制度背景",
      "证据等级"
    ],
    "deliverable": "科技史与行业伦理文献底稿",
    "question": "研究科技史与行业伦理文献时，如何从档案号追溯到证据等级，哪些记录不能直接比较？",
    "queries": [
      "工程伦理与科技史 AND 科技史与行业伦理文献",
      "科技史与行业伦理文献 AND 证据等级"
    ],
    "method": "仅从公开历史和法规材料梳理机构变迁、人员责任与伦理争议。",
    "risk": "区分当时文件与后来的回忆，限定在历史和治理研究范围。",
    "layout": "以档案号为索引，单列证据等级和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "档案号来源记录",
      "科技史与行业伦理文献工作表",
      "证据等级复核说明"
    ],
    "templateVariables": [
      "档案号",
      "成文日期",
      "机构",
      "公开版本",
      "制度背景",
      "证据等级"
    ],
    "scenarios": [
      {
        "topic": "整理科技史与行业伦理文献的证据",
        "procedure": "仅从公开历史和法规材料梳理机构变迁、人员责任与伦理争议。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "区分当时文件与后来的回忆，限定在历史和治理研究范围。"
      }
    ],
    "checks": [
      "档案号与成文日期能否定位到同一份原始材料？",
      "调整机构的口径后，证据等级的解释是否仍然成立？"
    ],
    "example": "抽取一条档案号记录，沿“档案号 → 成文日期 → 机构 → 公开版本 → 制度背景 → 证据等级”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "联合国条约集",
        "url": "https://treaties.un.org/pages/Overview.aspx?path=overview%2Foverview%2Fpage1_fr.xml",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "美国国会图书馆 历史照片解读",
        "url": "https://blogs.loc.gov/teachers/2026/08/exploring-korean-folk-traditions-through-a-hundred-year-old-photograph/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 工程伦理与科技史 · 科技史与行业伦理文献\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理科技史与行业伦理文献底稿\n\n仅从公开历史和法规材料梳理机构变迁、人员责任与伦理争议。用[空白表格](assets/worksheet.csv)记录档案号、成文日期、机构、公开版本、制度背景、证据等级。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究科技史与行业伦理文献时，如何从档案号追溯到证据等级，哪些记录不能直接比较？ 抽取一条档案号记录，沿“档案号 → 成文日期 → 机构 → 公开版本 → 制度背景 → 证据等级”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n区分当时文件与后来的回忆，限定在历史和治理研究范围。以档案号为索引，单列证据等级和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "核工程公共政策": {
    "aliases": [
      "核能政策"
    ],
    "discipline": "核工程公共政策",
    "skill": "paper-nuclear-policy",
    "focus": "能源治理与公众沟通",
    "fields": [
      "政策版本",
      "发布机构",
      "地区",
      "实施日期",
      "公开意见",
      "回应类别"
    ],
    "deliverable": "能源治理与公众沟通底稿",
    "question": "研究能源治理与公众沟通时，如何从政策版本追溯到回应类别，哪些记录不能直接比较？",
    "queries": [
      "核工程公共政策 AND 能源治理与公众沟通",
      "能源治理与公众沟通 AND 回应类别"
    ],
    "method": "依据公开政策与咨询记录比较信息公开范围和公众参与机制。",
    "risk": "区分发布意见、正式采纳和实施结果，政策文本不能证明实际效果。",
    "layout": "以政策版本为索引，单列回应类别和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "政策版本来源记录",
      "能源治理与公众沟通工作表",
      "回应类别复核说明"
    ],
    "templateVariables": [
      "政策版本",
      "发布机构",
      "地区",
      "实施日期",
      "公开意见",
      "回应类别"
    ],
    "scenarios": [
      {
        "topic": "整理能源治理与公众沟通的证据",
        "procedure": "依据公开政策与咨询记录比较信息公开范围和公众参与机制。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "区分发布意见、正式采纳和实施结果，政策文本不能证明实际效果。"
      }
    ],
    "checks": [
      "政策版本与发布机构能否定位到同一份原始材料？",
      "调整地区的口径后，回应类别的解释是否仍然成立？"
    ],
    "example": "抽取一条政策版本记录，沿“政策版本 → 发布机构 → 地区 → 实施日期 → 公开意见 → 回应类别”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "徐汇区重大行政决策公开专栏",
        "url": "https://www.xuhui.gov.cn/xxgk/portal/zdxzjc/titleList?menuCode=zdxzjcml2025&subject=5&year=2025",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "世界银行 成果衡量与影响评估",
        "url": "https://blogs.worldbank.org/zh/opendata/finding-the-signal-in-the-score--how-the-world-bank-group-is-ali",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 核工程公共政策 · 能源治理与公众沟通\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理能源治理与公众沟通底稿\n\n依据公开政策与咨询记录比较信息公开范围和公众参与机制。用[空白表格](assets/worksheet.csv)记录政策版本、发布机构、地区、实施日期、公开意见、回应类别。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究能源治理与公众沟通时，如何从政策版本追溯到回应类别，哪些记录不能直接比较？ 抽取一条政策版本记录，沿“政策版本 → 发布机构 → 地区 → 实施日期 → 公开意见 → 回应类别”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n区分发布意见、正式采纳和实施结果，政策文本不能证明实际效果。以政策版本为索引，单列回应类别和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "农业工程": {
    "aliases": [
      "农业机械化"
    ],
    "discipline": "农业工程",
    "skill": "paper-agricultural-engineering",
    "focus": "农机作业效率",
    "fields": [
      "作业区",
      "面积",
      "工时",
      "停机时间",
      "油耗",
      "作物类型"
    ],
    "deliverable": "农机作业效率底稿",
    "question": "研究农机作业效率时，如何从作业区追溯到作物类型，哪些记录不能直接比较？",
    "queries": [
      "农业工程 AND 农机作业效率",
      "农机作业效率 AND 作物类型"
    ],
    "method": "把有效工时与总工时分开，按作物和地块条件比较单位面积投入。",
    "risk": "未计入转场和等待会夸大效率，核对面积单位。",
    "layout": "以作业区为索引，单列作物类型和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "作业区来源记录",
      "农机作业效率工作表",
      "作物类型复核说明"
    ],
    "templateVariables": [
      "作业区",
      "面积",
      "工时",
      "停机时间",
      "油耗",
      "作物类型"
    ],
    "scenarios": [
      {
        "topic": "整理农机作业效率的证据",
        "procedure": "把有效工时与总工时分开，按作物和地块条件比较单位面积投入。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "未计入转场和等待会夸大效率，核对面积单位。"
      }
    ],
    "checks": [
      "作业区与面积能否定位到同一份原始材料？",
      "调整工时的口径后，作物类型的解释是否仍然成立？"
    ],
    "example": "抽取一条作业区记录，沿“作业区 → 面积 → 工时 → 停机时间 → 油耗 → 作物类型”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "FAO 作物产量与面积",
        "url": "https://data.fao.org/catalog/dataset/d24a448b-3b62-4c09-8c1d-4a39bb599876",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 农业工程 · 农机作业效率\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理农机作业效率底稿\n\n把有效工时与总工时分开，按作物和地块条件比较单位面积投入。用[空白表格](assets/worksheet.csv)记录作业区、面积、工时、停机时间、油耗、作物类型。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究农机作业效率时，如何从作业区追溯到作物类型，哪些记录不能直接比较？ 抽取一条作业区记录，沿“作业区 → 面积 → 工时 → 停机时间 → 油耗 → 作物类型”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n未计入转场和等待会夸大效率，核对面积单位。以作业区为索引，单列作物类型和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "林业工程": {
    "aliases": [
      "木材工程"
    ],
    "discipline": "林业工程",
    "skill": "paper-forest-engineering",
    "focus": "木材利用率与加工损耗",
    "fields": [
      "原料批次",
      "含水率",
      "投入体积",
      "合格产出",
      "副产品",
      "损耗"
    ],
    "deliverable": "木材利用率与加工损耗底稿",
    "question": "研究木材利用率与加工损耗时，如何从原料批次追溯到损耗，哪些记录不能直接比较？",
    "queries": [
      "林业工程 AND 木材利用率与加工损耗",
      "木材利用率与加工损耗 AND 损耗"
    ],
    "method": "按相同含水率和材积基准比较投入与产出。",
    "risk": "区分副产品利用与损耗，避免将湿重差解释为材料损失。",
    "layout": "以原料批次为索引，单列损耗和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "原料批次来源记录",
      "木材利用率与加工损耗工作表",
      "损耗复核说明"
    ],
    "templateVariables": [
      "原料批次",
      "含水率",
      "投入体积",
      "合格产出",
      "副产品",
      "损耗"
    ],
    "scenarios": [
      {
        "topic": "整理木材利用率与加工损耗的证据",
        "procedure": "按相同含水率和材积基准比较投入与产出。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "区分副产品利用与损耗，避免将湿重差解释为材料损失。"
      }
    ],
    "checks": [
      "原料批次与含水率能否定位到同一份原始材料？",
      "调整投入体积的口径后，损耗的解释是否仍然成立？"
    ],
    "example": "抽取一条原料批次记录，沿“原料批次 → 含水率 → 投入体积 → 合格产出 → 副产品 → 损耗”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "NIST 材料数据仓库",
        "url": "https://www.nist.gov/programs-projects/materials-data-repository",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 林业工程 · 木材利用率与加工损耗\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理木材利用率与加工损耗底稿\n\n按相同含水率和材积基准比较投入与产出。用[空白表格](assets/worksheet.csv)记录原料批次、含水率、投入体积、合格产出、副产品、损耗。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究木材利用率与加工损耗时，如何从原料批次追溯到损耗，哪些记录不能直接比较？ 抽取一条原料批次记录，沿“原料批次 → 含水率 → 投入体积 → 合格产出 → 副产品 → 损耗”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n区分副产品利用与损耗，避免将湿重差解释为材料损失。以原料批次为索引，单列损耗和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "环境工程": {
    "aliases": [
      "环境科学"
    ],
    "discipline": "环境工程",
    "skill": "paper-environmental",
    "focus": "水质时序与监测质控",
    "fields": [
      "站点",
      "采样日期",
      "水质指标",
      "单位",
      "检出限",
      "质量标记"
    ],
    "deliverable": "水质时序与监测质控底稿",
    "question": "不同月份的污染物浓度变化能否解释为治理效果？",
    "queries": [
      "环境工程 AND 水质时序与监测质控",
      "water quality monitoring detection limits"
    ],
    "method": "对齐站点和季节，分别统计缺测、未检出与有效记录。",
    "risk": "比较异常峰值前核对质控标记与监测频率变化。",
    "layout": "以站点为索引，单列质量标记和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "站点与采样说明",
      "监测原始表",
      "质控与缺测日志"
    ],
    "templateVariables": [
      "站点",
      "采样日期",
      "水质指标",
      "单位",
      "检出限",
      "质量标记"
    ],
    "scenarios": [
      {
        "topic": "整理水质时序与监测质控的证据",
        "procedure": "对齐站点和季节，分别统计缺测、未检出与有效记录。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "比较异常峰值前核对质控标记与监测频率变化。"
      },
      {
        "topic": "监测数据",
        "procedure": "对照上下游或背景站同月记录，另列流量、检出限和有效观测天数。"
      }
    ],
    "checks": [
      "是否把未检出填成零？",
      "是否区分浓度与负荷？"
    ],
    "example": "监测站迁移和检测限调整可能带来断点，应分阶段报告。",
    "references": [
      {
        "name": "美国 EPA 水质数据考量",
        "url": "https://www.epa.gov/n-steps-online/data-considerations",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "美国 EPA 连续监测数据质控",
        "url": "https://assessments.epa.gov/risk/document/%26deid%3d365551",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 环境工程 · 水质时序与监测质控\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理水质时序与监测质控底稿\n\n对齐站点和季节，分别统计缺测、未检出与有效记录。用[空白表格](assets/worksheet.csv)记录站点、采样日期、水质指标、单位、检出限、质量标记。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n不同月份的污染物浓度变化能否解释为治理效果？ 监测站迁移和检测限调整可能带来断点，应分阶段报告。\n\n## 复核\n\n比较异常峰值前核对质控标记与监测频率变化。以站点为索引，单列质量标记和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "生物医学工程": {
    "aliases": [
      "医学工程"
    ],
    "discipline": "生物医学工程",
    "skill": "paper-biomedical",
    "focus": "公开脱敏医疗测量数据评价",
    "fields": [
      "匿名主体",
      "设备版本",
      "参考测量",
      "时间点",
      "偏差",
      "验证集"
    ],
    "deliverable": "公开脱敏医疗测量数据评价底稿",
    "question": "研究公开脱敏医疗测量数据评价时，如何从匿名主体追溯到验证集，哪些记录不能直接比较？",
    "queries": [
      "生物医学工程 AND 公开脱敏医疗测量数据评价",
      "公开脱敏医疗测量数据评价 AND 验证集"
    ],
    "method": "按受试者划分独立验证集，对照参考测量报告误差分布。",
    "risk": "同一人多时点记录不能跨训练与验证组，区分研究误差与临床结论。",
    "layout": "以匿名主体为索引，单列验证集和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "匿名主体来源记录",
      "公开脱敏医疗测量数据评价工作表",
      "验证集复核说明"
    ],
    "templateVariables": [
      "匿名主体",
      "设备版本",
      "参考测量",
      "时间点",
      "偏差",
      "验证集"
    ],
    "scenarios": [
      {
        "topic": "整理公开脱敏医疗测量数据评价的证据",
        "procedure": "按受试者划分独立验证集，对照参考测量报告误差分布。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "同一人多时点记录不能跨训练与验证组，区分研究误差与临床结论。"
      }
    ],
    "checks": [
      "匿名主体与设备版本能否定位到同一份原始材料？",
      "调整参考测量的口径后，验证集的解释是否仍然成立？"
    ],
    "example": "抽取一条匿名主体记录，沿“匿名主体 → 设备版本 → 参考测量 → 时间点 → 偏差 → 验证集”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "scikit-learn 数据泄漏与常见误区",
        "url": "https://scikit-learn.org/dev/_sources/common_pitfalls.rst.txt",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "COSMIN · 结局测量工具的选择",
        "url": "https://www.cosmin.nl/finding-right-tool/select-best-measurement-instrument/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 生物医学工程 · 公开脱敏医疗测量数据评价\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理公开脱敏医疗测量数据评价底稿\n\n按受试者划分独立验证集，对照参考测量报告误差分布。用[空白表格](assets/worksheet.csv)记录匿名主体、设备版本、参考测量、时间点、偏差、验证集。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究公开脱敏医疗测量数据评价时，如何从匿名主体追溯到验证集，哪些记录不能直接比较？ 抽取一条匿名主体记录，沿“匿名主体 → 设备版本 → 参考测量 → 时间点 → 偏差 → 验证集”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n同一人多时点记录不能跨训练与验证组，区分研究误差与临床结论。以匿名主体为索引，单列验证集和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "食品工程": {
    "aliases": [
      "食品科学"
    ],
    "discipline": "食品工程",
    "skill": "paper-food-engineering",
    "focus": "食品标签与营养数据核对",
    "fields": [
      "产品组",
      "规格",
      "每份质量",
      "营养标示",
      "单位",
      "标准版本"
    ],
    "deliverable": "食品标签与营养数据核对底稿",
    "question": "研究食品标签与营养数据核对时，如何从产品组追溯到标准版本，哪些记录不能直接比较？",
    "queries": [
      "食品工程 AND 食品标签与营养数据核对",
      "食品标签与营养数据核对 AND 标准版本"
    ],
    "method": "根据公开标签统一到每百克，保留每份摄入量和换算过程。",
    "risk": "液体体积与固体质量不可直接比较，核实适用标准与标示舍入。",
    "layout": "以产品组为索引，单列标准版本和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "产品组来源记录",
      "食品标签与营养数据核对工作表",
      "标准版本复核说明"
    ],
    "templateVariables": [
      "产品组",
      "规格",
      "每份质量",
      "营养标示",
      "单位",
      "标准版本"
    ],
    "scenarios": [
      {
        "topic": "整理食品标签与营养数据核对的证据",
        "procedure": "根据公开标签统一到每百克，保留每份摄入量和换算过程。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "液体体积与固体质量不可直接比较，核实适用标准与标示舍入。"
      }
    ],
    "checks": [
      "产品组与规格能否定位到同一份原始材料？",
      "调整每份质量的口径后，标准版本的解释是否仍然成立？"
    ],
    "example": "抽取一条产品组记录，沿“产品组 → 规格 → 每份质量 → 营养标示 → 单位 → 标准版本”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "国家标准全文公开系统 公告示例",
        "url": "https://openstd.samr.gov.cn/bzgk/std/nd?no=2801",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 食品工程 · 食品标签与营养数据核对\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理食品标签与营养数据核对底稿\n\n根据公开标签统一到每百克，保留每份摄入量和换算过程。用[空白表格](assets/worksheet.csv)记录产品组、规格、每份质量、营养标示、单位、标准版本。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究食品标签与营养数据核对时，如何从产品组追溯到标准版本，哪些记录不能直接比较？ 抽取一条产品组记录，沿“产品组 → 规格 → 每份质量 → 营养标示 → 单位 → 标准版本”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n液体体积与固体质量不可直接比较，核实适用标准与标示舍入。以产品组为索引，单列标准版本和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "建筑学": {
    "aliases": [
      "建筑设计"
    ],
    "discipline": "建筑学",
    "skill": "paper-architecture",
    "focus": "建筑空间与使用评价",
    "fields": [
      "房间编号",
      "使用类型",
      "净面积",
      "图纸版次",
      "观察时段",
      "使用人数"
    ],
    "deliverable": "建筑空间与使用评价底稿",
    "question": "相同面积的房间为何在高峰时段表现不同？",
    "queries": [
      "建筑学 AND 建筑空间与使用评价",
      "post occupancy evaluation space utilization"
    ],
    "method": "按图纸和空间编号核对面积口径，再将实地观察与设计用途对照。",
    "risk": "净使用面积与建筑面积不能混作分母，单个时段不能代表全天。",
    "layout": "以房间编号为索引，单列使用人数和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "平面图",
      "面积计算表",
      "匿名分时观察表"
    ],
    "templateVariables": [
      "房间编号",
      "使用类型",
      "净面积",
      "图纸版次",
      "观察时段",
      "使用人数"
    ],
    "scenarios": [
      {
        "topic": "整理建筑空间与使用评价的证据",
        "procedure": "按图纸和空间编号核对面积口径，再将实地观察与设计用途对照。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "净使用面积与建筑面积不能混作分母，单个时段不能代表全天。"
      },
      {
        "topic": "空间使用",
        "procedure": "统一可用面积定义，以时间片统计占用人数和观察时长，分开报告平均占用与峰值。"
      }
    ],
    "checks": [
      "图纸是否有比例尺和指北针？",
      "样本是否覆盖不同使用时段？"
    ],
    "example": "走廊被计入一间教室面积时，先恢复原分区再比较使用密度。",
    "references": [
      {
        "name": "buildingSMART IFC 数据管理指南",
        "url": "https://comms.buildingsmart.org/hubfs/BxLT%20IFC%20Guideline%20FM.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "联合国 城乡发展指标元数据",
        "url": "https://unstats.un.org/sdgs/metadata/files/Metadata-11-0a-01.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 建筑学 · 建筑空间与使用评价\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理建筑空间与使用评价底稿\n\n按图纸和空间编号核对面积口径，再将实地观察与设计用途对照。用[空白表格](assets/worksheet.csv)记录房间编号、使用类型、净面积、图纸版次、观察时段、使用人数。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n相同面积的房间为何在高峰时段表现不同？ 走廊被计入一间教室面积时，先恢复原分区再比较使用密度。\n\n## 复核\n\n净使用面积与建筑面积不能混作分母，单个时段不能代表全天。以房间编号为索引，单列使用人数和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "安全工程": {
    "aliases": [
      "安全科学"
    ],
    "discipline": "安全工程",
    "skill": "paper-safety",
    "focus": "职业健康与事件统计",
    "fields": [
      "部门匿名号",
      "期间",
      "暴露工时",
      "事件类别",
      "报告来源",
      "漏报提示"
    ],
    "deliverable": "职业健康与事件统计底稿",
    "question": "研究职业健康与事件统计时，如何从部门匿名号追溯到漏报提示，哪些记录不能直接比较？",
    "queries": [
      "安全工程 AND 职业健康与事件统计",
      "职业健康与事件统计 AND 漏报提示"
    ],
    "method": "统一事件分级规则，按相同工时基数比较部门与年度记录。",
    "risk": "报告制度变化可能造成记录数上升，不能直接推断实际风险变化。",
    "layout": "以部门匿名号为索引，单列漏报提示和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "部门匿名号来源记录",
      "职业健康与事件统计工作表",
      "漏报提示复核说明"
    ],
    "templateVariables": [
      "部门匿名号",
      "期间",
      "暴露工时",
      "事件类别",
      "报告来源",
      "漏报提示"
    ],
    "scenarios": [
      {
        "topic": "整理职业健康与事件统计的证据",
        "procedure": "统一事件分级规则，按相同工时基数比较部门与年度记录。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "报告制度变化可能造成记录数上升，不能直接推断实际风险变化。"
      }
    ],
    "checks": [
      "部门匿名号与期间能否定位到同一份原始材料？",
      "调整暴露工时的口径后，漏报提示的解释是否仍然成立？"
    ],
    "example": "抽取一条部门匿名号记录，沿“部门匿名号 → 期间 → 暴露工时 → 事件类别 → 报告来源 → 漏报提示”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "WHO 世界卫生统计",
        "url": "https://www.who.int/data/gho/data/themes/topics/topic-details/GHO/world-health-statistics",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "世界银行 成果衡量与影响评估",
        "url": "https://blogs.worldbank.org/zh/opendata/finding-the-signal-in-the-score--how-the-world-bank-group-is-ali",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 安全工程 · 职业健康与事件统计\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理职业健康与事件统计底稿\n\n统一事件分级规则，按相同工时基数比较部门与年度记录。用[空白表格](assets/worksheet.csv)记录部门匿名号、期间、暴露工时、事件类别、报告来源、漏报提示。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究职业健康与事件统计时，如何从部门匿名号追溯到漏报提示，哪些记录不能直接比较？ 抽取一条部门匿名号记录，沿“部门匿名号 → 期间 → 暴露工时 → 事件类别 → 报告来源 → 漏报提示”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n报告制度变化可能造成记录数上升，不能直接推断实际风险变化。以部门匿名号为索引，单列漏报提示和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "生物工程文献评价": {
    "aliases": [
      "生物工程综述"
    ],
    "discipline": "生物工程文献评价",
    "skill": "paper-bioengineering-review",
    "focus": "公开工程文献证据评价",
    "fields": [
      "数据库",
      "检索式",
      "报告编号",
      "研究类别",
      "披露范围",
      "排除原因"
    ],
    "deliverable": "公开工程文献证据评价底稿",
    "question": "研究公开工程文献证据评价时，如何从数据库追溯到排除原因，哪些记录不能直接比较？",
    "queries": [
      "生物工程文献评价 AND 公开工程文献证据评价",
      "公开工程文献证据评价 AND 排除原因"
    ],
    "method": "围绕公开成果的证据质量与行业应用边界整理检索流程和研究类型。",
    "risk": "同一研究的会议摘要与期刊论文合并计数，只评估公开报告质量。",
    "layout": "以数据库为索引，单列排除原因和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "数据库来源记录",
      "公开工程文献证据评价工作表",
      "排除原因复核说明"
    ],
    "templateVariables": [
      "数据库",
      "检索式",
      "报告编号",
      "研究类别",
      "披露范围",
      "排除原因"
    ],
    "scenarios": [
      {
        "topic": "整理公开工程文献证据评价的证据",
        "procedure": "围绕公开成果的证据质量与行业应用边界整理检索流程和研究类型。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "同一研究的会议摘要与期刊论文合并计数，只评估公开报告质量。"
      }
    ],
    "checks": [
      "数据库与检索式能否定位到同一份原始材料？",
      "调整报告编号的口径后，排除原因的解释是否仍然成立？"
    ],
    "example": "抽取一条数据库记录，沿“数据库 → 检索式 → 报告编号 → 研究类别 → 披露范围 → 排除原因”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "PRISMA 2020 · 文献筛选流程图",
        "url": "https://www.prisma-statement.org/prisma-2020-flow-diagram",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "ACM · Artifact Review and Badging",
        "url": "https://www.acm.org/publications/policies/artifact-review-and-badging-current",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 生物工程文献评价 · 公开工程文献证据评价\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理公开工程文献证据评价底稿\n\n围绕公开成果的证据质量与行业应用边界整理检索流程和研究类型。用[空白表格](assets/worksheet.csv)记录数据库、检索式、报告编号、研究类别、披露范围、排除原因。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究公开工程文献证据评价时，如何从数据库追溯到排除原因，哪些记录不能直接比较？ 抽取一条数据库记录，沿“数据库 → 检索式 → 报告编号 → 研究类别 → 披露范围 → 排除原因”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n同一研究的会议摘要与期刊论文合并计数，只评估公开报告质量。以数据库为索引，单列排除原因和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "公共安全治理": {
    "aliases": [
      "公共安全研究"
    ],
    "discipline": "公共安全治理",
    "skill": "paper-public-safety",
    "focus": "公共服务统计与数据伦理",
    "fields": [
      "公开年报",
      "服务地区",
      "统计单位",
      "年度",
      "人口基数",
      "口径变化"
    ],
    "deliverable": "公共服务统计与数据伦理底稿",
    "question": "研究公共服务统计与数据伦理时，如何从公开年报追溯到口径变化，哪些记录不能直接比较？",
    "queries": [
      "公共安全治理 AND 公共服务统计与数据伦理",
      "公共服务统计与数据伦理 AND 口径变化"
    ],
    "method": "用公开汇总资料比较公共服务资源和覆盖差异，移除个人标识。",
    "risk": "行政区划变更后先建立可比区域，不从汇总表推断个体行为。",
    "layout": "以公开年报为索引，单列口径变化和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "公开年报来源记录",
      "公共服务统计与数据伦理工作表",
      "口径变化复核说明"
    ],
    "templateVariables": [
      "公开年报",
      "服务地区",
      "统计单位",
      "年度",
      "人口基数",
      "口径变化"
    ],
    "scenarios": [
      {
        "topic": "整理公共服务统计与数据伦理的证据",
        "procedure": "用公开汇总资料比较公共服务资源和覆盖差异，移除个人标识。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "行政区划变更后先建立可比区域，不从汇总表推断个体行为。"
      }
    ],
    "checks": [
      "公开年报与服务地区能否定位到同一份原始材料？",
      "调整统计单位的口径后，口径变化的解释是否仍然成立？"
    ],
    "example": "抽取一条公开年报记录，沿“公开年报 → 服务地区 → 统计单位 → 年度 → 人口基数 → 口径变化”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "国家统计局 第七次人口普查公报",
        "url": "https://www.stats.gov.cn/xxgk/sjfb/zxfb2020/202105/t20210511_1817197.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "联合国毒品和犯罪问题办公室 · ICCS 2015",
        "url": "https://www.unodc.org/documents/data-and-analysis/statistics/crime/ICCS/ICCS_2015_web.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 公共安全治理 · 公共服务统计与数据伦理\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理公共服务统计与数据伦理底稿\n\n用公开汇总资料比较公共服务资源和覆盖差异，移除个人标识。用[空白表格](assets/worksheet.csv)记录公开年报、服务地区、统计单位、年度、人口基数、口径变化。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究公共服务统计与数据伦理时，如何从公开年报追溯到口径变化，哪些记录不能直接比较？ 抽取一条公开年报记录，沿“公开年报 → 服务地区 → 统计单位 → 年度 → 人口基数 → 口径变化”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n行政区划变更后先建立可比区域，不从汇总表推断个体行为。以公开年报为索引，单列口径变化和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "工程造价": {
    "aliases": [
      "造价工程"
    ],
    "discipline": "工程造价",
    "skill": "paper-construction-cost",
    "focus": "工程量与计价核对",
    "fields": [
      "清单编码",
      "项目特征",
      "图号",
      "计算式",
      "计量单位",
      "综合单价"
    ],
    "deliverable": "工程量与计价核对底稿",
    "question": "两份清单总价差来自工程量还是综合单价？",
    "queries": [
      "工程造价 AND 工程量与计价核对",
      "bill of quantities quantity price decomposition"
    ],
    "method": "按招标文件与适用版本核对项目特征，逐项追溯图纸尺寸和扣减项。",
    "risk": "清单规则与定额口径不一致时分别列示，核对地区价期及含税条件。",
    "layout": "以清单编码为索引，单列综合单价和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "招标与计价依据",
      "工程量计算书",
      "地区价期与单价表"
    ],
    "templateVariables": [
      "清单编码",
      "项目特征",
      "图号",
      "计算式",
      "计量单位",
      "综合单价"
    ],
    "scenarios": [
      {
        "topic": "整理工程量与计价核对的证据",
        "procedure": "按招标文件与适用版本核对项目特征，逐项追溯图纸尺寸和扣减项。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "清单规则与定额口径不一致时分别列示，核对地区价期及含税条件。"
      },
      {
        "topic": "工程量复核",
        "procedure": "对齐项目特征与单位后，按旧单价乘数量差和新数量乘单价差拆分分项价差，汇总回查。"
      }
    ],
    "checks": [
      "是否按合同确定标准版本？",
      "税费是否重复计取？"
    ],
    "example": "同编码材料等级不同时先分项，不能直接归入价格变化。",
    "references": [
      {
        "name": "住建部 工程量清单计价标准公告",
        "url": "https://www.mohurd.gov.cn/gongkai/zc/wjk/art/2024/art_6186304e164c4c4982904f8734983235.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "buildingSMART IFC 数据管理指南",
        "url": "https://comms.buildingsmart.org/hubfs/BxLT%20IFC%20Guideline%20FM.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 工程造价 · 工程量与计价核对\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理工程量与计价核对底稿\n\n按招标文件与适用版本核对项目特征，逐项追溯图纸尺寸和扣减项。用[空白表格](assets/worksheet.csv)记录清单编码、项目特征、图号、计算式、计量单位、综合单价。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n两份清单总价差来自工程量还是综合单价？ 同编码材料等级不同时先分项，不能直接归入价格变化。\n\n## 复核\n\n清单规则与定额口径不一致时分别列示，核对地区价期及含税条件。以清单编码为索引，单列综合单价和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "物流工程": {
    "aliases": [
      "物流管理"
    ],
    "discipline": "物流工程",
    "skill": "paper-logistics",
    "focus": "库存控制与配送成本",
    "fields": [
      "货品编码",
      "期间需求",
      "补货提前期",
      "缺货量",
      "库存费用",
      "服务水平"
    ],
    "deliverable": "库存控制与配送成本底稿",
    "question": "相同服务目标下哪种补货方案占用资金更少？",
    "queries": [
      "物流工程 AND 库存控制与配送成本",
      "reorder point censored demand inventory"
    ],
    "method": "按货品和周期对齐销量、缺货和补货记录，固定服务目标比较库存方案。",
    "risk": "缺货期销量偏低时标注受限需求，配送模型另查容量和时间窗。",
    "layout": "以货品编码为索引，单列服务水平和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "库存流水",
      "采购到货记录",
      "缺货与服务水平记录"
    ],
    "templateVariables": [
      "货品编码",
      "期间需求",
      "补货提前期",
      "缺货量",
      "库存费用",
      "服务水平"
    ],
    "scenarios": [
      {
        "topic": "整理库存控制与配送成本的证据",
        "procedure": "按货品和周期对齐销量、缺货和补货记录，固定服务目标比较库存方案。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "缺货期销量偏低时标注受限需求，配送模型另查容量和时间窗。"
      },
      {
        "topic": "库存策略",
        "procedure": "在相同历史需求下回放补货。连续复查时再订货点可按提前期需求期望加安全库存估算，交代前提。"
      }
    ],
    "checks": [
      "提前期和需求时间单位是否一致？",
      "是否区分订单满足率与周期服务水平？"
    ],
    "example": "门店无货期间销量为零，不等于顾客需求为零。对受限区间做替代情景比较。",
    "references": [
      {
        "name": "Google 班轮网络设计",
        "url": "https://developers.google.com/optimization/service/reference/rest/v1/shipping/designShippingNetwork",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "Google OR-Tools 作业车间调度",
        "url": "https://developers.google.com/optimization/scheduling/job_shop",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 物流工程 · 库存控制与配送成本\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理库存控制与配送成本底稿\n\n按货品和周期对齐销量、缺货和补货记录，固定服务目标比较库存方案。用[空白表格](assets/worksheet.csv)记录货品编码、期间需求、补货提前期、缺货量、库存费用、服务水平。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n相同服务目标下哪种补货方案占用资金更少？ 门店无货期间销量为零，不等于顾客需求为零。对受限区间做替代情景比较。\n\n## 复核\n\n缺货期销量偏低时标注受限需求，配送模型另查容量和时间窗。以货品编码为索引，单列服务水平和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "工业工程": {
    "aliases": [
      "精益生产"
    ],
    "discipline": "工业工程",
    "skill": "paper-industrial",
    "focus": "产线瓶颈与工序排程",
    "fields": [
      "工件编号",
      "工序",
      "前置约束",
      "资源",
      "加工时间",
      "等待时间"
    ],
    "deliverable": "产线瓶颈与工序排程底稿",
    "question": "缩短单道工序会不会缩短整个订单周期？",
    "queries": [
      "工业工程 AND 产线瓶颈与工序排程",
      "job shop scheduling makespan"
    ],
    "method": "先按实际工序还原甘特图，再核对资源冲突和工艺先后约束。",
    "risk": "改善方案纳入换线与停机时间，先验证可行再报告完工时间。",
    "layout": "以工件编号为索引，单列等待时间和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "工艺路线",
      "工序工时表",
      "设备占用甘特图"
    ],
    "templateVariables": [
      "工件编号",
      "工序",
      "前置约束",
      "资源",
      "加工时间",
      "等待时间"
    ],
    "scenarios": [
      {
        "topic": "整理产线瓶颈与工序排程的证据",
        "procedure": "先按实际工序还原甘特图，再核对资源冲突和工艺先后约束。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "改善方案纳入换线与停机时间，先验证可行再报告完工时间。"
      },
      {
        "topic": "作业排程",
        "procedure": "逐项核验前置约束和设备占用，计算最后完工时刻与最早开工时刻之差。"
      }
    ],
    "checks": [
      "同一设备是否出现重叠排程？",
      "是否考虑换型时间？"
    ],
    "example": "非瓶颈工序提速可能只增加在制品，需同时核对排队和交付时间。",
    "references": [
      {
        "name": "Google OR-Tools 作业车间调度",
        "url": "https://developers.google.com/optimization/scheduling/job_shop",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 工业工程 · 产线瓶颈与工序排程\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理产线瓶颈与工序排程底稿\n\n先按实际工序还原甘特图，再核对资源冲突和工艺先后约束。用[空白表格](assets/worksheet.csv)记录工件编号、工序、前置约束、资源、加工时间、等待时间。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n缩短单道工序会不会缩短整个订单周期？ 非瓶颈工序提速可能只增加在制品，需同时核对排队和交付时间。\n\n## 复核\n\n改善方案纳入换线与停机时间，先验证可行再报告完工时间。以工件编号为索引，单列等待时间和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "数学": {
    "aliases": [
      "基础数学"
    ],
    "discipline": "数学",
    "skill": "paper-mathematics",
    "focus": "命题证明与反例",
    "fields": [
      "命题",
      "量词",
      "定义域",
      "前提",
      "推导依据",
      "反例"
    ],
    "deliverable": "命题证明与反例底稿",
    "question": "逐点极限能否与积分交换？",
    "queries": [
      "数学 AND 命题证明与反例",
      "uniform convergence interchange integral"
    ],
    "method": "展开量词，检查必要和充分方向，归纳证明分别列基例、假设与递推。",
    "risk": "删去一个条件构造边界反例，有限数值验证不能替代一般证明。",
    "layout": "以命题为索引，单列反例和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "命题原文",
      "定理出处与条件",
      "证明草稿"
    ],
    "templateVariables": [
      "命题",
      "量词",
      "定义域",
      "前提",
      "推导依据",
      "反例"
    ],
    "scenarios": [
      {
        "topic": "整理命题证明与反例的证据",
        "procedure": "展开量词，检查必要和充分方向，归纳证明分别列基例、假设与递推。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "删去一个条件构造边界反例，有限数值验证不能替代一般证明。"
      },
      {
        "topic": "一致收敛",
        "procedure": "先标区间，再写误差上确界。若用控制收敛定理，另证可积控制函数存在。"
      }
    ],
    "checks": [
      "量词顺序是否与命题相符？",
      "反例是否满足其余前提？"
    ],
    "example": "在闭区间 [0,1] 上，xⁿ 的逐点极限在右端跳跃，可用连续函数一致极限的连续性排除一致收敛。",
    "references": [
      {
        "name": "MIT 实分析与归纳法",
        "url": "https://ocw.mit.edu/courses/18-100a-real-analysis-fall-2020/resources/18100a-lecture-1-multicammp4/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "ACM · Artifact Review and Badging",
        "url": "https://www.acm.org/publications/policies/artifact-review-and-badging-current",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 数学 · 命题证明与反例\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理命题证明与反例底稿\n\n展开量词，检查必要和充分方向，归纳证明分别列基例、假设与递推。用[空白表格](assets/worksheet.csv)记录命题、量词、定义域、前提、推导依据、反例。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n逐点极限能否与积分交换？ 在闭区间 [0,1] 上，xⁿ 的逐点极限在右端跳跃，可用连续函数一致极限的连续性排除一致收敛。\n\n## 复核\n\n删去一个条件构造边界反例，有限数值验证不能替代一般证明。以命题为索引，单列反例和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "物理学": {
    "aliases": [
      "实验物理"
    ],
    "discipline": "物理学",
    "skill": "paper-physics",
    "focus": "物理量测量与拟合",
    "fields": [
      "物理量",
      "量纲",
      "仪器分辨率",
      "重复读数",
      "残差",
      "不确定度"
    ],
    "deliverable": "物理量测量与拟合底稿",
    "question": "不同摆长下的周期偏差能否用计时误差解释？",
    "queries": [
      "物理学 AND 物理量测量与拟合",
      "simple pendulum effective length residuals"
    ],
    "method": "从理论式列出单位和可观测量，拟合后绘制残差随自变量变化。",
    "risk": "高拟合度不能排除系统误差，核查零点漂移和仪器上限。",
    "layout": "以物理量为索引，单列不确定度和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "仪器记录",
      "逐次读数",
      "拟合结果与残差图"
    ],
    "templateVariables": [
      "物理量",
      "量纲",
      "仪器分辨率",
      "重复读数",
      "残差",
      "不确定度"
    ],
    "scenarios": [
      {
        "topic": "整理物理量测量与拟合的证据",
        "procedure": "从理论式列出单位和可观测量，拟合后绘制残差随自变量变化。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "高拟合度不能排除系统误差，核查零点漂移和仪器上限。"
      },
      {
        "topic": "周期测量",
        "procedure": "按摆长分组，比较周期平方对摆长的拟合残差，注明摆长测量起点与振幅。"
      }
    ],
    "checks": [
      "单周期与多周期计时是否正确换算？",
      "截距是否被强制设为零？"
    ],
    "example": "若短摆残差集中偏向一侧，先查有效摆长的零点偏移，再讨论模型偏差。",
    "references": [
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "SciPy Welch 功率谱估计",
        "url": "https://docs.scipy.org/doc/scipy-0.17.0/reference/generated/scipy.signal.welch.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 物理学 · 物理量测量与拟合\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理物理量测量与拟合底稿\n\n从理论式列出单位和可观测量，拟合后绘制残差随自变量变化。用[空白表格](assets/worksheet.csv)记录物理量、量纲、仪器分辨率、重复读数、残差、不确定度。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n不同摆长下的周期偏差能否用计时误差解释？ 若短摆残差集中偏向一侧，先查有效摆长的零点偏移，再讨论模型偏差。\n\n## 复核\n\n高拟合度不能排除系统误差，核查零点漂移和仪器上限。以物理量为索引，单列不确定度和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "化学": {
    "aliases": [
      "分析化学"
    ],
    "discipline": "化学",
    "skill": "paper-chemistry",
    "focus": "分析化学数据与校准",
    "fields": [
      "样本编号",
      "空白值",
      "标准浓度",
      "响应值",
      "拟合区间",
      "回算偏差"
    ],
    "deliverable": "分析化学数据与校准底稿",
    "question": "低浓度端的回算偏差能否接受？",
    "queries": [
      "化学 AND 分析化学数据与校准",
      "analytical calibration residuals back calculation"
    ],
    "method": "用已有记录核对浓度单位、空白校正和校准区间，展示原始点与拟合线。",
    "risk": "样本超出校准范围时标为超范围，不能直接外推定量。",
    "layout": "以样本编号为索引，单列回算偏差和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "校准原表",
      "空白记录",
      "回算偏差表"
    ],
    "templateVariables": [
      "样本编号",
      "空白值",
      "标准浓度",
      "响应值",
      "拟合区间",
      "回算偏差"
    ],
    "scenarios": [
      {
        "topic": "整理分析化学数据与校准的证据",
        "procedure": "用已有记录核对浓度单位、空白校正和校准区间，展示原始点与拟合线。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "样本超出校准范围时标为超范围，不能直接外推定量。"
      },
      {
        "topic": "校准范围",
        "procedure": "在已有分析记录中逐点比较标称值与回算值，空白单列，核查单位和稀释记录。"
      }
    ],
    "checks": [
      "校准和验证是否用同一批记录？",
      "是否把未检出直接写成零？"
    ],
    "example": "全区间相关系数很高时，最低点仍可能偏离。把各点偏差列在拟合图旁。",
    "references": [
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "美国 EPA 水质数据考量",
        "url": "https://www.epa.gov/n-steps-online/data-considerations",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 化学 · 分析化学数据与校准\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理分析化学数据与校准底稿\n\n用已有记录核对浓度单位、空白校正和校准区间，展示原始点与拟合线。用[空白表格](assets/worksheet.csv)记录样本编号、空白值、标准浓度、响应值、拟合区间、回算偏差。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n低浓度端的回算偏差能否接受？ 全区间相关系数很高时，最低点仍可能偏离。把各点偏差列在拟合图旁。\n\n## 复核\n\n样本超出校准范围时标为超范围，不能直接外推定量。以样本编号为索引，单列回算偏差和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "天文学": {
    "aliases": [
      "天体物理"
    ],
    "discipline": "天文学",
    "skill": "paper-astronomy",
    "focus": "观测时间与光变曲线",
    "fields": [
      "目标编号",
      "时间尺度",
      "波段",
      "曝光",
      "亮度",
      "测量误差"
    ],
    "deliverable": "观测时间与光变曲线底稿",
    "question": "研究观测时间与光变曲线时，如何从目标编号追溯到测量误差，哪些记录不能直接比较？",
    "queries": [
      "天文学 AND 观测时间与光变曲线",
      "观测时间与光变曲线 AND 测量误差"
    ],
    "method": "统一时标和波段，记录数据空档、仪器变化及质量标记。",
    "risk": "检查采样周期造成的混叠，分季节复查候选周期。",
    "layout": "以目标编号为索引，单列测量误差和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "目标编号来源记录",
      "观测时间与光变曲线工作表",
      "测量误差复核说明"
    ],
    "templateVariables": [
      "目标编号",
      "时间尺度",
      "波段",
      "曝光",
      "亮度",
      "测量误差"
    ],
    "scenarios": [
      {
        "topic": "整理观测时间与光变曲线的证据",
        "procedure": "统一时标和波段，记录数据空档、仪器变化及质量标记。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "检查采样周期造成的混叠，分季节复查候选周期。"
      }
    ],
    "checks": [
      "目标编号与时间尺度能否定位到同一份原始材料？",
      "调整波段的口径后，测量误差的解释是否仍然成立？"
    ],
    "example": "抽取一条目标编号记录，沿“目标编号 → 时间尺度 → 波段 → 曝光 → 亮度 → 测量误差”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "Astropy 时间系统",
        "url": "https://docs.astropy.org/en/v7.0.x/time/index.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "SciPy Welch 功率谱估计",
        "url": "https://docs.scipy.org/doc/scipy-0.17.0/reference/generated/scipy.signal.welch.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 天文学 · 观测时间与光变曲线\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理观测时间与光变曲线底稿\n\n统一时标和波段，记录数据空档、仪器变化及质量标记。用[空白表格](assets/worksheet.csv)记录目标编号、时间尺度、波段、曝光、亮度、测量误差。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究观测时间与光变曲线时，如何从目标编号追溯到测量误差，哪些记录不能直接比较？ 抽取一条目标编号记录，沿“目标编号 → 时间尺度 → 波段 → 曝光 → 亮度 → 测量误差”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n检查采样周期造成的混叠，分季节复查候选周期。以目标编号为索引，单列测量误差和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "地理科学": {
    "aliases": [
      "地理学"
    ],
    "discipline": "地理科学",
    "skill": "paper-geography",
    "focus": "区域变化与空间尺度",
    "fields": [
      "行政单元",
      "边界版本",
      "年份",
      "投影",
      "面积",
      "指标分母"
    ],
    "deliverable": "区域变化与空间尺度底稿",
    "question": "行政边界变化能否解释密度突变？",
    "queries": [
      "地理科学 AND 区域变化与空间尺度",
      "modifiable areal unit problem boundary change"
    ],
    "method": "统一边界和投影，按同尺度比较栅格和行政统计。",
    "risk": "更换空间单元复算结论，防止区域平均掩盖局部差异。",
    "layout": "以行政单元为索引，单列指标分母和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "边界版本",
      "人口与面积表",
      "空间匹配日志"
    ],
    "templateVariables": [
      "行政单元",
      "边界版本",
      "年份",
      "投影",
      "面积",
      "指标分母"
    ],
    "scenarios": [
      {
        "topic": "整理区域变化与空间尺度的证据",
        "procedure": "统一边界和投影，按同尺度比较栅格和行政统计。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "更换空间单元复算结论，防止区域平均掩盖局部差异。"
      },
      {
        "topic": "空间尺度",
        "procedure": "用同一版边界重算各期统计量，注明坐标参考系及跨区分摊方法。"
      }
    ],
    "checks": [
      "面积单位是否一致？",
      "跨年边界是否可比？"
    ],
    "example": "区县合并前后先合计人口与面积，再计算密度，避免直接平均各区密度。",
    "references": [
      {
        "name": "USGS Landsat 比例因子",
        "url": "https://www.usgs.gov/faqs/how-do-i-use-a-scale-factor-landsat-level-2-science-products",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "国家统计局 第七次人口普查公报",
        "url": "https://www.stats.gov.cn/xxgk/sjfb/zxfb2020/202105/t20210511_1817197.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 地理科学 · 区域变化与空间尺度\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理区域变化与空间尺度底稿\n\n统一边界和投影，按同尺度比较栅格和行政统计。用[空白表格](assets/worksheet.csv)记录行政单元、边界版本、年份、投影、面积、指标分母。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n行政边界变化能否解释密度突变？ 区县合并前后先合计人口与面积，再计算密度，避免直接平均各区密度。\n\n## 复核\n\n更换空间单元复算结论，防止区域平均掩盖局部差异。以行政单元为索引，单列指标分母和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "大气科学": {
    "aliases": [
      "气象学"
    ],
    "discipline": "大气科学",
    "skill": "paper-atmosphere",
    "focus": "气温异常与基准期",
    "fields": [
      "站点",
      "时区",
      "观测高度",
      "基准期",
      "有效天数",
      "距平"
    ],
    "deliverable": "气温异常与基准期底稿",
    "question": "研究气温异常与基准期时，如何从站点追溯到距平，哪些记录不能直接比较？",
    "queries": [
      "大气科学 AND 气温异常与基准期",
      "气温异常与基准期 AND 距平"
    ],
    "method": "对齐站点与再分析网格，固定参考期后按同月计算距平。",
    "risk": "核查站址迁移和缺测季节，再分析值不作为独立观测。",
    "layout": "以站点为索引，单列距平和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "站点来源记录",
      "气温异常与基准期工作表",
      "距平复核说明"
    ],
    "templateVariables": [
      "站点",
      "时区",
      "观测高度",
      "基准期",
      "有效天数",
      "距平"
    ],
    "scenarios": [
      {
        "topic": "整理气温异常与基准期的证据",
        "procedure": "对齐站点与再分析网格，固定参考期后按同月计算距平。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "核查站址迁移和缺测季节，再分析值不作为独立观测。"
      }
    ],
    "checks": [
      "站点与时区能否定位到同一份原始材料？",
      "调整观测高度的口径后，距平的解释是否仍然成立？"
    ],
    "example": "抽取一条站点记录，沿“站点 → 时区 → 观测高度 → 基准期 → 有效天数 → 距平”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "Copernicus ERA5 逐时再分析",
        "url": "https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-timeseries",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 大气科学 · 气温异常与基准期\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理气温异常与基准期底稿\n\n对齐站点与再分析网格，固定参考期后按同月计算距平。用[空白表格](assets/worksheet.csv)记录站点、时区、观测高度、基准期、有效天数、距平。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究气温异常与基准期时，如何从站点追溯到距平，哪些记录不能直接比较？ 抽取一条站点记录，沿“站点 → 时区 → 观测高度 → 基准期 → 有效天数 → 距平”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n核查站址迁移和缺测季节，再分析值不作为独立观测。以站点为索引，单列距平和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "海洋科学": {
    "aliases": [
      "海洋学"
    ],
    "discipline": "海洋科学",
    "skill": "paper-oceanography",
    "focus": "海洋观测剖面比较",
    "fields": [
      "航次",
      "经纬度",
      "水深",
      "季节",
      "观测量",
      "质量标记"
    ],
    "deliverable": "海洋观测剖面比较底稿",
    "question": "研究海洋观测剖面比较时，如何从航次追溯到质量标记，哪些记录不能直接比较？",
    "queries": [
      "海洋科学 AND 海洋观测剖面比较",
      "海洋观测剖面比较 AND 质量标记"
    ],
    "method": "按航次与水层组织剖面，统一深度方向和季节覆盖。",
    "risk": "采样深度不一致时只比共同水层，注明插值范围。",
    "layout": "以航次为索引，单列质量标记和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "航次来源记录",
      "海洋观测剖面比较工作表",
      "质量标记复核说明"
    ],
    "templateVariables": [
      "航次",
      "经纬度",
      "水深",
      "季节",
      "观测量",
      "质量标记"
    ],
    "scenarios": [
      {
        "topic": "整理海洋观测剖面比较的证据",
        "procedure": "按航次与水层组织剖面，统一深度方向和季节覆盖。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "采样深度不一致时只比共同水层，注明插值范围。"
      }
    ],
    "checks": [
      "航次与经纬度能否定位到同一份原始材料？",
      "调整水深的口径后，质量标记的解释是否仍然成立？"
    ],
    "example": "抽取一条航次记录，沿“航次 → 经纬度 → 水深 → 季节 → 观测量 → 质量标记”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "Copernicus ERA5 逐时再分析",
        "url": "https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-timeseries",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "美国 EPA 水质数据考量",
        "url": "https://www.epa.gov/n-steps-online/data-considerations",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 海洋科学 · 海洋观测剖面比较\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理海洋观测剖面比较底稿\n\n按航次与水层组织剖面，统一深度方向和季节覆盖。用[空白表格](assets/worksheet.csv)记录航次、经纬度、水深、季节、观测量、质量标记。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究海洋观测剖面比较时，如何从航次追溯到质量标记，哪些记录不能直接比较？ 抽取一条航次记录，沿“航次 → 经纬度 → 水深 → 季节 → 观测量 → 质量标记”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n采样深度不一致时只比共同水层，注明插值范围。以航次为索引，单列质量标记和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "地球物理学": {
    "aliases": [
      "地球物理"
    ],
    "discipline": "地球物理学",
    "skill": "paper-geophysics",
    "focus": "观测波形与时频特征",
    "fields": [
      "台站",
      "通道",
      "时标",
      "采样率",
      "频带",
      "信噪指标"
    ],
    "deliverable": "观测波形与时频特征底稿",
    "question": "研究观测波形与时频特征时，如何从台站追溯到信噪指标，哪些记录不能直接比较？",
    "queries": [
      "地球物理学 AND 观测波形与时频特征",
      "观测波形与时频特征 AND 信噪指标"
    ],
    "method": "核对台站时钟、仪器响应和背景噪声，再比较同一时间窗的频谱。",
    "risk": "检查数据缺口与滤波端点，保留原始波形对照。",
    "layout": "以台站为索引，单列信噪指标和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "台站来源记录",
      "观测波形与时频特征工作表",
      "信噪指标复核说明"
    ],
    "templateVariables": [
      "台站",
      "通道",
      "时标",
      "采样率",
      "频带",
      "信噪指标"
    ],
    "scenarios": [
      {
        "topic": "整理观测波形与时频特征的证据",
        "procedure": "核对台站时钟、仪器响应和背景噪声，再比较同一时间窗的频谱。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "检查数据缺口与滤波端点，保留原始波形对照。"
      }
    ],
    "checks": [
      "台站与通道能否定位到同一份原始材料？",
      "调整时标的口径后，信噪指标的解释是否仍然成立？"
    ],
    "example": "抽取一条台站记录，沿“台站 → 通道 → 时标 → 采样率 → 频带 → 信噪指标”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "SciPy Welch 功率谱估计",
        "url": "https://docs.scipy.org/doc/scipy-0.17.0/reference/generated/scipy.signal.welch.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "Astropy 时间系统",
        "url": "https://docs.astropy.org/en/v7.0.x/time/index.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 地球物理学 · 观测波形与时频特征\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理观测波形与时频特征底稿\n\n核对台站时钟、仪器响应和背景噪声，再比较同一时间窗的频谱。用[空白表格](assets/worksheet.csv)记录台站、通道、时标、采样率、频带、信噪指标。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究观测波形与时频特征时，如何从台站追溯到信噪指标，哪些记录不能直接比较？ 抽取一条台站记录，沿“台站 → 通道 → 时标 → 采样率 → 频带 → 信噪指标”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n检查数据缺口与滤波端点，保留原始波形对照。以台站为索引，单列信噪指标和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "地质学": {
    "aliases": [
      "基础地质"
    ],
    "discipline": "地质学",
    "skill": "paper-geology",
    "focus": "地层证据与年代约束",
    "fields": [
      "剖面",
      "层号",
      "岩性",
      "相对层序",
      "年龄区间",
      "证据来源"
    ],
    "deliverable": "地层证据与年代约束底稿",
    "question": "研究地层证据与年代约束时，如何从剖面追溯到证据来源，哪些记录不能直接比较？",
    "queries": [
      "地质学 AND 地层证据与年代约束",
      "地层证据与年代约束 AND 证据来源"
    ],
    "method": "按剖面顺序列出直接观察和年代解释，标记缺失层和不整合。",
    "risk": "不同年代测定的不确定区间重叠时保留多种层序解释。",
    "layout": "以剖面为索引，单列证据来源和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "剖面来源记录",
      "地层证据与年代约束工作表",
      "证据来源复核说明"
    ],
    "templateVariables": [
      "剖面",
      "层号",
      "岩性",
      "相对层序",
      "年龄区间",
      "证据来源"
    ],
    "scenarios": [
      {
        "topic": "整理地层证据与年代约束的证据",
        "procedure": "按剖面顺序列出直接观察和年代解释，标记缺失层和不整合。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "不同年代测定的不确定区间重叠时保留多种层序解释。"
      }
    ],
    "checks": [
      "剖面与层号能否定位到同一份原始材料？",
      "调整岩性的口径后，证据来源的解释是否仍然成立？"
    ],
    "example": "抽取一条剖面记录，沿“剖面 → 层号 → 岩性 → 相对层序 → 年龄区间 → 证据来源”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "USGS Landsat 比例因子",
        "url": "https://www.usgs.gov/faqs/how-do-i-use-a-scale-factor-landsat-level-2-science-products",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 地质学 · 地层证据与年代约束\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理地层证据与年代约束底稿\n\n按剖面顺序列出直接观察和年代解释，标记缺失层和不整合。用[空白表格](assets/worksheet.csv)记录剖面、层号、岩性、相对层序、年龄区间、证据来源。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究地层证据与年代约束时，如何从剖面追溯到证据来源，哪些记录不能直接比较？ 抽取一条剖面记录，沿“剖面 → 层号 → 岩性 → 相对层序 → 年龄区间 → 证据来源”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n不同年代测定的不确定区间重叠时保留多种层序解释。以剖面为索引，单列证据来源和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "生物科学": {
    "aliases": [
      "生物学"
    ],
    "discipline": "生物科学",
    "skill": "paper-biology",
    "focus": "公开物种记录与分布偏差",
    "fields": [
      "记录编号",
      "分类名",
      "记录时间",
      "网格",
      "调查强度",
      "记录状态"
    ],
    "deliverable": "公开物种记录与分布偏差底稿",
    "question": "研究公开物种记录与分布偏差时，如何从记录编号追溯到记录状态，哪些记录不能直接比较？",
    "queries": [
      "生物科学 AND 公开物种记录与分布偏差",
      "公开物种记录与分布偏差 AND 记录状态"
    ],
    "method": "核对公开分布记录的分类异名、重复记录和采样努力，敏感点位只做区域汇总。",
    "risk": "没有记录不能推断物种缺失，区分未调查与调查未见。",
    "layout": "以记录编号为索引，单列记录状态和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "记录编号来源记录",
      "公开物种记录与分布偏差工作表",
      "记录状态复核说明"
    ],
    "templateVariables": [
      "记录编号",
      "分类名",
      "记录时间",
      "网格",
      "调查强度",
      "记录状态"
    ],
    "scenarios": [
      {
        "topic": "整理公开物种记录与分布偏差的证据",
        "procedure": "核对公开分布记录的分类异名、重复记录和采样努力，敏感点位只做区域汇总。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "没有记录不能推断物种缺失，区分未调查与调查未见。"
      }
    ],
    "checks": [
      "记录编号与分类名能否定位到同一份原始材料？",
      "调整记录时间的口径后，记录状态的解释是否仍然成立？"
    ],
    "example": "抽取一条记录编号记录，沿“记录编号 → 分类名 → 记录时间 → 网格 → 调查强度 → 记录状态”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "GBIF 数据质量建议",
        "url": "https://techdocs.gbif.org/en/data-publishing/data-quality-recommendations",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "USGS Landsat 比例因子",
        "url": "https://www.usgs.gov/faqs/how-do-i-use-a-scale-factor-landsat-level-2-science-products",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 生物科学 · 公开物种记录与分布偏差\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理公开物种记录与分布偏差底稿\n\n核对公开分布记录的分类异名、重复记录和采样努力，敏感点位只做区域汇总。用[空白表格](assets/worksheet.csv)记录记录编号、分类名、记录时间、网格、调查强度、记录状态。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究公开物种记录与分布偏差时，如何从记录编号追溯到记录状态，哪些记录不能直接比较？ 抽取一条记录编号记录，沿“记录编号 → 分类名 → 记录时间 → 网格 → 调查强度 → 记录状态”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n没有记录不能推断物种缺失，区分未调查与调查未见。以记录编号为索引，单列记录状态和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "心理学": {
    "aliases": [
      "实验心理学"
    ],
    "discipline": "心理学",
    "skill": "paper-psychology",
    "focus": "行为数据与心理测量",
    "fields": [
      "匿名被试",
      "量表版本",
      "条件",
      "试次",
      "反应时",
      "正确率"
    ],
    "deliverable": "行为数据与心理测量底稿",
    "question": "两个群体的量表均分可以直接比较吗？",
    "queries": [
      "心理学 AND 行为数据与心理测量",
      "measurement invariance group mean comparison"
    ],
    "method": "按被试和条件整理试次，事先规定无效反应规则，分别查看准确率与反应时。",
    "risk": "剔除极端值前后各报结果，注意速度和准确率的权衡。",
    "layout": "以匿名被试为索引，单列正确率和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "量表版本及授权",
      "脱敏计分表",
      "等值性分析输出"
    ],
    "templateVariables": [
      "匿名被试",
      "量表版本",
      "条件",
      "试次",
      "反应时",
      "正确率"
    ],
    "scenarios": [
      {
        "topic": "整理行为数据与心理测量的证据",
        "procedure": "按被试和条件整理试次，事先规定无效反应规则，分别查看准确率与反应时。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "剔除极端值前后各报结果，注意速度和准确率的权衡。"
      },
      {
        "topic": "量表比较",
        "procedure": "先查量表授权与译本，核对反向题，检查跨组测量等值性的证据。"
      }
    ],
    "checks": [
      "缺项按什么规则处理？",
      "样本能否支持分组模型？"
    ],
    "example": "若两组对同一题的理解不同，先报告可能的测量差异，再讨论均值。",
    "references": [
      {
        "name": "COSMIN · 结局测量工具的选择",
        "url": "https://www.cosmin.nl/finding-right-tool/select-best-measurement-instrument/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "AAPOR / WAPOR · 比较调查质量工作组报告",
        "url": "https://aapor.org/wp-content/uploads/2022/11/AAPOR-WAPOR-Task-Force-Report-on-Quality-in-Comparative-Surveys_Full-Report.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 心理学 · 行为数据与心理测量\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理行为数据与心理测量底稿\n\n按被试和条件整理试次，事先规定无效反应规则，分别查看准确率与反应时。用[空白表格](assets/worksheet.csv)记录匿名被试、量表版本、条件、试次、反应时、正确率。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n两个群体的量表均分可以直接比较吗？ 若两组对同一题的理解不同，先报告可能的测量差异，再讨论均值。\n\n## 复核\n\n剔除极端值前后各报结果，注意速度和准确率的权衡。以匿名被试为索引，单列正确率和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "统计学": {
    "aliases": [
      "数理统计"
    ],
    "discipline": "统计学",
    "skill": "paper-statistics",
    "focus": "统计估计与模型诊断",
    "fields": [
      "抽样单位",
      "估计目标",
      "权重",
      "缺失机制",
      "估计值",
      "区间"
    ],
    "deliverable": "统计估计与模型诊断底稿",
    "question": "同一对象的多次记录会怎样影响标准误？",
    "queries": [
      "统计学 AND 统计估计与模型诊断",
      "clustered standard errors repeated observations"
    ],
    "method": "从总体与抽样设计定义目标参数，按独立单位估计误差并报告区间。",
    "risk": "对缺失处理和极端观测做敏感性分析，不能只保留显著模型。",
    "layout": "以抽样单位为索引，单列区间和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "脱敏数据字典",
      "抽样设计说明",
      "模型与区间输出"
    ],
    "templateVariables": [
      "抽样单位",
      "估计目标",
      "权重",
      "缺失机制",
      "估计值",
      "区间"
    ],
    "scenarios": [
      {
        "topic": "整理统计估计与模型诊断的证据",
        "procedure": "从总体与抽样设计定义目标参数，按独立单位估计误差并报告区间。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "对缺失处理和极端观测做敏感性分析，不能只保留显著模型。"
      },
      {
        "topic": "分组抽样",
        "procedure": "按对象统计记录数，区分独立样本与重复观测，比较按对象聚类和忽略聚类时的区间。"
      }
    ],
    "checks": [
      "独立抽样单位是什么？",
      "缺失是否集中在特定群体？"
    ],
    "example": "若一个人有多次回访，访视次数不等于受访人数，应分别报告两项。",
    "references": [
      {
        "name": "AAPOR · Response Rates — An Overview",
        "url": "https://aapor.org/wp-content/uploads/2022/12/Response-Rates-Overview-508.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "ICH E9(R1) 估计目标与敏感性分析",
        "url": "https://ich.org/guidelines/e9-r1/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 统计学 · 统计估计与模型诊断\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理统计估计与模型诊断底稿\n\n从总体与抽样设计定义目标参数，按独立单位估计误差并报告区间。用[空白表格](assets/worksheet.csv)记录抽样单位、估计目标、权重、缺失机制、估计值、区间。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n同一对象的多次记录会怎样影响标准误？ 若一个人有多次回访，访视次数不等于受访人数，应分别报告两项。\n\n## 复核\n\n对缺失处理和极端观测做敏感性分析，不能只保留显著模型。以抽样单位为索引，单列区间和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "农学": {
    "aliases": [
      "作物学"
    ],
    "discipline": "农学",
    "skill": "paper-agronomy",
    "focus": "作物产量与区位差异",
    "fields": [
      "地区",
      "作物",
      "播种面积",
      "收获面积",
      "产量",
      "年份"
    ],
    "deliverable": "作物产量与区位差异底稿",
    "question": "研究作物产量与区位差异时，如何从地区追溯到年份，哪些记录不能直接比较？",
    "queries": [
      "农学 AND 作物产量与区位差异",
      "作物产量与区位差异 AND 年份"
    ],
    "method": "区分播种与收获面积，用总产量除以同口径面积并按年度对照。",
    "risk": "复种地区的播种面积可能超过耕地面积，不能互作分母。",
    "layout": "以地区为索引，单列年份和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "地区来源记录",
      "作物产量与区位差异工作表",
      "年份复核说明"
    ],
    "templateVariables": [
      "地区",
      "作物",
      "播种面积",
      "收获面积",
      "产量",
      "年份"
    ],
    "scenarios": [
      {
        "topic": "整理作物产量与区位差异的证据",
        "procedure": "区分播种与收获面积，用总产量除以同口径面积并按年度对照。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "复种地区的播种面积可能超过耕地面积，不能互作分母。"
      }
    ],
    "checks": [
      "地区与作物能否定位到同一份原始材料？",
      "调整播种面积的口径后，年份的解释是否仍然成立？"
    ],
    "example": "抽取一条地区记录，沿“地区 → 作物 → 播种面积 → 收获面积 → 产量 → 年份”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "FAO 作物产量与面积",
        "url": "https://data.fao.org/catalog/dataset/d24a448b-3b62-4c09-8c1d-4a39bb599876",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "Copernicus ERA5 逐时再分析",
        "url": "https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-timeseries",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 农学 · 作物产量与区位差异\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理作物产量与区位差异底稿\n\n区分播种与收获面积，用总产量除以同口径面积并按年度对照。用[空白表格](assets/worksheet.csv)记录地区、作物、播种面积、收获面积、产量、年份。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究作物产量与区位差异时，如何从地区追溯到年份，哪些记录不能直接比较？ 抽取一条地区记录，沿“地区 → 作物 → 播种面积 → 收获面积 → 产量 → 年份”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n复种地区的播种面积可能超过耕地面积，不能互作分母。以地区为索引，单列年份和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "生态学": {
    "aliases": [
      "环境生态"
    ],
    "discipline": "生态学",
    "skill": "paper-ecology",
    "focus": "土地覆盖与物种丰富度",
    "fields": [
      "样区",
      "面积",
      "观察次数",
      "记录种数",
      "季节",
      "覆盖类型"
    ],
    "deliverable": "土地覆盖与物种丰富度底稿",
    "question": "研究土地覆盖与物种丰富度时，如何从样区追溯到覆盖类型，哪些记录不能直接比较？",
    "queries": [
      "生态学 AND 土地覆盖与物种丰富度",
      "土地覆盖与物种丰富度 AND 覆盖类型"
    ],
    "method": "在相同面积和记录强度下比较样区，注明调查时段和分类版本。",
    "risk": "抽样努力不同时先作分层比较，不把记录数当作种数。",
    "layout": "以样区为索引，单列覆盖类型和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "样区来源记录",
      "土地覆盖与物种丰富度工作表",
      "覆盖类型复核说明"
    ],
    "templateVariables": [
      "样区",
      "面积",
      "观察次数",
      "记录种数",
      "季节",
      "覆盖类型"
    ],
    "scenarios": [
      {
        "topic": "整理土地覆盖与物种丰富度的证据",
        "procedure": "在相同面积和记录强度下比较样区，注明调查时段和分类版本。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "抽样努力不同时先作分层比较，不把记录数当作种数。"
      }
    ],
    "checks": [
      "样区与面积能否定位到同一份原始材料？",
      "调整观察次数的口径后，覆盖类型的解释是否仍然成立？"
    ],
    "example": "抽取一条样区记录，沿“样区 → 面积 → 观察次数 → 记录种数 → 季节 → 覆盖类型”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "GBIF 数据质量建议",
        "url": "https://techdocs.gbif.org/en/data-publishing/data-quality-recommendations",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "USGS Landsat 比例因子",
        "url": "https://www.usgs.gov/faqs/how-do-i-use-a-scale-factor-landsat-level-2-science-products",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 生态学 · 土地覆盖与物种丰富度\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理土地覆盖与物种丰富度底稿\n\n在相同面积和记录强度下比较样区，注明调查时段和分类版本。用[空白表格](assets/worksheet.csv)记录样区、面积、观察次数、记录种数、季节、覆盖类型。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究土地覆盖与物种丰富度时，如何从样区追溯到覆盖类型，哪些记录不能直接比较？ 抽取一条样区记录，沿“样区 → 面积 → 观察次数 → 记录种数 → 季节 → 覆盖类型”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n抽样努力不同时先作分层比较，不把记录数当作种数。以样区为索引，单列覆盖类型和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "动物科学": {
    "aliases": [
      "畜牧学"
    ],
    "discipline": "动物科学",
    "skill": "paper-animal-science",
    "focus": "畜牧生产统计口径",
    "fields": [
      "地区",
      "统计期",
      "畜种",
      "存栏量",
      "出栏量",
      "产量"
    ],
    "deliverable": "畜牧生产统计口径底稿",
    "question": "研究畜牧生产统计口径时，如何从地区追溯到产量，哪些记录不能直接比较？",
    "queries": [
      "动物科学 AND 畜牧生产统计口径",
      "畜牧生产统计口径 AND 产量"
    ],
    "method": "依据公开年鉴区分期末存量和期间流量，按畜种与地区整理。",
    "risk": "年末存栏不能直接代替期间平均存栏，注明单位变化。",
    "layout": "以地区为索引，单列产量和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "地区来源记录",
      "畜牧生产统计口径工作表",
      "产量复核说明"
    ],
    "templateVariables": [
      "地区",
      "统计期",
      "畜种",
      "存栏量",
      "出栏量",
      "产量"
    ],
    "scenarios": [
      {
        "topic": "整理畜牧生产统计口径的证据",
        "procedure": "依据公开年鉴区分期末存量和期间流量，按畜种与地区整理。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "年末存栏不能直接代替期间平均存栏，注明单位变化。"
      }
    ],
    "checks": [
      "地区与统计期能否定位到同一份原始材料？",
      "调整畜种的口径后，产量的解释是否仍然成立？"
    ],
    "example": "抽取一条地区记录，沿“地区 → 统计期 → 畜种 → 存栏量 → 出栏量 → 产量”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "国家统计局 · 分省年度数据查询答复",
        "url": "https://www.stats.gov.cn/hd/lyzx/zxgk/202405/t20240524_1953670.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 动物科学 · 畜牧生产统计口径\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理畜牧生产统计口径底稿\n\n依据公开年鉴区分期末存量和期间流量，按畜种与地区整理。用[空白表格](assets/worksheet.csv)记录地区、统计期、畜种、存栏量、出栏量、产量。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究畜牧生产统计口径时，如何从地区追溯到产量，哪些记录不能直接比较？ 抽取一条地区记录，沿“地区 → 统计期 → 畜种 → 存栏量 → 出栏量 → 产量”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n年末存栏不能直接代替期间平均存栏，注明单位变化。以地区为索引，单列产量和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "动物医学": {
    "aliases": [
      "兽医学"
    ],
    "discipline": "动物医学",
    "skill": "paper-veterinary",
    "focus": "兽医观察性文献评价",
    "fields": [
      "研究编号",
      "动物种类",
      "观察单位",
      "群组",
      "观察期限",
      "结局定义"
    ],
    "deliverable": "兽医观察性文献评价底稿",
    "question": "研究兽医观察性文献评价时，如何从研究编号追溯到结局定义，哪些记录不能直接比较？",
    "queries": [
      "动物医学 AND 兽医观察性文献评价",
      "兽医观察性文献评价 AND 结局定义"
    ],
    "method": "按公开研究区分个体和群体样本，提取结局与随访窗口。",
    "risk": "同一群内记录存在相关性，不能套用人的临床结论。",
    "layout": "以研究编号为索引，单列结局定义和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "研究编号来源记录",
      "兽医观察性文献评价工作表",
      "结局定义复核说明"
    ],
    "templateVariables": [
      "研究编号",
      "动物种类",
      "观察单位",
      "群组",
      "观察期限",
      "结局定义"
    ],
    "scenarios": [
      {
        "topic": "整理兽医观察性文献评价的证据",
        "procedure": "按公开研究区分个体和群体样本，提取结局与随访窗口。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "同一群内记录存在相关性，不能套用人的临床结论。"
      }
    ],
    "checks": [
      "研究编号与动物种类能否定位到同一份原始材料？",
      "调整观察单位的口径后，结局定义的解释是否仍然成立？"
    ],
    "example": "抽取一条研究编号记录，沿“研究编号 → 动物种类 → 观察单位 → 群组 → 观察期限 → 结局定义”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "STROBE · 观察性研究分设计清单",
        "url": "https://www.strobe-statement.org/checklists/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "PRISMA 2020 · 文献筛选流程图",
        "url": "https://www.prisma-statement.org/prisma-2020-flow-diagram",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 动物医学 · 兽医观察性文献评价\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理兽医观察性文献评价底稿\n\n按公开研究区分个体和群体样本，提取结局与随访窗口。用[空白表格](assets/worksheet.csv)记录研究编号、动物种类、观察单位、群组、观察期限、结局定义。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究兽医观察性文献评价时，如何从研究编号追溯到结局定义，哪些记录不能直接比较？ 抽取一条研究编号记录，沿“研究编号 → 动物种类 → 观察单位 → 群组 → 观察期限 → 结局定义”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n同一群内记录存在相关性，不能套用人的临床结论。以研究编号为索引，单列结局定义和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "林学": {
    "aliases": [
      "森林资源"
    ],
    "discipline": "林学",
    "skill": "paper-forestry",
    "focus": "森林覆盖变化",
    "fields": [
      "样地",
      "林型",
      "测年",
      "面积",
      "影像版本",
      "覆盖度"
    ],
    "deliverable": "森林覆盖变化底稿",
    "question": "研究森林覆盖变化时，如何从样地追溯到覆盖度，哪些记录不能直接比较？",
    "queries": [
      "林学 AND 森林覆盖变化",
      "森林覆盖变化 AND 覆盖度"
    ],
    "method": "以相同林地定义核实地面记录和影像分类的对应关系。",
    "risk": "林冠覆盖和森林面积含义不同，核对分类阈值变化。",
    "layout": "以样地为索引，单列覆盖度和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "样地来源记录",
      "森林覆盖变化工作表",
      "覆盖度复核说明"
    ],
    "templateVariables": [
      "样地",
      "林型",
      "测年",
      "面积",
      "影像版本",
      "覆盖度"
    ],
    "scenarios": [
      {
        "topic": "整理森林覆盖变化的证据",
        "procedure": "以相同林地定义核实地面记录和影像分类的对应关系。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "林冠覆盖和森林面积含义不同，核对分类阈值变化。"
      }
    ],
    "checks": [
      "样地与林型能否定位到同一份原始材料？",
      "调整测年的口径后，覆盖度的解释是否仍然成立？"
    ],
    "example": "抽取一条样地记录，沿“样地 → 林型 → 测年 → 面积 → 影像版本 → 覆盖度”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "USGS Landsat 比例因子",
        "url": "https://www.usgs.gov/faqs/how-do-i-use-a-scale-factor-landsat-level-2-science-products",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "GBIF 数据质量建议",
        "url": "https://techdocs.gbif.org/en/data-publishing/data-quality-recommendations",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 林学 · 森林覆盖变化\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理森林覆盖变化底稿\n\n以相同林地定义核实地面记录和影像分类的对应关系。用[空白表格](assets/worksheet.csv)记录样地、林型、测年、面积、影像版本、覆盖度。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究森林覆盖变化时，如何从样地追溯到覆盖度，哪些记录不能直接比较？ 抽取一条样地记录，沿“样地 → 林型 → 测年 → 面积 → 影像版本 → 覆盖度”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n林冠覆盖和森林面积含义不同，核对分类阈值变化。以样地为索引，单列覆盖度和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "水产学": {
    "aliases": [
      "渔业"
    ],
    "discipline": "水产学",
    "skill": "paper-fisheries",
    "focus": "渔业资源与产量统计",
    "fields": [
      "水域",
      "年度",
      "种类",
      "捕捞或养殖",
      "产量",
      "统计努力"
    ],
    "deliverable": "渔业资源与产量统计底稿",
    "question": "研究渔业资源与产量统计时，如何从水域追溯到统计努力，哪些记录不能直接比较？",
    "queries": [
      "水产学 AND 渔业资源与产量统计",
      "渔业资源与产量统计 AND 统计努力"
    ],
    "method": "分开统计养殖和捕捞产量，标明调查强度与统计区域。",
    "risk": "捕捞量受投入变化影响，不能单凭产量推断资源丰度。",
    "layout": "以水域为索引，单列统计努力和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "水域来源记录",
      "渔业资源与产量统计工作表",
      "统计努力复核说明"
    ],
    "templateVariables": [
      "水域",
      "年度",
      "种类",
      "捕捞或养殖",
      "产量",
      "统计努力"
    ],
    "scenarios": [
      {
        "topic": "整理渔业资源与产量统计的证据",
        "procedure": "分开统计养殖和捕捞产量，标明调查强度与统计区域。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "捕捞量受投入变化影响，不能单凭产量推断资源丰度。"
      }
    ],
    "checks": [
      "水域与年度能否定位到同一份原始材料？",
      "调整种类的口径后，统计努力的解释是否仍然成立？"
    ],
    "example": "抽取一条水域记录，沿“水域 → 年度 → 种类 → 捕捞或养殖 → 产量 → 统计努力”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "GBIF 数据质量建议",
        "url": "https://techdocs.gbif.org/en/data-publishing/data-quality-recommendations",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "国家统计局 · 分省年度数据查询答复",
        "url": "https://www.stats.gov.cn/hd/lyzx/zxgk/202405/t20240524_1953670.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 水产学 · 渔业资源与产量统计\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理渔业资源与产量统计底稿\n\n分开统计养殖和捕捞产量，标明调查强度与统计区域。用[空白表格](assets/worksheet.csv)记录水域、年度、种类、捕捞或养殖、产量、统计努力。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究渔业资源与产量统计时，如何从水域追溯到统计努力，哪些记录不能直接比较？ 抽取一条水域记录，沿“水域 → 年度 → 种类 → 捕捞或养殖 → 产量 → 统计努力”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n捕捞量受投入变化影响，不能单凭产量推断资源丰度。以水域为索引，单列统计努力和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "草学": {
    "aliases": [
      "草地科学"
    ],
    "discipline": "草学",
    "skill": "paper-grassland",
    "focus": "草地季节变化",
    "fields": [
      "样方",
      "面积",
      "植被类型",
      "月份",
      "覆盖度",
      "降水"
    ],
    "deliverable": "草地季节变化底稿",
    "question": "研究草地季节变化时，如何从样方追溯到降水，哪些记录不能直接比较？",
    "queries": [
      "草学 AND 草地季节变化",
      "草地季节变化 AND 降水"
    ],
    "method": "按同一物候期比较样方与遥感记录，明确草地分类界限。",
    "risk": "将降水异常年份单独比较，防止短期波动被当成长趋势。",
    "layout": "以样方为索引，单列降水和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "样方来源记录",
      "草地季节变化工作表",
      "降水复核说明"
    ],
    "templateVariables": [
      "样方",
      "面积",
      "植被类型",
      "月份",
      "覆盖度",
      "降水"
    ],
    "scenarios": [
      {
        "topic": "整理草地季节变化的证据",
        "procedure": "按同一物候期比较样方与遥感记录，明确草地分类界限。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "将降水异常年份单独比较，防止短期波动被当成长趋势。"
      }
    ],
    "checks": [
      "样方与面积能否定位到同一份原始材料？",
      "调整植被类型的口径后，降水的解释是否仍然成立？"
    ],
    "example": "抽取一条样方记录，沿“样方 → 面积 → 植被类型 → 月份 → 覆盖度 → 降水”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "USGS Landsat 比例因子",
        "url": "https://www.usgs.gov/faqs/how-do-i-use-a-scale-factor-landsat-level-2-science-products",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "Copernicus ERA5 逐时再分析",
        "url": "https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-timeseries",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 草学 · 草地季节变化\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理草地季节变化底稿\n\n按同一物候期比较样方与遥感记录，明确草地分类界限。用[空白表格](assets/worksheet.csv)记录样方、面积、植被类型、月份、覆盖度、降水。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究草地季节变化时，如何从样方追溯到降水，哪些记录不能直接比较？ 抽取一条样方记录，沿“样方 → 面积 → 植被类型 → 月份 → 覆盖度 → 降水”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n将降水异常年份单独比较，防止短期波动被当成长趋势。以样方为索引，单列降水和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "公共卫生": {
    "aliases": [
      "预防医学研究"
    ],
    "discipline": "公共卫生",
    "skill": "paper-public-health",
    "focus": "人群健康指标比较",
    "fields": [
      "人群",
      "年份",
      "年龄组",
      "事件数",
      "人口分母",
      "标准人口"
    ],
    "deliverable": "人群健康指标比较底稿",
    "question": "研究人群健康指标比较时，如何从人群追溯到标准人口，哪些记录不能直接比较？",
    "queries": [
      "公共卫生 AND 人群健康指标比较",
      "人群健康指标比较 AND 标准人口"
    ],
    "method": "区分发生比例和人时发生率，跨地区先比较年龄构成。",
    "risk": "年龄结构不同需说明标准化方法，不能用汇总数据推断个体因果。",
    "layout": "以人群为索引，单列标准人口和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "人群来源记录",
      "人群健康指标比较工作表",
      "标准人口复核说明"
    ],
    "templateVariables": [
      "人群",
      "年份",
      "年龄组",
      "事件数",
      "人口分母",
      "标准人口"
    ],
    "scenarios": [
      {
        "topic": "整理人群健康指标比较的证据",
        "procedure": "区分发生比例和人时发生率，跨地区先比较年龄构成。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "年龄结构不同需说明标准化方法，不能用汇总数据推断个体因果。"
      }
    ],
    "checks": [
      "人群与年份能否定位到同一份原始材料？",
      "调整年龄组的口径后，标准人口的解释是否仍然成立？"
    ],
    "example": "抽取一条人群记录，沿“人群 → 年份 → 年龄组 → 事件数 → 人口分母 → 标准人口”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "WHO 世界卫生统计",
        "url": "https://www.who.int/data/gho/data/themes/topics/topic-details/GHO/world-health-statistics",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "STROBE · 观察性研究分设计清单",
        "url": "https://www.strobe-statement.org/checklists/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 公共卫生 · 人群健康指标比较\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理人群健康指标比较底稿\n\n区分发生比例和人时发生率，跨地区先比较年龄构成。用[空白表格](assets/worksheet.csv)记录人群、年份、年龄组、事件数、人口分母、标准人口。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究人群健康指标比较时，如何从人群追溯到标准人口，哪些记录不能直接比较？ 抽取一条人群记录，沿“人群 → 年份 → 年龄组 → 事件数 → 人口分母 → 标准人口”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n年龄结构不同需说明标准化方法，不能用汇总数据推断个体因果。以人群为索引，单列标准人口和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "药学": {
    "aliases": [
      "药学综述"
    ],
    "discipline": "药学",
    "skill": "paper-pharmacy",
    "focus": "药学公开证据分级",
    "fields": [
      "研究编号",
      "研究设计",
      "目标人群",
      "对照",
      "结局",
      "证据局限"
    ],
    "deliverable": "药学公开证据分级底稿",
    "question": "研究药学公开证据分级时，如何从研究编号追溯到证据局限，哪些记录不能直接比较？",
    "queries": [
      "药学 AND 药学公开证据分级",
      "药学公开证据分级 AND 证据局限"
    ],
    "method": "按研究设计和目标人群分层整理公开文献，核对预设结局与实际报告。",
    "risk": "区分替代指标与患者重要结局，不将文献摘要转为个体用药建议。",
    "layout": "以研究编号为索引，单列证据局限和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "研究编号来源记录",
      "药学公开证据分级工作表",
      "证据局限复核说明"
    ],
    "templateVariables": [
      "研究编号",
      "研究设计",
      "目标人群",
      "对照",
      "结局",
      "证据局限"
    ],
    "scenarios": [
      {
        "topic": "整理药学公开证据分级的证据",
        "procedure": "按研究设计和目标人群分层整理公开文献，核对预设结局与实际报告。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "区分替代指标与患者重要结局，不将文献摘要转为个体用药建议。"
      }
    ],
    "checks": [
      "研究编号与研究设计能否定位到同一份原始材料？",
      "调整目标人群的口径后，证据局限的解释是否仍然成立？"
    ],
    "example": "抽取一条研究编号记录，沿“研究编号 → 研究设计 → 目标人群 → 对照 → 结局 → 证据局限”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "ICH E9(R1) 估计目标与敏感性分析",
        "url": "https://ich.org/guidelines/e9-r1/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "PRISMA 2020 · 文献筛选流程图",
        "url": "https://www.prisma-statement.org/prisma-2020-flow-diagram",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 药学 · 药学公开证据分级\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理药学公开证据分级底稿\n\n按研究设计和目标人群分层整理公开文献，核对预设结局与实际报告。用[空白表格](assets/worksheet.csv)记录研究编号、研究设计、目标人群、对照、结局、证据局限。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究药学公开证据分级时，如何从研究编号追溯到证据局限，哪些记录不能直接比较？ 抽取一条研究编号记录，沿“研究编号 → 研究设计 → 目标人群 → 对照 → 结局 → 证据局限”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n区分替代指标与患者重要结局，不将文献摘要转为个体用药建议。以研究编号为索引，单列证据局限和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "中医学": {
    "aliases": [
      "中医"
    ],
    "discipline": "中医学",
    "skill": "paper-traditional-medicine",
    "focus": "中医文献版本与证据",
    "fields": [
      "文献名",
      "版本",
      "篇章",
      "术语",
      "现代研究",
      "适用范围"
    ],
    "deliverable": "中医文献版本与证据底稿",
    "question": "研究中医文献版本与证据时，如何从文献名追溯到适用范围，哪些记录不能直接比较？",
    "queries": [
      "中医学 AND 中医文献版本与证据",
      "中医文献版本与证据 AND 适用范围"
    ],
    "method": "建立古籍术语与原文位置索引，现代研究另按设计与结局整理。",
    "risk": "历史记载不能直接证明现代疗效，避免强制映射不同诊断体系。",
    "layout": "以文献名为索引，单列适用范围和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "文献名来源记录",
      "中医文献版本与证据工作表",
      "适用范围复核说明"
    ],
    "templateVariables": [
      "文献名",
      "版本",
      "篇章",
      "术语",
      "现代研究",
      "适用范围"
    ],
    "scenarios": [
      {
        "topic": "整理中医文献版本与证据的证据",
        "procedure": "建立古籍术语与原文位置索引，现代研究另按设计与结局整理。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "历史记载不能直接证明现代疗效，避免强制映射不同诊断体系。"
      }
    ],
    "checks": [
      "文献名与版本能否定位到同一份原始材料？",
      "调整篇章的口径后，适用范围的解释是否仍然成立？"
    ],
    "example": "抽取一条文献名记录，沿“文献名 → 版本 → 篇章 → 术语 → 现代研究 → 适用范围”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "中国哲学书电子化计划",
        "url": "https://ctext.org/all-texts/zhs",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "PRISMA 2020 · 文献筛选流程图",
        "url": "https://www.prisma-statement.org/prisma-2020-flow-diagram",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 中医学 · 中医文献版本与证据\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理中医文献版本与证据底稿\n\n建立古籍术语与原文位置索引，现代研究另按设计与结局整理。用[空白表格](assets/worksheet.csv)记录文献名、版本、篇章、术语、现代研究、适用范围。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究中医文献版本与证据时，如何从文献名追溯到适用范围，哪些记录不能直接比较？ 抽取一条文献名记录，沿“文献名 → 版本 → 篇章 → 术语 → 现代研究 → 适用范围”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n历史记载不能直接证明现代疗效，避免强制映射不同诊断体系。以文献名为索引，单列适用范围和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "口腔医学": {
    "aliases": [
      "口腔"
    ],
    "discipline": "口腔医学",
    "skill": "paper-dentistry",
    "focus": "口腔观察资料分母",
    "fields": [
      "匿名研究编号",
      "受试人数",
      "牙位数",
      "观测单位",
      "结局",
      "时间点"
    ],
    "deliverable": "口腔观察资料分母底稿",
    "question": "研究口腔观察资料分母时，如何从匿名研究编号追溯到时间点，哪些记录不能直接比较？",
    "queries": [
      "口腔医学 AND 口腔观察资料分母",
      "口腔观察资料分母 AND 时间点"
    ],
    "method": "从公开研究分别提取人数、牙数与牙面数，明确结局统计单位。",
    "risk": "同一人的多颗牙不能视作完全独立的受试者。",
    "layout": "以匿名研究编号为索引，单列时间点和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "匿名研究编号来源记录",
      "口腔观察资料分母工作表",
      "时间点复核说明"
    ],
    "templateVariables": [
      "匿名研究编号",
      "受试人数",
      "牙位数",
      "观测单位",
      "结局",
      "时间点"
    ],
    "scenarios": [
      {
        "topic": "整理口腔观察资料分母的证据",
        "procedure": "从公开研究分别提取人数、牙数与牙面数，明确结局统计单位。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "同一人的多颗牙不能视作完全独立的受试者。"
      }
    ],
    "checks": [
      "匿名研究编号与受试人数能否定位到同一份原始材料？",
      "调整牙位数的口径后，时间点的解释是否仍然成立？"
    ],
    "example": "抽取一条匿名研究编号记录，沿“匿名研究编号 → 受试人数 → 牙位数 → 观测单位 → 结局 → 时间点”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "STROBE · 观察性研究分设计清单",
        "url": "https://www.strobe-statement.org/checklists/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "ICH E9(R1) 估计目标与敏感性分析",
        "url": "https://ich.org/guidelines/e9-r1/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 口腔医学 · 口腔观察资料分母\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理口腔观察资料分母底稿\n\n从公开研究分别提取人数、牙数与牙面数，明确结局统计单位。用[空白表格](assets/worksheet.csv)记录匿名研究编号、受试人数、牙位数、观测单位、结局、时间点。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究口腔观察资料分母时，如何从匿名研究编号追溯到时间点，哪些记录不能直接比较？ 抽取一条匿名研究编号记录，沿“匿名研究编号 → 受试人数 → 牙位数 → 观测单位 → 结局 → 时间点”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n同一人的多颗牙不能视作完全独立的受试者。以匿名研究编号为索引，单列时间点和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "基础医学": {
    "aliases": [
      "医学基础"
    ],
    "discipline": "基础医学",
    "skill": "paper-basic-medicine",
    "focus": "医学机制文献证据链",
    "fields": [
      "文献",
      "研究对象",
      "结局层级",
      "证据类型",
      "直接性",
      "局限"
    ],
    "deliverable": "医学机制文献证据链底稿",
    "question": "研究医学机制文献证据链时，如何从文献追溯到局限，哪些记录不能直接比较？",
    "queries": [
      "基础医学 AND 医学机制文献证据链",
      "医学机制文献证据链 AND 局限"
    ],
    "method": "用公开文献标注机制假说、观察证据和临床证据的层级。",
    "risk": "限制外推范围，研究模型中的相关性不能直接写成临床结论。",
    "layout": "以文献为索引，单列局限和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "文献来源记录",
      "医学机制文献证据链工作表",
      "局限复核说明"
    ],
    "templateVariables": [
      "文献",
      "研究对象",
      "结局层级",
      "证据类型",
      "直接性",
      "局限"
    ],
    "scenarios": [
      {
        "topic": "整理医学机制文献证据链的证据",
        "procedure": "用公开文献标注机制假说、观察证据和临床证据的层级。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "限制外推范围，研究模型中的相关性不能直接写成临床结论。"
      }
    ],
    "checks": [
      "文献与研究对象能否定位到同一份原始材料？",
      "调整结局层级的口径后，局限的解释是否仍然成立？"
    ],
    "example": "抽取一条文献记录，沿“文献 → 研究对象 → 结局层级 → 证据类型 → 直接性 → 局限”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "PRISMA 2020 · 文献筛选流程图",
        "url": "https://www.prisma-statement.org/prisma-2020-flow-diagram",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "STROBE · 观察性研究分设计清单",
        "url": "https://www.strobe-statement.org/checklists/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 基础医学 · 医学机制文献证据链\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理医学机制文献证据链底稿\n\n用公开文献标注机制假说、观察证据和临床证据的层级。用[空白表格](assets/worksheet.csv)记录文献、研究对象、结局层级、证据类型、直接性、局限。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究医学机制文献证据链时，如何从文献追溯到局限，哪些记录不能直接比较？ 抽取一条文献记录，沿“文献 → 研究对象 → 结局层级 → 证据类型 → 直接性 → 局限”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n限制外推范围，研究模型中的相关性不能直接写成临床结论。以文献为索引，单列局限和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "医学技术": {
    "aliases": [
      "医技"
    ],
    "discipline": "医学技术",
    "skill": "paper-medical-technology",
    "focus": "测量方法一致性",
    "fields": [
      "匿名记录",
      "测量方法",
      "参考方法",
      "测量单位",
      "配对差值",
      "测量范围"
    ],
    "deliverable": "测量方法一致性底稿",
    "question": "研究测量方法一致性时，如何从匿名记录追溯到测量范围，哪些记录不能直接比较？",
    "queries": [
      "医学技术 AND 测量方法一致性",
      "测量方法一致性 AND 测量范围"
    ],
    "method": "按来源和时间配对既有测量记录，观察差值随测量水平变化。",
    "risk": "相关系数高不代表两种方法可互换，检查固定偏差。",
    "layout": "以匿名记录为索引，单列测量范围和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "匿名记录来源记录",
      "测量方法一致性工作表",
      "测量范围复核说明"
    ],
    "templateVariables": [
      "匿名记录",
      "测量方法",
      "参考方法",
      "测量单位",
      "配对差值",
      "测量范围"
    ],
    "scenarios": [
      {
        "topic": "整理测量方法一致性的证据",
        "procedure": "按来源和时间配对既有测量记录，观察差值随测量水平变化。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "相关系数高不代表两种方法可互换，检查固定偏差。"
      }
    ],
    "checks": [
      "匿名记录与测量方法能否定位到同一份原始材料？",
      "调整参考方法的口径后，测量范围的解释是否仍然成立？"
    ],
    "example": "抽取一条匿名记录记录，沿“匿名记录 → 测量方法 → 参考方法 → 测量单位 → 配对差值 → 测量范围”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "COSMIN · 结局测量工具的选择",
        "url": "https://www.cosmin.nl/finding-right-tool/select-best-measurement-instrument/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 医学技术 · 测量方法一致性\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理测量方法一致性底稿\n\n按来源和时间配对既有测量记录，观察差值随测量水平变化。用[空白表格](assets/worksheet.csv)记录匿名记录、测量方法、参考方法、测量单位、配对差值、测量范围。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究测量方法一致性时，如何从匿名记录追溯到测量范围，哪些记录不能直接比较？ 抽取一条匿名记录记录，沿“匿名记录 → 测量方法 → 参考方法 → 测量单位 → 配对差值 → 测量范围”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n相关系数高不代表两种方法可互换，检查固定偏差。以匿名记录为索引，单列测量范围和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "哲学": {
    "aliases": [
      "哲学研究"
    ],
    "discipline": "哲学",
    "skill": "paper-philosophy",
    "focus": "概念辨析与论证重构",
    "fields": [
      "原文位置",
      "术语",
      "前提",
      "推理关系",
      "结论",
      "反驳"
    ],
    "deliverable": "概念辨析与论证重构底稿",
    "question": "作者的结论依赖哪条隐含前提？",
    "queries": [
      "哲学 AND 概念辨析与论证重构",
      "argument reconstruction implicit premises"
    ],
    "method": "逐段区分作者原话与解释，补出的隐含前提明确标为研究者重构。",
    "risk": "用最强反例检验命题范围，避免把不同译本的术语当成同义词。",
    "layout": "以原文位置为索引，单列反驳和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "原文与页码",
      "术语对照表",
      "论证图"
    ],
    "templateVariables": [
      "原文位置",
      "术语",
      "前提",
      "推理关系",
      "结论",
      "反驳"
    ],
    "scenarios": [
      {
        "topic": "整理概念辨析与论证重构的证据",
        "procedure": "逐段区分作者原话与解释，补出的隐含前提明确标为研究者重构。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "用最强反例检验命题范围，避免把不同译本的术语当成同义词。"
      },
      {
        "topic": "论证重构",
        "procedure": "按原段落写出前提与结论，逐条撤去重构前提，判断推理是否仍成立。"
      }
    ],
    "checks": [
      "隐含前提是否有文本依据？",
      "反驳针对原主张还是弱化版本？"
    ],
    "example": "从事实陈述直接推出应当如何时，标明需要补出的规范性前提及其争议。",
    "references": [
      {
        "name": "中国哲学书电子化计划",
        "url": "https://ctext.org/all-texts/zhs",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "MIT 实分析与归纳法",
        "url": "https://ocw.mit.edu/courses/18-100a-real-analysis-fall-2020/resources/18100a-lecture-1-multicammp4/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 哲学 · 概念辨析与论证重构\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理概念辨析与论证重构底稿\n\n逐段区分作者原话与解释，补出的隐含前提明确标为研究者重构。用[空白表格](assets/worksheet.csv)记录原文位置、术语、前提、推理关系、结论、反驳。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n作者的结论依赖哪条隐含前提？ 从事实陈述直接推出应当如何时，标明需要补出的规范性前提及其争议。\n\n## 复核\n\n用最强反例检验命题范围，避免把不同译本的术语当成同义词。以原文位置为索引，单列反驳和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "财政学": {
    "aliases": [
      "财政税收"
    ],
    "discipline": "财政学",
    "skill": "paper-fiscal",
    "focus": "预算执行与政策评价",
    "fields": [
      "政府层级",
      "科目版本",
      "年度",
      "预算数",
      "调整数",
      "决算数"
    ],
    "deliverable": "预算执行与政策评价底稿",
    "question": "研究预算执行与政策评价时，如何从政府层级追溯到决算数，哪些记录不能直接比较？",
    "queries": [
      "财政学 AND 预算执行与政策评价",
      "预算执行与政策评价 AND 决算数"
    ],
    "method": "核实预算层级和科目调整，分别按年初及调整预算计算执行率。",
    "risk": "决算和预算口径不一致时列桥接表，执行率不能直接代表政策效果。",
    "layout": "以政府层级为索引，单列决算数和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "政府层级来源记录",
      "预算执行与政策评价工作表",
      "决算数复核说明"
    ],
    "templateVariables": [
      "政府层级",
      "科目版本",
      "年度",
      "预算数",
      "调整数",
      "决算数"
    ],
    "scenarios": [
      {
        "topic": "整理预算执行与政策评价的证据",
        "procedure": "核实预算层级和科目调整，分别按年初及调整预算计算执行率。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "决算和预算口径不一致时列桥接表，执行率不能直接代表政策效果。"
      }
    ],
    "checks": [
      "政府层级与科目版本能否定位到同一份原始材料？",
      "调整年度的口径后，决算数的解释是否仍然成立？"
    ],
    "example": "抽取一条政府层级记录，沿“政府层级 → 科目版本 → 年度 → 预算数 → 调整数 → 决算数”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "国家统计局 · 分省年度数据查询答复",
        "url": "https://www.stats.gov.cn/hd/lyzx/zxgk/202405/t20240524_1953670.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "世界银行 成果衡量与影响评估",
        "url": "https://blogs.worldbank.org/zh/opendata/finding-the-signal-in-the-score--how-the-world-bank-group-is-ali",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 财政学 · 预算执行与政策评价\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理预算执行与政策评价底稿\n\n核实预算层级和科目调整，分别按年初及调整预算计算执行率。用[空白表格](assets/worksheet.csv)记录政府层级、科目版本、年度、预算数、调整数、决算数。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究预算执行与政策评价时，如何从政府层级追溯到决算数，哪些记录不能直接比较？ 抽取一条政府层级记录，沿“政府层级 → 科目版本 → 年度 → 预算数 → 调整数 → 决算数”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n决算和预算口径不一致时列桥接表，执行率不能直接代表政策效果。以政府层级为索引，单列决算数和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "政治学": {
    "aliases": [
      "国际关系"
    ],
    "discipline": "政治学",
    "skill": "paper-politics",
    "focus": "制度与公共政策比较",
    "fields": [
      "法域",
      "机构",
      "制度文本",
      "生效日期",
      "执行证据",
      "比较维度"
    ],
    "deliverable": "制度与公共政策比较底稿",
    "question": "研究制度与公共政策比较时，如何从法域追溯到比较维度，哪些记录不能直接比较？",
    "queries": [
      "政治学 AND 制度与公共政策比较",
      "制度与公共政策比较 AND 比较维度"
    ],
    "method": "按共同问题选取案例，分别比较正式条文、执行机制和观察结果。",
    "risk": "区分条约签署与生效，不能仅凭文本相似推断政策效果相同。",
    "layout": "以法域为索引，单列比较维度和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "法域来源记录",
      "制度与公共政策比较工作表",
      "比较维度复核说明"
    ],
    "templateVariables": [
      "法域",
      "机构",
      "制度文本",
      "生效日期",
      "执行证据",
      "比较维度"
    ],
    "scenarios": [
      {
        "topic": "整理制度与公共政策比较的证据",
        "procedure": "按共同问题选取案例，分别比较正式条文、执行机制和观察结果。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "区分条约签署与生效，不能仅凭文本相似推断政策效果相同。"
      }
    ],
    "checks": [
      "法域与机构能否定位到同一份原始材料？",
      "调整制度文本的口径后，比较维度的解释是否仍然成立？"
    ],
    "example": "抽取一条法域记录，沿“法域 → 机构 → 制度文本 → 生效日期 → 执行证据 → 比较维度”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "联合国条约集",
        "url": "https://treaties.un.org/pages/Overview.aspx?path=overview%2Foverview%2Fpage1_fr.xml",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "徐汇区重大行政决策公开专栏",
        "url": "https://www.xuhui.gov.cn/xxgk/portal/zdxzjc/titleList?menuCode=zdxzjcml2025&subject=5&year=2025",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 政治学 · 制度与公共政策比较\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理制度与公共政策比较底稿\n\n按共同问题选取案例，分别比较正式条文、执行机制和观察结果。用[空白表格](assets/worksheet.csv)记录法域、机构、制度文本、生效日期、执行证据、比较维度。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究制度与公共政策比较时，如何从法域追溯到比较维度，哪些记录不能直接比较？ 抽取一条法域记录，沿“法域 → 机构 → 制度文本 → 生效日期 → 执行证据 → 比较维度”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n区分条约签署与生效，不能仅凭文本相似推断政策效果相同。以法域为索引，单列比较维度和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "社会学": {
    "aliases": [
      "社会调查"
    ],
    "discipline": "社会学",
    "skill": "paper-sociology",
    "focus": "人口结构与社会分层",
    "fields": [
      "调查轮次",
      "抽样单元",
      "人口口径",
      "组别",
      "权重",
      "结果变量"
    ],
    "deliverable": "人口结构与社会分层底稿",
    "question": "受访者对同一制度为何有不同体验？",
    "queries": [
      "社会学 AND 人口结构与社会分层",
      "qualitative negative case analysis interviews"
    ],
    "method": "建立调查轮次间变量对照表，先比较样本结构再解释群体差异。",
    "risk": "户籍与常住人口范围不同，跨年比较要注明流动人口定义。",
    "layout": "以调查轮次为索引，单列结果变量和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "知情同意范围说明",
      "匿名摘录与行号",
      "编码修订日志"
    ],
    "templateVariables": [
      "调查轮次",
      "抽样单元",
      "人口口径",
      "组别",
      "权重",
      "结果变量"
    ],
    "scenarios": [
      {
        "topic": "整理人口结构与社会分层的证据",
        "procedure": "建立调查轮次间变量对照表，先比较样本结构再解释群体差异。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "户籍与常住人口范围不同，跨年比较要注明流动人口定义。"
      },
      {
        "topic": "访谈分析",
        "procedure": "先做匿名个案时间线，再跨个案比较资源条件、行动和结果，单列反例。"
      }
    ],
    "checks": [
      "是否遗漏不符合主题的材料？",
      "引用片段是否可能暴露身份？"
    ],
    "example": "两人都提到等待，分别核实是流程延迟还是信息不足，保留不确定编码。",
    "references": [
      {
        "name": "国家统计局 第七次人口普查公报",
        "url": "https://www.stats.gov.cn/xxgk/sjfb/zxfb2020/202105/t20210511_1817197.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "AAPOR / WAPOR · 比较调查质量工作组报告",
        "url": "https://aapor.org/wp-content/uploads/2022/11/AAPOR-WAPOR-Task-Force-Report-on-Quality-in-Comparative-Surveys_Full-Report.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 社会学 · 人口结构与社会分层\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理人口结构与社会分层底稿\n\n建立调查轮次间变量对照表，先比较样本结构再解释群体差异。用[空白表格](assets/worksheet.csv)记录调查轮次、抽样单元、人口口径、组别、权重、结果变量。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n受访者对同一制度为何有不同体验？ 两人都提到等待，分别核实是流程延迟还是信息不足，保留不确定编码。\n\n## 复核\n\n户籍与常住人口范围不同，跨年比较要注明流动人口定义。以调查轮次为索引，单列结果变量和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "民族学": {
    "aliases": [
      "人类学"
    ],
    "discipline": "民族学",
    "skill": "paper-ethnology",
    "focus": "地方文化与田野记录",
    "fields": [
      "匿名参与者",
      "场域",
      "记录方式",
      "授权边界",
      "原话定位",
      "研究者反思"
    ],
    "deliverable": "地方文化与田野记录底稿",
    "question": "研究地方文化与田野记录时，如何从匿名参与者追溯到研究者反思，哪些记录不能直接比较？",
    "queries": [
      "民族学 AND 地方文化与田野记录",
      "地方文化与田野记录 AND 研究者反思"
    ],
    "method": "区分参与观察、口述材料与官方名录，注明研究者身份和翻译过程。",
    "risk": "对外展示前检查授权，不能从个别讲述推断整个群体。",
    "layout": "以匿名参与者为索引，单列研究者反思和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "匿名参与者来源记录",
      "地方文化与田野记录工作表",
      "研究者反思复核说明"
    ],
    "templateVariables": [
      "匿名参与者",
      "场域",
      "记录方式",
      "授权边界",
      "原话定位",
      "研究者反思"
    ],
    "scenarios": [
      {
        "topic": "整理地方文化与田野记录的证据",
        "procedure": "区分参与观察、口述材料与官方名录，注明研究者身份和翻译过程。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "对外展示前检查授权，不能从个别讲述推断整个群体。"
      }
    ],
    "checks": [
      "匿名参与者与场域能否定位到同一份原始材料？",
      "调整记录方式的口径后，研究者反思的解释是否仍然成立？"
    ],
    "example": "抽取一条匿名参与者记录，沿“匿名参与者 → 场域 → 记录方式 → 授权边界 → 原话定位 → 研究者反思”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "UNESCO 中国非遗名录",
        "url": "https://ich.unesco.org/en/state/china-CN",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "EQUATOR · COREQ 访谈与焦点小组报告清单",
        "url": "https://www.equator-network.org/reporting-guidelines/coreq/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 民族学 · 地方文化与田野记录\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理地方文化与田野记录底稿\n\n区分参与观察、口述材料与官方名录，注明研究者身份和翻译过程。用[空白表格](assets/worksheet.csv)记录匿名参与者、场域、记录方式、授权边界、原话定位、研究者反思。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究地方文化与田野记录时，如何从匿名参与者追溯到研究者反思，哪些记录不能直接比较？ 抽取一条匿名参与者记录，沿“匿名参与者 → 场域 → 记录方式 → 授权边界 → 原话定位 → 研究者反思”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n对外展示前检查授权，不能从个别讲述推断整个群体。以匿名参与者为索引，单列研究者反思和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "马克思主义理论": {
    "aliases": [
      "思想政治教育"
    ],
    "discipline": "马克思主义理论",
    "skill": "paper-political-theory",
    "focus": "理论文本与历史语境",
    "fields": [
      "文本",
      "版本",
      "写作时间",
      "核心范畴",
      "原文页码",
      "解释分歧"
    ],
    "deliverable": "理论文本与历史语境底稿",
    "question": "研究理论文本与历史语境时，如何从文本追溯到解释分歧，哪些记录不能直接比较？",
    "queries": [
      "马克思主义理论 AND 理论文本与历史语境",
      "理论文本与历史语境 AND 解释分歧"
    ],
    "method": "回到文本成文时期核对概念变化，区分原著、译注和后续研究。",
    "risk": "比较不同版本段落上下文，避免以断句替代完整论证。",
    "layout": "以文本为索引，单列解释分歧和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "文本来源记录",
      "理论文本与历史语境工作表",
      "解释分歧复核说明"
    ],
    "templateVariables": [
      "文本",
      "版本",
      "写作时间",
      "核心范畴",
      "原文页码",
      "解释分歧"
    ],
    "scenarios": [
      {
        "topic": "整理理论文本与历史语境的证据",
        "procedure": "回到文本成文时期核对概念变化，区分原著、译注和后续研究。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "比较不同版本段落上下文，避免以断句替代完整论证。"
      }
    ],
    "checks": [
      "文本与版本能否定位到同一份原始材料？",
      "调整写作时间的口径后，解释分歧的解释是否仍然成立？"
    ],
    "example": "抽取一条文本记录，沿“文本 → 版本 → 写作时间 → 核心范畴 → 原文页码 → 解释分歧”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "TEI P5 校勘记",
        "url": "https://tei-c.org/Vault/P5/4.11.0/doc/tei-p5-doc/en/html/TC.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "美国国会图书馆 历史照片解读",
        "url": "https://blogs.loc.gov/teachers/2026/08/exploring-korean-folk-traditions-through-a-hundred-year-old-photograph/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 马克思主义理论 · 理论文本与历史语境\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理理论文本与历史语境底稿\n\n回到文本成文时期核对概念变化，区分原著、译注和后续研究。用[空白表格](assets/worksheet.csv)记录文本、版本、写作时间、核心范畴、原文页码、解释分歧。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究理论文本与历史语境时，如何从文本追溯到解释分歧，哪些记录不能直接比较？ 抽取一条文本记录，沿“文本 → 版本 → 写作时间 → 核心范畴 → 原文页码 → 解释分歧”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n比较不同版本段落上下文，避免以断句替代完整论证。以文本为索引，单列解释分歧和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "公安学": {
    "aliases": [
      "治安管理研究"
    ],
    "discipline": "公安学",
    "skill": "paper-public-administration-safety",
    "focus": "公共事务与统计法治",
    "fields": [
      "地区",
      "制度版本",
      "统计年",
      "服务事项",
      "公开数据",
      "人口基数"
    ],
    "deliverable": "公共事务与统计法治底稿",
    "question": "研究公共事务与统计法治时，如何从地区追溯到人口基数，哪些记录不能直接比较？",
    "queries": [
      "公安学 AND 公共事务与统计法治",
      "公共事务与统计法治 AND 人口基数"
    ],
    "method": "在公开汇总层面比较公共事务制度与服务覆盖，按年份核对责任范围。",
    "risk": "事件数和受理量不能混同，个案信息须匿名处理。",
    "layout": "以地区为索引，单列人口基数和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "地区来源记录",
      "公共事务与统计法治工作表",
      "人口基数复核说明"
    ],
    "templateVariables": [
      "地区",
      "制度版本",
      "统计年",
      "服务事项",
      "公开数据",
      "人口基数"
    ],
    "scenarios": [
      {
        "topic": "整理公共事务与统计法治的证据",
        "procedure": "在公开汇总层面比较公共事务制度与服务覆盖，按年份核对责任范围。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "事件数和受理量不能混同，个案信息须匿名处理。"
      }
    ],
    "checks": [
      "地区与制度版本能否定位到同一份原始材料？",
      "调整统计年的口径后，人口基数的解释是否仍然成立？"
    ],
    "example": "抽取一条地区记录，沿“地区 → 制度版本 → 统计年 → 服务事项 → 公开数据 → 人口基数”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "联合国毒品和犯罪问题办公室 · ICCS 2015",
        "url": "https://www.unodc.org/documents/data-and-analysis/statistics/crime/ICCS/ICCS_2015_web.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "国家统计局 第七次人口普查公报",
        "url": "https://www.stats.gov.cn/xxgk/sjfb/zxfb2020/202105/t20210511_1817197.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 公安学 · 公共事务与统计法治\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理公共事务与统计法治底稿\n\n在公开汇总层面比较公共事务制度与服务覆盖，按年份核对责任范围。用[空白表格](assets/worksheet.csv)记录地区、制度版本、统计年、服务事项、公开数据、人口基数。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究公共事务与统计法治时，如何从地区追溯到人口基数，哪些记录不能直接比较？ 抽取一条地区记录，沿“地区 → 制度版本 → 统计年 → 服务事项 → 公开数据 → 人口基数”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n事件数和受理量不能混同，个案信息须匿名处理。以地区为索引，单列人口基数和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "体育学": {
    "aliases": [
      "运动科学"
    ],
    "discipline": "体育学",
    "skill": "paper-sport",
    "focus": "运动参与与调查指标",
    "fields": [
      "人群",
      "活动类型",
      "强度口径",
      "频次",
      "时长",
      "记录方式"
    ],
    "deliverable": "运动参与与调查指标底稿",
    "question": "研究运动参与与调查指标时，如何从人群追溯到记录方式，哪些记录不能直接比较？",
    "queries": [
      "体育学 AND 运动参与与调查指标",
      "运动参与与调查指标 AND 记录方式"
    ],
    "method": "对照年龄分组和活动强度定义，分别报告自述与设备记录。",
    "risk": "区分活动参与频率和累计时长，缺少佩戴时间不记作静坐。",
    "layout": "以人群为索引，单列记录方式和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "人群来源记录",
      "运动参与与调查指标工作表",
      "记录方式复核说明"
    ],
    "templateVariables": [
      "人群",
      "活动类型",
      "强度口径",
      "频次",
      "时长",
      "记录方式"
    ],
    "scenarios": [
      {
        "topic": "整理运动参与与调查指标的证据",
        "procedure": "对照年龄分组和活动强度定义，分别报告自述与设备记录。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "区分活动参与频率和累计时长，缺少佩戴时间不记作静坐。"
      }
    ],
    "checks": [
      "人群与活动类型能否定位到同一份原始材料？",
      "调整强度口径的口径后，记录方式的解释是否仍然成立？"
    ],
    "example": "抽取一条人群记录，沿“人群 → 活动类型 → 强度口径 → 频次 → 时长 → 记录方式”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "世界卫生组织 身体活动",
        "url": "https://www.who.int/zh/news-room/fact-sheets/detail/physical-activity",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "AAPOR / WAPOR · 比较调查质量工作组报告",
        "url": "https://aapor.org/wp-content/uploads/2022/11/AAPOR-WAPOR-Task-Force-Report-on-Quality-in-Comparative-Surveys_Full-Report.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 体育学 · 运动参与与调查指标\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理运动参与与调查指标底稿\n\n对照年龄分组和活动强度定义，分别报告自述与设备记录。用[空白表格](assets/worksheet.csv)记录人群、活动类型、强度口径、频次、时长、记录方式。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究运动参与与调查指标时，如何从人群追溯到记录方式，哪些记录不能直接比较？ 抽取一条人群记录，沿“人群 → 活动类型 → 强度口径 → 频次 → 时长 → 记录方式”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n区分活动参与频率和累计时长，缺少佩戴时间不记作静坐。以人群为索引，单列记录方式和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "中国语言文学": {
    "aliases": [
      "中文"
    ],
    "discipline": "中国语言文学",
    "skill": "paper-chinese-literature",
    "focus": "文学细读与版本校勘",
    "fields": [
      "作品",
      "底本",
      "篇章页码",
      "异文",
      "叙述视角",
      "解释依据"
    ],
    "deliverable": "文学细读与版本校勘底稿",
    "question": "研究文学细读与版本校勘时，如何从作品追溯到解释依据，哪些记录不能直接比较？",
    "queries": [
      "中国语言文学 AND 文学细读与版本校勘",
      "文学细读与版本校勘 AND 解释依据"
    ],
    "method": "从版本说明确定底本，同一段落并列异文和上下文，再解释叙述策略。",
    "risk": "把叙述者、人物与作者区分开，补一段与主解释冲突的文本。",
    "layout": "以作品为索引，单列解释依据和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "作品来源记录",
      "文学细读与版本校勘工作表",
      "解释依据复核说明"
    ],
    "templateVariables": [
      "作品",
      "底本",
      "篇章页码",
      "异文",
      "叙述视角",
      "解释依据"
    ],
    "scenarios": [
      {
        "topic": "整理文学细读与版本校勘的证据",
        "procedure": "从版本说明确定底本，同一段落并列异文和上下文，再解释叙述策略。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "把叙述者、人物与作者区分开，补一段与主解释冲突的文本。"
      }
    ],
    "checks": [
      "作品与底本能否定位到同一份原始材料？",
      "调整篇章页码的口径后，解释依据的解释是否仍然成立？"
    ],
    "example": "抽取一条作品记录，沿“作品 → 底本 → 篇章页码 → 异文 → 叙述视角 → 解释依据”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "中国哲学书电子化计划",
        "url": "https://ctext.org/all-texts/zhs",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "TEI P5 校勘记",
        "url": "https://tei-c.org/Vault/P5/4.11.0/doc/tei-p5-doc/en/html/TC.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 中国语言文学 · 文学细读与版本校勘\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理文学细读与版本校勘底稿\n\n从版本说明确定底本，同一段落并列异文和上下文，再解释叙述策略。用[空白表格](assets/worksheet.csv)记录作品、底本、篇章页码、异文、叙述视角、解释依据。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究文学细读与版本校勘时，如何从作品追溯到解释依据，哪些记录不能直接比较？ 抽取一条作品记录，沿“作品 → 底本 → 篇章页码 → 异文 → 叙述视角 → 解释依据”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n把叙述者、人物与作者区分开，补一段与主解释冲突的文本。以作品为索引，单列解释依据和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "外国语言文学": {
    "aliases": [
      "外语"
    ],
    "discipline": "外国语言文学",
    "skill": "paper-foreign-literature",
    "focus": "跨语言文本比较",
    "fields": [
      "语种",
      "原作版本",
      "段落编号",
      "译本",
      "语境",
      "差异类别"
    ],
    "deliverable": "跨语言文本比较底稿",
    "question": "研究跨语言文本比较时，如何从语种追溯到差异类别，哪些记录不能直接比较？",
    "queries": [
      "外国语言文学 AND 跨语言文本比较",
      "跨语言文本比较 AND 差异类别"
    ],
    "method": "固定可比文类和语料时期，按语段对齐原文与译文，说明转写规则。",
    "risk": "无法逐句对应时保留合并与省略标记，不能任意删去无对齐片段。",
    "layout": "以语种为索引，单列差异类别和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "语种来源记录",
      "跨语言文本比较工作表",
      "差异类别复核说明"
    ],
    "templateVariables": [
      "语种",
      "原作版本",
      "段落编号",
      "译本",
      "语境",
      "差异类别"
    ],
    "scenarios": [
      {
        "topic": "整理跨语言文本比较的证据",
        "procedure": "固定可比文类和语料时期，按语段对齐原文与译文，说明转写规则。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "无法逐句对应时保留合并与省略标记，不能任意删去无对齐片段。"
      }
    ],
    "checks": [
      "语种与原作版本能否定位到同一份原始材料？",
      "调整段落编号的口径后，差异类别的解释是否仍然成立？"
    ],
    "example": "抽取一条语种记录，沿“语种 → 原作版本 → 段落编号 → 译本 → 语境 → 差异类别”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "TEI P5 校勘记",
        "url": "https://tei-c.org/Vault/P5/4.11.0/doc/tei-p5-doc/en/html/TC.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "欧洲委员会 CEFR 语言框架",
        "url": "https://book.coe.int/en/education-and-modern-languages/11833-pdf-common-european-framework-of-reference-for-languages-learning-teaching-assessment-companion-volume-estonian-version.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 外国语言文学 · 跨语言文本比较\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理跨语言文本比较底稿\n\n固定可比文类和语料时期，按语段对齐原文与译文，说明转写规则。用[空白表格](assets/worksheet.csv)记录语种、原作版本、段落编号、译本、语境、差异类别。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究跨语言文本比较时，如何从语种追溯到差异类别，哪些记录不能直接比较？ 抽取一条语种记录，沿“语种 → 原作版本 → 段落编号 → 译本 → 语境 → 差异类别”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n无法逐句对应时保留合并与省略标记，不能任意删去无对齐片段。以语种为索引，单列差异类别和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "翻译": {
    "aliases": [
      "翻译学"
    ],
    "discipline": "翻译",
    "skill": "paper-translation",
    "focus": "译本对读与翻译实践",
    "fields": [
      "原文单元",
      "目标受众",
      "译文",
      "策略",
      "备选译文",
      "复核理由"
    ],
    "deliverable": "译本对读与翻译实践底稿",
    "question": "称谓变化怎样影响人物关系的呈现？",
    "queries": [
      "翻译 AND 译本对读与翻译实践",
      "parallel corpus translation terms of address"
    ],
    "method": "确定文本功能与读者，整理术语表，再从语义、语用和风格比较备选表达。",
    "risk": "译法差异需回查上下文，不能仅凭词面不同认定误译。",
    "layout": "以原文单元为索引，单列复核理由和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "原文与译本版权页",
      "句段对齐表",
      "分类规则及分歧记录"
    ],
    "templateVariables": [
      "原文单元",
      "目标受众",
      "译文",
      "策略",
      "备选译文",
      "复核理由"
    ],
    "scenarios": [
      {
        "topic": "整理译本对读与翻译实践的证据",
        "procedure": "确定文本功能与读者，整理术语表，再从语义、语用和风格比较备选表达。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "译法差异需回查上下文，不能仅凭词面不同认定误译。"
      },
      {
        "topic": "译本比较",
        "procedure": "按说话者、听者与场合对齐原文和两个译本，分列省译、增译和替换。"
      }
    ],
    "checks": [
      "源文本版次是否一致？",
      "省译判断是否考虑上下文补偿？"
    ],
    "example": "同一称谓在公开与私下场合用法不同，按语境分别比较，避免只统计词频。",
    "references": [
      {
        "name": "TEI P5 校勘记",
        "url": "https://tei-c.org/Vault/P5/4.11.0/doc/tei-p5-doc/en/html/TC.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "欧洲委员会 CEFR 语言框架",
        "url": "https://book.coe.int/en/education-and-modern-languages/11833-pdf-common-european-framework-of-reference-for-languages-learning-teaching-assessment-companion-volume-estonian-version.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 翻译 · 译本对读与翻译实践\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理译本对读与翻译实践底稿\n\n确定文本功能与读者，整理术语表，再从语义、语用和风格比较备选表达。用[空白表格](assets/worksheet.csv)记录原文单元、目标受众、译文、策略、备选译文、复核理由。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n称谓变化怎样影响人物关系的呈现？ 同一称谓在公开与私下场合用法不同，按语境分别比较，避免只统计词频。\n\n## 复核\n\n译法差异需回查上下文，不能仅凭词面不同认定误译。以原文单元为索引，单列复核理由和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "语言学": {
    "aliases": [
      "应用语言学"
    ],
    "discipline": "语言学",
    "skill": "paper-linguistics",
    "focus": "语料抽样与语言现象",
    "fields": [
      "语料来源",
      "文类",
      "总词数",
      "标注单位",
      "命中数",
      "排除理由"
    ],
    "deliverable": "语料抽样与语言现象底稿",
    "question": "研究语料抽样与语言现象时，如何从语料来源追溯到排除理由，哪些记录不能直接比较？",
    "queries": [
      "语言学 AND 语料抽样与语言现象",
      "语料抽样与语言现象 AND 排除理由"
    ],
    "method": "固定分词工具和标注手册，人工复核候选例句，按语料规模归一频率。",
    "risk": "对齐文类与年代，拆开多义词误命中并抽查漏检。",
    "layout": "以语料来源为索引，单列排除理由和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "语料来源来源记录",
      "语料抽样与语言现象工作表",
      "排除理由复核说明"
    ],
    "templateVariables": [
      "语料来源",
      "文类",
      "总词数",
      "标注单位",
      "命中数",
      "排除理由"
    ],
    "scenarios": [
      {
        "topic": "整理语料抽样与语言现象的证据",
        "procedure": "固定分词工具和标注手册，人工复核候选例句，按语料规模归一频率。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "对齐文类与年代，拆开多义词误命中并抽查漏检。"
      }
    ],
    "checks": [
      "语料来源与文类能否定位到同一份原始材料？",
      "调整总词数的口径后，排除理由的解释是否仍然成立？"
    ],
    "example": "抽取一条语料来源记录，沿“语料来源 → 文类 → 总词数 → 标注单位 → 命中数 → 排除理由”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "TEI P5 校勘记",
        "url": "https://tei-c.org/Vault/P5/4.11.0/doc/tei-p5-doc/en/html/TC.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "CRAN · irrCAC 软件包示例",
        "url": "https://cran.r-project.org/web/packages/irrCAC/readme/README.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 语言学 · 语料抽样与语言现象\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理语料抽样与语言现象底稿\n\n固定分词工具和标注手册，人工复核候选例句，按语料规模归一频率。用[空白表格](assets/worksheet.csv)记录语料来源、文类、总词数、标注单位、命中数、排除理由。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究语料抽样与语言现象时，如何从语料来源追溯到排除理由，哪些记录不能直接比较？ 抽取一条语料来源记录，沿“语料来源 → 文类 → 总词数 → 标注单位 → 命中数 → 排除理由”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n对齐文类与年代，拆开多义词误命中并抽查漏检。以语料来源为索引，单列排除理由和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "历史学": {
    "aliases": [
      "史学"
    ],
    "discipline": "历史学",
    "skill": "paper-history",
    "focus": "史料考订与互证",
    "fields": [
      "档号",
      "作者",
      "成文日期",
      "记述时期",
      "版本",
      "来源关系"
    ],
    "deliverable": "史料考订与互证底稿",
    "question": "两份记载能否作为独立见证？",
    "queries": [
      "历史学 AND 史料考订与互证",
      "historical source criticism textual transmission"
    ],
    "method": "区分同时代记载与追述，按来源关系画出转引链，再按事件时间整理证据。",
    "risk": "多篇报道可能同出一份通稿，核实彼此独立性再称互证。",
    "layout": "以档号为索引，单列来源关系和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "史料版本目录",
      "原文定位卡",
      "史源关系表"
    ],
    "templateVariables": [
      "档号",
      "作者",
      "成文日期",
      "记述时期",
      "版本",
      "来源关系"
    ],
    "scenarios": [
      {
        "topic": "整理史料考订与互证的证据",
        "procedure": "区分同时代记载与追述，按来源关系画出转引链，再按事件时间整理证据。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "多篇报道可能同出一份通稿，核实彼此独立性再称互证。"
      },
      {
        "topic": "史料互证",
        "procedure": "按事件、成文、刊印三个时间排序，追查引文来源和转抄关系。"
      }
    ],
    "checks": [
      "记述者是否在场？",
      "后人增补是否进入正文？"
    ],
    "example": "两份地方志若都抄自同一碑文，应标为同源记载，另找独立材料核对。",
    "references": [
      {
        "name": "美国国会图书馆 历史照片解读",
        "url": "https://blogs.loc.gov/teachers/2026/08/exploring-korean-folk-traditions-through-a-hundred-year-old-photograph/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "中国哲学书电子化计划",
        "url": "https://ctext.org/all-texts/zhs",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 历史学 · 史料考订与互证\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理史料考订与互证底稿\n\n区分同时代记载与追述，按来源关系画出转引链，再按事件时间整理证据。用[空白表格](assets/worksheet.csv)记录档号、作者、成文日期、记述时期、版本、来源关系。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n两份记载能否作为独立见证？ 两份地方志若都抄自同一碑文，应标为同源记载，另找独立材料核对。\n\n## 复核\n\n多篇报道可能同出一份通稿，核实彼此独立性再称互证。以档号为索引，单列来源关系和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "考古学": {
    "aliases": [
      "考古研究"
    ],
    "discipline": "考古学",
    "skill": "paper-archaeology",
    "focus": "考古报告与器物类型学",
    "fields": [
      "报告编号",
      "层位",
      "器物编号",
      "形制",
      "年代依据",
      "图版"
    ],
    "deliverable": "考古报告与器物类型学底稿",
    "question": "研究考古报告与器物类型学时，如何从报告编号追溯到图版，哪些记录不能直接比较？",
    "queries": [
      "考古学 AND 考古报告与器物类型学",
      "考古报告与器物类型学 AND 图版"
    ],
    "method": "依据公开报告建立器物与层位对照，按可重复观察的形制特征分类。",
    "risk": "来源不明藏品不能等同于有地层信息的材料，不公开敏感点位。",
    "layout": "以报告编号为索引，单列图版和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "报告编号来源记录",
      "考古报告与器物类型学工作表",
      "图版复核说明"
    ],
    "templateVariables": [
      "报告编号",
      "层位",
      "器物编号",
      "形制",
      "年代依据",
      "图版"
    ],
    "scenarios": [
      {
        "topic": "整理考古报告与器物类型学的证据",
        "procedure": "依据公开报告建立器物与层位对照，按可重复观察的形制特征分类。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "来源不明藏品不能等同于有地层信息的材料，不公开敏感点位。"
      }
    ],
    "checks": [
      "报告编号与层位能否定位到同一份原始材料？",
      "调整器物编号的口径后，图版的解释是否仍然成立？"
    ],
    "example": "抽取一条报告编号记录，沿“报告编号 → 层位 → 器物编号 → 形制 → 年代依据 → 图版”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "ICOM CIDOC 藏品记录字段",
        "url": "https://icom.museum/wp-content/uploads/2018/07/CIDOC_EthnoGroup_CoreDataStandards_42249.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "美国国会图书馆 历史照片解读",
        "url": "https://blogs.loc.gov/teachers/2026/08/exploring-korean-folk-traditions-through-a-hundred-year-old-photograph/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 考古学 · 考古报告与器物类型学\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理考古报告与器物类型学底稿\n\n依据公开报告建立器物与层位对照，按可重复观察的形制特征分类。用[空白表格](assets/worksheet.csv)记录报告编号、层位、器物编号、形制、年代依据、图版。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究考古报告与器物类型学时，如何从报告编号追溯到图版，哪些记录不能直接比较？ 抽取一条报告编号记录，沿“报告编号 → 层位 → 器物编号 → 形制 → 年代依据 → 图版”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n来源不明藏品不能等同于有地层信息的材料，不公开敏感点位。以报告编号为索引，单列图版和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "管理科学与工程": {
    "aliases": [
      "管科"
    ],
    "discipline": "管理科学与工程",
    "skill": "paper-management-science",
    "focus": "多目标方案评价",
    "fields": [
      "备选方案",
      "指标方向",
      "单位",
      "权重来源",
      "约束",
      "敏感性"
    ],
    "deliverable": "多目标方案评价底稿",
    "question": "研究多目标方案评价时，如何从备选方案追溯到敏感性，哪些记录不能直接比较？",
    "queries": [
      "管理科学与工程 AND 多目标方案评价",
      "多目标方案评价 AND 敏感性"
    ],
    "method": "先按硬约束筛选可行方案，再统一指标方向并注明权重依据。",
    "risk": "替换权重或归一化方法后复算排序，解释名次变化。",
    "layout": "以备选方案为索引，单列敏感性和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "备选方案来源记录",
      "多目标方案评价工作表",
      "敏感性复核说明"
    ],
    "templateVariables": [
      "备选方案",
      "指标方向",
      "单位",
      "权重来源",
      "约束",
      "敏感性"
    ],
    "scenarios": [
      {
        "topic": "整理多目标方案评价的证据",
        "procedure": "先按硬约束筛选可行方案，再统一指标方向并注明权重依据。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "替换权重或归一化方法后复算排序，解释名次变化。"
      }
    ],
    "checks": [
      "备选方案与指标方向能否定位到同一份原始材料？",
      "调整单位的口径后，敏感性的解释是否仍然成立？"
    ],
    "example": "抽取一条备选方案记录，沿“备选方案 → 指标方向 → 单位 → 权重来源 → 约束 → 敏感性”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "Google OR-Tools 作业车间调度",
        "url": "https://developers.google.com/optimization/scheduling/job_shop",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "世界银行 成果衡量与影响评估",
        "url": "https://blogs.worldbank.org/zh/opendata/finding-the-signal-in-the-score--how-the-world-bank-group-is-ali",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 管理科学与工程 · 多目标方案评价\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理多目标方案评价底稿\n\n先按硬约束筛选可行方案，再统一指标方向并注明权重依据。用[空白表格](assets/worksheet.csv)记录备选方案、指标方向、单位、权重来源、约束、敏感性。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究多目标方案评价时，如何从备选方案追溯到敏感性，哪些记录不能直接比较？ 抽取一条备选方案记录，沿“备选方案 → 指标方向 → 单位 → 权重来源 → 约束 → 敏感性”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n替换权重或归一化方法后复算排序，解释名次变化。以备选方案为索引，单列敏感性和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "农业经济管理": {
    "aliases": [
      "农经"
    ],
    "discipline": "农业经济管理",
    "skill": "paper-agricultural-economics",
    "focus": "农业产值与投入结构",
    "fields": [
      "地区",
      "年度",
      "品种",
      "面积",
      "实物量",
      "价格基期"
    ],
    "deliverable": "农业产值与投入结构底稿",
    "question": "研究农业产值与投入结构时，如何从地区追溯到价格基期，哪些记录不能直接比较？",
    "queries": [
      "农业经济管理 AND 农业产值与投入结构",
      "农业产值与投入结构 AND 价格基期"
    ],
    "method": "拆分产量与价格变化，按同一作物和统计范围比较地区。",
    "risk": "现价产值上升不能直接说明实际产出增加。",
    "layout": "以地区为索引，单列价格基期和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "地区来源记录",
      "农业产值与投入结构工作表",
      "价格基期复核说明"
    ],
    "templateVariables": [
      "地区",
      "年度",
      "品种",
      "面积",
      "实物量",
      "价格基期"
    ],
    "scenarios": [
      {
        "topic": "整理农业产值与投入结构的证据",
        "procedure": "拆分产量与价格变化，按同一作物和统计范围比较地区。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "现价产值上升不能直接说明实际产出增加。"
      }
    ],
    "checks": [
      "地区与年度能否定位到同一份原始材料？",
      "调整品种的口径后，价格基期的解释是否仍然成立？"
    ],
    "example": "抽取一条地区记录，沿“地区 → 年度 → 品种 → 面积 → 实物量 → 价格基期”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "FAO 作物产量与面积",
        "url": "https://data.fao.org/catalog/dataset/d24a448b-3b62-4c09-8c1d-4a39bb599876",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "国家统计局 · 分省年度数据查询答复",
        "url": "https://www.stats.gov.cn/hd/lyzx/zxgk/202405/t20240524_1953670.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 农业经济管理 · 农业产值与投入结构\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理农业产值与投入结构底稿\n\n拆分产量与价格变化，按同一作物和统计范围比较地区。用[空白表格](assets/worksheet.csv)记录地区、年度、品种、面积、实物量、价格基期。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究农业产值与投入结构时，如何从地区追溯到价格基期，哪些记录不能直接比较？ 抽取一条地区记录，沿“地区 → 年度 → 品种 → 面积 → 实物量 → 价格基期”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n现价产值上升不能直接说明实际产出增加。以地区为索引，单列价格基期和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "公共管理": {
    "aliases": [
      "行政管理学"
    ],
    "discipline": "公共管理",
    "skill": "paper-public-management",
    "focus": "公共政策执行评价",
    "fields": [
      "责任主体",
      "政策版本",
      "目标",
      "投入",
      "产出",
      "结果"
    ],
    "deliverable": "公共政策执行评价底稿",
    "question": "研究公共政策执行评价时，如何从责任主体追溯到结果，哪些记录不能直接比较？",
    "queries": [
      "公共管理 AND 公共政策执行评价",
      "公共政策执行评价 AND 结果"
    ],
    "method": "把政策目标对应到可观察指标，分别核对文件发布日期和实施日期。",
    "risk": "办理量仅反映产出，另查覆盖率和服务对象结果。",
    "layout": "以责任主体为索引，单列结果和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "责任主体来源记录",
      "公共政策执行评价工作表",
      "结果复核说明"
    ],
    "templateVariables": [
      "责任主体",
      "政策版本",
      "目标",
      "投入",
      "产出",
      "结果"
    ],
    "scenarios": [
      {
        "topic": "整理公共政策执行评价的证据",
        "procedure": "把政策目标对应到可观察指标，分别核对文件发布日期和实施日期。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "办理量仅反映产出，另查覆盖率和服务对象结果。"
      }
    ],
    "checks": [
      "责任主体与政策版本能否定位到同一份原始材料？",
      "调整目标的口径后，结果的解释是否仍然成立？"
    ],
    "example": "抽取一条责任主体记录，沿“责任主体 → 政策版本 → 目标 → 投入 → 产出 → 结果”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "徐汇区重大行政决策公开专栏",
        "url": "https://www.xuhui.gov.cn/xxgk/portal/zdxzjc/titleList?menuCode=zdxzjcml2025&subject=5&year=2025",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "世界银行 成果衡量与影响评估",
        "url": "https://blogs.worldbank.org/zh/opendata/finding-the-signal-in-the-score--how-the-world-bank-group-is-ali",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 公共管理 · 公共政策执行评价\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理公共政策执行评价底稿\n\n把政策目标对应到可观察指标，分别核对文件发布日期和实施日期。用[空白表格](assets/worksheet.csv)记录责任主体、政策版本、目标、投入、产出、结果。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究公共政策执行评价时，如何从责任主体追溯到结果，哪些记录不能直接比较？ 抽取一条责任主体记录，沿“责任主体 → 政策版本 → 目标 → 投入 → 产出 → 结果”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n办理量仅反映产出，另查覆盖率和服务对象结果。以责任主体为索引，单列结果和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "图书情报与档案管理": {
    "aliases": [
      "图情"
    ],
    "discipline": "图书情报与档案管理",
    "skill": "paper-information-studies",
    "focus": "馆藏与文献计量",
    "fields": [
      "数据库",
      "检索式",
      "记录标识",
      "文献类型",
      "合并规则",
      "统计期"
    ],
    "deliverable": "馆藏与文献计量底稿",
    "question": "研究馆藏与文献计量时，如何从数据库追溯到统计期，哪些记录不能直接比较？",
    "queries": [
      "图书情报与档案管理 AND 馆藏与文献计量",
      "馆藏与文献计量 AND 统计期"
    ],
    "method": "冻结检索日期与字段，规范作者和机构名称，保存去重前后记录。",
    "risk": "数据库覆盖变化会影响发文趋势，同名作者须另核身份。",
    "layout": "以数据库为索引，单列统计期和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "数据库来源记录",
      "馆藏与文献计量工作表",
      "统计期复核说明"
    ],
    "templateVariables": [
      "数据库",
      "检索式",
      "记录标识",
      "文献类型",
      "合并规则",
      "统计期"
    ],
    "scenarios": [
      {
        "topic": "整理馆藏与文献计量的证据",
        "procedure": "冻结检索日期与字段，规范作者和机构名称，保存去重前后记录。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "数据库覆盖变化会影响发文趋势，同名作者须另核身份。"
      }
    ],
    "checks": [
      "数据库与检索式能否定位到同一份原始材料？",
      "调整记录标识的口径后，统计期的解释是否仍然成立？"
    ],
    "example": "抽取一条数据库记录，沿“数据库 → 检索式 → 记录标识 → 文献类型 → 合并规则 → 统计期”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "ICOM CIDOC 藏品记录字段",
        "url": "https://icom.museum/wp-content/uploads/2018/07/CIDOC_EthnoGroup_CoreDataStandards_42249.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "PRISMA 2020 · 文献筛选流程图",
        "url": "https://www.prisma-statement.org/prisma-2020-flow-diagram",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 图书情报与档案管理 · 馆藏与文献计量\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理馆藏与文献计量底稿\n\n冻结检索日期与字段，规范作者和机构名称，保存去重前后记录。用[空白表格](assets/worksheet.csv)记录数据库、检索式、记录标识、文献类型、合并规则、统计期。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究馆藏与文献计量时，如何从数据库追溯到统计期，哪些记录不能直接比较？ 抽取一条数据库记录，沿“数据库 → 检索式 → 记录标识 → 文献类型 → 合并规则 → 统计期”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n数据库覆盖变化会影响发文趋势，同名作者须另核身份。以数据库为索引，单列统计期和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "电子商务": {
    "aliases": [
      "电商"
    ],
    "discipline": "电子商务",
    "skill": "paper-ecommerce",
    "focus": "电商漏斗与退货分析",
    "fields": [
      "访客",
      "渠道",
      "订单",
      "付款时间",
      "退款窗",
      "净成交额"
    ],
    "deliverable": "电商漏斗与退货分析底稿",
    "question": "研究电商漏斗与退货分析时，如何从访客追溯到净成交额，哪些记录不能直接比较？",
    "queries": [
      "电子商务 AND 电商漏斗与退货分析",
      "电商漏斗与退货分析 AND 净成交额"
    ],
    "method": "先拆分用户、订单和商品行，扣除规定观察窗口内的取消与退款。",
    "risk": "跨月退款按原订单分组回溯，避免新近订单低估退货率。",
    "layout": "以访客为索引，单列净成交额和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "访客来源记录",
      "电商漏斗与退货分析工作表",
      "净成交额复核说明"
    ],
    "templateVariables": [
      "访客",
      "渠道",
      "订单",
      "付款时间",
      "退款窗",
      "净成交额"
    ],
    "scenarios": [
      {
        "topic": "整理电商漏斗与退货分析的证据",
        "procedure": "先拆分用户、订单和商品行，扣除规定观察窗口内的取消与退款。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "跨月退款按原订单分组回溯，避免新近订单低估退货率。"
      }
    ],
    "checks": [
      "访客与渠道能否定位到同一份原始材料？",
      "调整订单的口径后，净成交额的解释是否仍然成立？"
    ],
    "example": "抽取一条访客记录，沿“访客 → 渠道 → 订单 → 付款时间 → 退款窗 → 净成交额”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "Google Analytics · 用户获取与流量获取报告",
        "url": "https://support.google.com/analytics/answer/14731736?hl=zh-Hans",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "Kohavi · 在线对照实验课程材料",
        "url": "https://www.exp-platform.com/Documents/2014-10-11MITCodeKohaviExP.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 电子商务 · 电商漏斗与退货分析\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理电商漏斗与退货分析底稿\n\n先拆分用户、订单和商品行，扣除规定观察窗口内的取消与退款。用[空白表格](assets/worksheet.csv)记录访客、渠道、订单、付款时间、退款窗、净成交额。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究电商漏斗与退货分析时，如何从访客追溯到净成交额，哪些记录不能直接比较？ 抽取一条访客记录，沿“访客 → 渠道 → 订单 → 付款时间 → 退款窗 → 净成交额”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n跨月退款按原订单分组回溯，避免新近订单低估退货率。以访客为索引，单列净成交额和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "旅游管理": {
    "aliases": [
      "旅游学"
    ],
    "discipline": "旅游管理",
    "skill": "paper-tourism",
    "focus": "目的地客流与季节性",
    "fields": [
      "目的地",
      "统计期",
      "到访人次",
      "过夜数",
      "开放天数",
      "数据来源"
    ],
    "deliverable": "目的地客流与季节性底稿",
    "question": "研究目的地客流与季节性时，如何从目的地追溯到数据来源，哪些记录不能直接比较？",
    "queries": [
      "旅游管理 AND 目的地客流与季节性",
      "目的地客流与季节性 AND 数据来源"
    ],
    "method": "按节假日和开放天数拆分客流，核对重复入园与过夜游客口径。",
    "risk": "按人次统计不能推断独立访客数，比较时注明景区范围变化。",
    "layout": "以目的地为索引，单列数据来源和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "目的地来源记录",
      "目的地客流与季节性工作表",
      "数据来源复核说明"
    ],
    "templateVariables": [
      "目的地",
      "统计期",
      "到访人次",
      "过夜数",
      "开放天数",
      "数据来源"
    ],
    "scenarios": [
      {
        "topic": "整理目的地客流与季节性的证据",
        "procedure": "按节假日和开放天数拆分客流，核对重复入园与过夜游客口径。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "按人次统计不能推断独立访客数，比较时注明景区范围变化。"
      }
    ],
    "checks": [
      "目的地与统计期能否定位到同一份原始材料？",
      "调整到访人次的口径后，数据来源的解释是否仍然成立？"
    ],
    "example": "抽取一条目的地记录，沿“目的地 → 统计期 → 到访人次 → 过夜数 → 开放天数 → 数据来源”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "UNESCO 文化指标应用案例",
        "url": "https://whc.unesco.org/fr/actualites/2881",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "国家统计局 · 分省年度数据查询答复",
        "url": "https://www.stats.gov.cn/hd/lyzx/zxgk/202405/t20240524_1953670.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 旅游管理 · 目的地客流与季节性\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理目的地客流与季节性底稿\n\n按节假日和开放天数拆分客流，核对重复入园与过夜游客口径。用[空白表格](assets/worksheet.csv)记录目的地、统计期、到访人次、过夜数、开放天数、数据来源。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究目的地客流与季节性时，如何从目的地追溯到数据来源，哪些记录不能直接比较？ 抽取一条目的地记录，沿“目的地 → 统计期 → 到访人次 → 过夜数 → 开放天数 → 数据来源”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n按人次统计不能推断独立访客数，比较时注明景区范围变化。以目的地为索引，单列数据来源和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "艺术学": {
    "aliases": [
      "艺术史"
    ],
    "discipline": "艺术学",
    "skill": "paper-arts",
    "focus": "作品谱系与展览史",
    "fields": [
      "作者",
      "作品",
      "创作时间",
      "媒介",
      "展出记录",
      "来源"
    ],
    "deliverable": "作品谱系与展览史底稿",
    "question": "研究作品谱系与展览史时，如何从作者追溯到来源，哪些记录不能直接比较？",
    "queries": [
      "艺术学 AND 作品谱系与展览史",
      "作品谱系与展览史 AND 来源"
    ],
    "method": "按创作与展出时间分别建表，对读馆藏说明、同期评论和作品图像。",
    "risk": "后期展签不一定代表创作初衷，核对原始出处和图像授权。",
    "layout": "以作者为索引，单列来源和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "作者来源记录",
      "作品谱系与展览史工作表",
      "来源复核说明"
    ],
    "templateVariables": [
      "作者",
      "作品",
      "创作时间",
      "媒介",
      "展出记录",
      "来源"
    ],
    "scenarios": [
      {
        "topic": "整理作品谱系与展览史的证据",
        "procedure": "按创作与展出时间分别建表，对读馆藏说明、同期评论和作品图像。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "后期展签不一定代表创作初衷，核对原始出处和图像授权。"
      }
    ],
    "checks": [
      "作者与作品能否定位到同一份原始材料？",
      "调整创作时间的口径后，来源的解释是否仍然成立？"
    ],
    "example": "抽取一条作者记录，沿“作者 → 作品 → 创作时间 → 媒介 → 展出记录 → 来源”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "ICOM CIDOC 藏品记录字段",
        "url": "https://icom.museum/wp-content/uploads/2018/07/CIDOC_EthnoGroup_CoreDataStandards_42249.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "UNESCO 文化指标应用案例",
        "url": "https://whc.unesco.org/fr/actualites/2881",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 艺术学 · 作品谱系与展览史\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理作品谱系与展览史底稿\n\n按创作与展出时间分别建表，对读馆藏说明、同期评论和作品图像。用[空白表格](assets/worksheet.csv)记录作者、作品、创作时间、媒介、展出记录、来源。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究作品谱系与展览史时，如何从作者追溯到来源，哪些记录不能直接比较？ 抽取一条作者记录，沿“作者 → 作品 → 创作时间 → 媒介 → 展出记录 → 来源”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n后期展签不一定代表创作初衷，核对原始出处和图像授权。以作者为索引，单列来源和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "音乐与舞蹈学": {
    "aliases": [
      "音乐舞蹈"
    ],
    "discipline": "音乐与舞蹈学",
    "skill": "paper-music-dance",
    "focus": "表演版本与动作分析",
    "fields": [
      "演出版本",
      "乐段或动作",
      "时间码",
      "节奏",
      "空间位置",
      "资料来源"
    ],
    "deliverable": "表演版本与动作分析底稿",
    "question": "研究表演版本与动作分析时，如何从演出版本追溯到资料来源，哪些记录不能直接比较？",
    "queries": [
      "音乐与舞蹈学 AND 表演版本与动作分析",
      "表演版本与动作分析 AND 资料来源"
    ],
    "method": "对齐乐谱小节与录音时间码，或按动作短句切分舞蹈影像，保留版本信息。",
    "risk": "剪辑和机位会改变节奏与空间印象，另查完整演出记录。",
    "layout": "以演出版本为索引，单列资料来源和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "演出版本来源记录",
      "表演版本与动作分析工作表",
      "资料来源复核说明"
    ],
    "templateVariables": [
      "演出版本",
      "乐段或动作",
      "时间码",
      "节奏",
      "空间位置",
      "资料来源"
    ],
    "scenarios": [
      {
        "topic": "整理表演版本与动作分析的证据",
        "procedure": "对齐乐谱小节与录音时间码，或按动作短句切分舞蹈影像，保留版本信息。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "剪辑和机位会改变节奏与空间印象，另查完整演出记录。"
      }
    ],
    "checks": [
      "演出版本与乐段或动作能否定位到同一份原始材料？",
      "调整时间码的口径后，资料来源的解释是否仍然成立？"
    ],
    "example": "抽取一条演出版本记录，沿“演出版本 → 乐段或动作 → 时间码 → 节奏 → 空间位置 → 资料来源”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "美国国会图书馆 歌曲与原始资料",
        "url": "https://blogs.loc.gov/teachers/2014/11/storytelling-and-songwriting-making-connections-through-primary-sources/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "UNESCO 中国非遗名录",
        "url": "https://ich.unesco.org/en/state/china-CN",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 音乐与舞蹈学 · 表演版本与动作分析\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理表演版本与动作分析底稿\n\n对齐乐谱小节与录音时间码，或按动作短句切分舞蹈影像，保留版本信息。用[空白表格](assets/worksheet.csv)记录演出版本、乐段或动作、时间码、节奏、空间位置、资料来源。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究表演版本与动作分析时，如何从演出版本追溯到资料来源，哪些记录不能直接比较？ 抽取一条演出版本记录，沿“演出版本 → 乐段或动作 → 时间码 → 节奏 → 空间位置 → 资料来源”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n剪辑和机位会改变节奏与空间印象，另查完整演出记录。以演出版本为索引，单列资料来源和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "戏剧与影视学": {
    "aliases": [
      "影视研究"
    ],
    "discipline": "戏剧与影视学",
    "skill": "paper-film",
    "focus": "镜头与叙事结构",
    "fields": [
      "片名版本",
      "场次",
      "起止时间码",
      "景别",
      "声音",
      "叙事功能"
    ],
    "deliverable": "镜头与叙事结构底稿",
    "question": "研究镜头与叙事结构时，如何从片名版本追溯到叙事功能，哪些记录不能直接比较？",
    "queries": [
      "戏剧与影视学 AND 镜头与叙事结构",
      "镜头与叙事结构 AND 叙事功能"
    ],
    "method": "按固定场次或镜头切分材料，将画面、声音和叙事解释分栏。",
    "risk": "不同剪辑版时长不一致，比较镜头数量前统一切分规则。",
    "layout": "以片名版本为索引，单列叙事功能和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "片名版本来源记录",
      "镜头与叙事结构工作表",
      "叙事功能复核说明"
    ],
    "templateVariables": [
      "片名版本",
      "场次",
      "起止时间码",
      "景别",
      "声音",
      "叙事功能"
    ],
    "scenarios": [
      {
        "topic": "整理镜头与叙事结构的证据",
        "procedure": "按固定场次或镜头切分材料，将画面、声音和叙事解释分栏。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "不同剪辑版时长不一致，比较镜头数量前统一切分规则。"
      }
    ],
    "checks": [
      "片名版本与场次能否定位到同一份原始材料？",
      "调整起止时间码的口径后，叙事功能的解释是否仍然成立？"
    ],
    "example": "抽取一条片名版本记录，沿“片名版本 → 场次 → 起止时间码 → 景别 → 声音 → 叙事功能”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "美国国会图书馆 历史照片解读",
        "url": "https://blogs.loc.gov/teachers/2026/08/exploring-korean-folk-traditions-through-a-hundred-year-old-photograph/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "宾夕法尼亚大学 · Systematic and Random Disagreement and the Reliability of Nominal Data",
        "url": "https://repository.upenn.edu/entities/publication/01edc743-ca61-44fe-8eb0-37923026b390",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 戏剧与影视学 · 镜头与叙事结构\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理镜头与叙事结构底稿\n\n按固定场次或镜头切分材料，将画面、声音和叙事解释分栏。用[空白表格](assets/worksheet.csv)记录片名版本、场次、起止时间码、景别、声音、叙事功能。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究镜头与叙事结构时，如何从片名版本追溯到叙事功能，哪些记录不能直接比较？ 抽取一条片名版本记录，沿“片名版本 → 场次 → 起止时间码 → 景别 → 声音 → 叙事功能”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n不同剪辑版时长不一致，比较镜头数量前统一切分规则。以片名版本为索引，单列叙事功能和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "美术学": {
    "aliases": [
      "绘画研究"
    ],
    "discipline": "美术学",
    "skill": "paper-fine-arts",
    "focus": "视觉形式与图像来源",
    "fields": [
      "作品编号",
      "材质",
      "尺寸",
      "年代",
      "图像来源",
      "形式特征"
    ],
    "deliverable": "视觉形式与图像来源底稿",
    "question": "研究视觉形式与图像来源时，如何从作品编号追溯到形式特征，哪些记录不能直接比较？",
    "queries": [
      "美术学 AND 视觉形式与图像来源",
      "视觉形式与图像来源 AND 形式特征"
    ],
    "method": "先记录可观察的构图、色彩关系与材质，再联系图像来源和历史语境。",
    "risk": "数字图像存在色偏和裁剪，无法从缩略图推断真实色值和肌理。",
    "layout": "以作品编号为索引，单列形式特征和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "作品编号来源记录",
      "视觉形式与图像来源工作表",
      "形式特征复核说明"
    ],
    "templateVariables": [
      "作品编号",
      "材质",
      "尺寸",
      "年代",
      "图像来源",
      "形式特征"
    ],
    "scenarios": [
      {
        "topic": "整理视觉形式与图像来源的证据",
        "procedure": "先记录可观察的构图、色彩关系与材质，再联系图像来源和历史语境。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "数字图像存在色偏和裁剪，无法从缩略图推断真实色值和肌理。"
      }
    ],
    "checks": [
      "作品编号与材质能否定位到同一份原始材料？",
      "调整尺寸的口径后，形式特征的解释是否仍然成立？"
    ],
    "example": "抽取一条作品编号记录，沿“作品编号 → 材质 → 尺寸 → 年代 → 图像来源 → 形式特征”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "ICOM CIDOC 藏品记录字段",
        "url": "https://icom.museum/wp-content/uploads/2018/07/CIDOC_EthnoGroup_CoreDataStandards_42249.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "美国国会图书馆 历史照片解读",
        "url": "https://blogs.loc.gov/teachers/2026/08/exploring-korean-folk-traditions-through-a-hundred-year-old-photograph/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 美术学 · 视觉形式与图像来源\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理视觉形式与图像来源底稿\n\n先记录可观察的构图、色彩关系与材质，再联系图像来源和历史语境。用[空白表格](assets/worksheet.csv)记录作品编号、材质、尺寸、年代、图像来源、形式特征。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究视觉形式与图像来源时，如何从作品编号追溯到形式特征，哪些记录不能直接比较？ 抽取一条作品编号记录，沿“作品编号 → 材质 → 尺寸 → 年代 → 图像来源 → 形式特征”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n数字图像存在色偏和裁剪，无法从缩略图推断真实色值和肌理。以作品编号为索引，单列形式特征和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "设计学": {
    "aliases": [
      "设计研究"
    ],
    "discipline": "设计学",
    "skill": "paper-design",
    "focus": "原型迭代与用户研究",
    "fields": [
      "需求编号",
      "使用场景",
      "原型版本",
      "任务",
      "观察结果",
      "修改依据"
    ],
    "deliverable": "原型迭代与用户研究底稿",
    "question": "研究原型迭代与用户研究时，如何从需求编号追溯到修改依据，哪些记录不能直接比较？",
    "queries": [
      "设计学 AND 原型迭代与用户研究",
      "原型迭代与用户研究 AND 修改依据"
    ],
    "method": "每条需求对应原型差异和操作任务，用匿名观察记录追溯设计变更。",
    "risk": "作者偏好和受试者反馈分开，单次展示不能证明长期可用性。",
    "layout": "以需求编号为索引，单列修改依据和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "需求编号来源记录",
      "原型迭代与用户研究工作表",
      "修改依据复核说明"
    ],
    "templateVariables": [
      "需求编号",
      "使用场景",
      "原型版本",
      "任务",
      "观察结果",
      "修改依据"
    ],
    "scenarios": [
      {
        "topic": "整理原型迭代与用户研究的证据",
        "procedure": "每条需求对应原型差异和操作任务，用匿名观察记录追溯设计变更。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "作者偏好和受试者反馈分开，单次展示不能证明长期可用性。"
      }
    ],
    "checks": [
      "需求编号与使用场景能否定位到同一份原始材料？",
      "调整原型版本的口径后，修改依据的解释是否仍然成立？"
    ],
    "example": "抽取一条需求编号记录，沿“需求编号 → 使用场景 → 原型版本 → 任务 → 观察结果 → 修改依据”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "AAPOR / WAPOR · 比较调查质量工作组报告",
        "url": "https://aapor.org/wp-content/uploads/2022/11/AAPOR-WAPOR-Task-Force-Report-on-Quality-in-Comparative-Surveys_Full-Report.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "Kohavi · 在线对照实验课程材料",
        "url": "https://www.exp-platform.com/Documents/2014-10-11MITCodeKohaviExP.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 设计学 · 原型迭代与用户研究\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理原型迭代与用户研究底稿\n\n每条需求对应原型差异和操作任务，用匿名观察记录追溯设计变更。用[空白表格](assets/worksheet.csv)记录需求编号、使用场景、原型版本、任务、观察结果、修改依据。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究原型迭代与用户研究时，如何从需求编号追溯到修改依据，哪些记录不能直接比较？ 抽取一条需求编号记录，沿“需求编号 → 使用场景 → 原型版本 → 任务 → 观察结果 → 修改依据”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n作者偏好和受试者反馈分开，单次展示不能证明长期可用性。以需求编号为索引，单列修改依据和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "交叉学科": {
    "aliases": [
      "交叉研究"
    ],
    "discipline": "交叉学科",
    "skill": "paper-interdisciplinary",
    "focus": "跨学科证据整合",
    "fields": [
      "研究问题",
      "主学科",
      "辅助学科",
      "术语映射",
      "证据层级",
      "冲突处理"
    ],
    "deliverable": "跨学科证据整合底稿",
    "question": "研究跨学科证据整合时，如何从研究问题追溯到冲突处理，哪些记录不能直接比较？",
    "queries": [
      "交叉学科 AND 跨学科证据整合",
      "跨学科证据整合 AND 冲突处理"
    ],
    "method": "先指定主要研究问题，列出各学科使用的单位、时间尺度和验证标准。",
    "risk": "相同术语可能指不同对象，先做定义映射再合并证据。",
    "layout": "以研究问题为索引，单列冲突处理和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "研究问题来源记录",
      "跨学科证据整合工作表",
      "冲突处理复核说明"
    ],
    "templateVariables": [
      "研究问题",
      "主学科",
      "辅助学科",
      "术语映射",
      "证据层级",
      "冲突处理"
    ],
    "scenarios": [
      {
        "topic": "整理跨学科证据整合的证据",
        "procedure": "先指定主要研究问题，列出各学科使用的单位、时间尺度和验证标准。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "相同术语可能指不同对象，先做定义映射再合并证据。"
      }
    ],
    "checks": [
      "研究问题与主学科能否定位到同一份原始材料？",
      "调整辅助学科的口径后，冲突处理的解释是否仍然成立？"
    ],
    "example": "抽取一条研究问题记录，沿“研究问题 → 主学科 → 辅助学科 → 术语映射 → 证据层级 → 冲突处理”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "ACM · Artifact Review and Badging",
        "url": "https://www.acm.org/publications/policies/artifact-review-and-badging-current",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "PRISMA 2020 · 文献筛选流程图",
        "url": "https://www.prisma-statement.org/prisma-2020-flow-diagram",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 交叉学科 · 跨学科证据整合\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理跨学科证据整合底稿\n\n先指定主要研究问题，列出各学科使用的单位、时间尺度和验证标准。用[空白表格](assets/worksheet.csv)记录研究问题、主学科、辅助学科、术语映射、证据层级、冲突处理。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究跨学科证据整合时，如何从研究问题追溯到冲突处理，哪些记录不能直接比较？ 抽取一条研究问题记录，沿“研究问题 → 主学科 → 辅助学科 → 术语映射 → 证据层级 → 冲突处理”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n相同术语可能指不同对象，先做定义映射再合并证据。以研究问题为索引，单列冲突处理和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "社会工作": {
    "aliases": [
      "社工"
    ],
    "discipline": "社会工作",
    "skill": "paper-social-work",
    "focus": "服务过程评估",
    "fields": [
      "匿名个案",
      "服务目标",
      "接触时点",
      "服务记录",
      "退出原因",
      "反馈来源"
    ],
    "deliverable": "服务过程评估底稿",
    "question": "研究服务过程评估时，如何从匿名个案追溯到反馈来源，哪些记录不能直接比较？",
    "queries": [
      "社会工作 AND 服务过程评估",
      "服务过程评估 AND 反馈来源"
    ],
    "method": "将服务过程和结果分开，先核对知情同意与匿名边界，再追踪不同时间点。",
    "risk": "完成服务的对象可能具有选择性，单列中途退出与失联。",
    "layout": "以匿名个案为索引，单列反馈来源和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "匿名个案来源记录",
      "服务过程评估工作表",
      "反馈来源复核说明"
    ],
    "templateVariables": [
      "匿名个案",
      "服务目标",
      "接触时点",
      "服务记录",
      "退出原因",
      "反馈来源"
    ],
    "scenarios": [
      {
        "topic": "整理服务过程评估的证据",
        "procedure": "将服务过程和结果分开，先核对知情同意与匿名边界，再追踪不同时间点。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "完成服务的对象可能具有选择性，单列中途退出与失联。"
      }
    ],
    "checks": [
      "匿名个案与服务目标能否定位到同一份原始材料？",
      "调整接触时点的口径后，反馈来源的解释是否仍然成立？"
    ],
    "example": "抽取一条匿名个案记录，沿“匿名个案 → 服务目标 → 接触时点 → 服务记录 → 退出原因 → 反馈来源”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "EQUATOR · COREQ 访谈与焦点小组报告清单",
        "url": "https://www.equator-network.org/reporting-guidelines/coreq/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "世界银行 成果衡量与影响评估",
        "url": "https://blogs.worldbank.org/zh/opendata/finding-the-signal-in-the-score--how-the-world-bank-group-is-ali",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 社会工作 · 服务过程评估\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理服务过程评估底稿\n\n将服务过程和结果分开，先核对知情同意与匿名边界，再追踪不同时间点。用[空白表格](assets/worksheet.csv)记录匿名个案、服务目标、接触时点、服务记录、退出原因、反馈来源。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究服务过程评估时，如何从匿名个案追溯到反馈来源，哪些记录不能直接比较？ 抽取一条匿名个案记录，沿“匿名个案 → 服务目标 → 接触时点 → 服务记录 → 退出原因 → 反馈来源”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n完成服务的对象可能具有选择性，单列中途退出与失联。以匿名个案为索引，单列反馈来源和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "汉语言文学": {
    "aliases": [
      "汉语言文学专业"
    ],
    "discipline": "汉语言文学",
    "skill": "paper-chinese",
    "focus": "文本意象与叙述分析",
    "fields": [
      "作品版本",
      "篇名",
      "引文页码",
      "意象",
      "叙述主体",
      "反例"
    ],
    "deliverable": "文本意象与叙述分析底稿",
    "question": "同一事件在不同叙述者笔下怎样变化？",
    "queries": [
      "汉语言文学 AND 文本意象与叙述分析",
      "narrative focalization unreliable narrator"
    ],
    "method": "选定可比篇目和版本，围绕反复出现的意象整理上下文，区分叙述层次。",
    "risk": "统计词频后回到具体语句解释，核查意象在不同人物视角下的变化。",
    "layout": "以作品版本为索引，单列反例和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "底本版本页",
      "段落与页码表",
      "异读及反例记录"
    ],
    "templateVariables": [
      "作品版本",
      "篇名",
      "引文页码",
      "意象",
      "叙述主体",
      "反例"
    ],
    "scenarios": [
      {
        "topic": "整理文本意象与叙述分析的证据",
        "procedure": "选定可比篇目和版本，围绕反复出现的意象整理上下文，区分叙述层次。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "统计词频后回到具体语句解释，核查意象在不同人物视角下的变化。"
      },
      {
        "topic": "叙述视角",
        "procedure": "按事件对齐段落，标出人称、感知动词、引语边界和叙述者可知范围。"
      }
    ],
    "checks": [
      "引语是否截断了语气变化？",
      "是否混淆作者与叙述者？"
    ],
    "example": "人物转述的传闻只能说明该人物如何理解事件，不能据此判定作者态度。",
    "references": [
      {
        "name": "中国哲学书电子化计划",
        "url": "https://ctext.org/all-texts/zhs",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "TEI P5 校勘记",
        "url": "https://tei-c.org/Vault/P5/4.11.0/doc/tei-p5-doc/en/html/TC.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 汉语言文学 · 文本意象与叙述分析\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理文本意象与叙述分析底稿\n\n选定可比篇目和版本，围绕反复出现的意象整理上下文，区分叙述层次。用[空白表格](assets/worksheet.csv)记录作品版本、篇名、引文页码、意象、叙述主体、反例。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n同一事件在不同叙述者笔下怎样变化？ 人物转述的传闻只能说明该人物如何理解事件，不能据此判定作者态度。\n\n## 复核\n\n统计词频后回到具体语句解释，核查意象在不同人物视角下的变化。以作品版本为索引，单列反例和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "英语": {
    "aliases": [
      "英语专业"
    ],
    "discipline": "英语",
    "skill": "paper-english",
    "focus": "英语语篇与学习者语料",
    "fields": [
      "语篇编号",
      "体裁",
      "任务要求",
      "语言水平",
      "语言特征",
      "例句位置"
    ],
    "deliverable": "英语语篇与学习者语料底稿",
    "question": "两组文本中的情态表达差异是否来自体裁？",
    "queries": [
      "英语 AND 英语语篇与学习者语料",
      "corpus linguistics modality register normalized frequency"
    ],
    "method": "按体裁和语言水平分层，用可核查语料分析语用差异，逐项说明水平分级依据。",
    "risk": "母语语料与学习者语料需匹配写作任务和篇幅，避免归因于能力差异。",
    "layout": "以语篇编号为索引，单列例句位置和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "语料许可和来源",
      "分词规则",
      "索引行与频次表"
    ],
    "templateVariables": [
      "语篇编号",
      "体裁",
      "任务要求",
      "语言水平",
      "语言特征",
      "例句位置"
    ],
    "scenarios": [
      {
        "topic": "整理英语语篇与学习者语料的证据",
        "procedure": "按体裁和语言水平分层，用可核查语料分析语用差异，逐项说明水平分级依据。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "母语语料与学习者语料需匹配写作任务和篇幅，避免归因于能力差异。"
      },
      {
        "topic": "语料比较",
        "procedure": "统一分词规则，分体裁计算每万词频率，回查索引行并排除非目标义项。"
      }
    ],
    "checks": [
      "比较的分母相同吗？",
      "多义形式是否经过复核？"
    ],
    "example": "若一组新闻较多，先在新闻子集内比较，再说明总体频率受构成影响。",
    "references": [
      {
        "name": "欧洲委员会 CEFR 语言框架",
        "url": "https://book.coe.int/en/education-and-modern-languages/11833-pdf-common-european-framework-of-reference-for-languages-learning-teaching-assessment-companion-volume-estonian-version.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "TEI P5 校勘记",
        "url": "https://tei-c.org/Vault/P5/4.11.0/doc/tei-p5-doc/en/html/TC.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 英语 · 英语语篇与学习者语料\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理英语语篇与学习者语料底稿\n\n按体裁和语言水平分层，用可核查语料分析语用差异，逐项说明水平分级依据。用[空白表格](assets/worksheet.csv)记录语篇编号、体裁、任务要求、语言水平、语言特征、例句位置。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n两组文本中的情态表达差异是否来自体裁？ 若一组新闻较多，先在新闻子集内比较，再说明总体频率受构成影响。\n\n## 复核\n\n母语语料与学习者语料需匹配写作任务和篇幅，避免归因于能力差异。以语篇编号为索引，单列例句位置和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "工程管理": {
    "aliases": [
      "建设项目管理"
    ],
    "discipline": "工程管理",
    "skill": "paper-project-management",
    "focus": "工程进度与成本偏差",
    "fields": [
      "工作包",
      "基准日期",
      "计划完成量",
      "实际完成量",
      "实际费用",
      "变更单"
    ],
    "deliverable": "工程进度与成本偏差底稿",
    "question": "研究工程进度与成本偏差时，如何从工作包追溯到变更单，哪些记录不能直接比较？",
    "queries": [
      "工程管理 AND 工程进度与成本偏差",
      "工程进度与成本偏差 AND 变更单"
    ],
    "method": "统一工作分解结构、预算基准与统计截止日，对照批准变更和现场记录。",
    "risk": "工程量变更与效率偏差分别列示，不能把预付款当作完成量。",
    "layout": "以工作包为索引，单列变更单和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "工作包来源记录",
      "工程进度与成本偏差工作表",
      "变更单复核说明"
    ],
    "templateVariables": [
      "工作包",
      "基准日期",
      "计划完成量",
      "实际完成量",
      "实际费用",
      "变更单"
    ],
    "scenarios": [
      {
        "topic": "整理工程进度与成本偏差的证据",
        "procedure": "统一工作分解结构、预算基准与统计截止日，对照批准变更和现场记录。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "工程量变更与效率偏差分别列示，不能把预付款当作完成量。"
      }
    ],
    "checks": [
      "工作包与基准日期能否定位到同一份原始材料？",
      "调整计划完成量的口径后，变更单的解释是否仍然成立？"
    ],
    "example": "抽取一条工作包记录，沿“工作包 → 基准日期 → 计划完成量 → 实际完成量 → 实际费用 → 变更单”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "住建部 工程量清单计价标准公告",
        "url": "https://www.mohurd.gov.cn/gongkai/zc/wjk/art/2024/art_6186304e164c4c4982904f8734983235.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "Google OR-Tools 作业车间调度",
        "url": "https://developers.google.com/optimization/scheduling/job_shop",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 工程管理 · 工程进度与成本偏差\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理工程进度与成本偏差底稿\n\n统一工作分解结构、预算基准与统计截止日，对照批准变更和现场记录。用[空白表格](assets/worksheet.csv)记录工作包、基准日期、计划完成量、实际完成量、实际费用、变更单。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究工程进度与成本偏差时，如何从工作包追溯到变更单，哪些记录不能直接比较？ 抽取一条工作包记录，沿“工作包 → 基准日期 → 计划完成量 → 实际完成量 → 实际费用 → 变更单”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n工程量变更与效率偏差分别列示，不能把预付款当作完成量。以工作包为索引，单列变更单和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "中西医结合": {
    "aliases": [
      "中西医结合研究"
    ],
    "discipline": "中西医结合",
    "skill": "paper-integrative-medicine",
    "focus": "多体系临床证据对照",
    "fields": [
      "研究编号",
      "诊断标准",
      "比较组",
      "结局定义",
      "时间窗",
      "偏倚来源"
    ],
    "deliverable": "多体系临床证据对照底稿",
    "question": "研究多体系临床证据对照时，如何从研究编号追溯到偏倚来源，哪些记录不能直接比较？",
    "queries": [
      "中西医结合 AND 多体系临床证据对照",
      "多体系临床证据对照 AND 偏倚来源"
    ],
    "method": "逐篇对照人群界定、研究设计与结局工具，分别记录不同诊断框架。",
    "risk": "定义不同的结局不能直接合并，说明间接证据的限制。",
    "layout": "以研究编号为索引，单列偏倚来源和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "研究编号来源记录",
      "多体系临床证据对照工作表",
      "偏倚来源复核说明"
    ],
    "templateVariables": [
      "研究编号",
      "诊断标准",
      "比较组",
      "结局定义",
      "时间窗",
      "偏倚来源"
    ],
    "scenarios": [
      {
        "topic": "整理多体系临床证据对照的证据",
        "procedure": "逐篇对照人群界定、研究设计与结局工具，分别记录不同诊断框架。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "定义不同的结局不能直接合并，说明间接证据的限制。"
      }
    ],
    "checks": [
      "研究编号与诊断标准能否定位到同一份原始材料？",
      "调整比较组的口径后，偏倚来源的解释是否仍然成立？"
    ],
    "example": "抽取一条研究编号记录，沿“研究编号 → 诊断标准 → 比较组 → 结局定义 → 时间窗 → 偏倚来源”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "PRISMA 2020 · 文献筛选流程图",
        "url": "https://www.prisma-statement.org/prisma-2020-flow-diagram",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "STROBE · 观察性研究分设计清单",
        "url": "https://www.strobe-statement.org/checklists/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 中西医结合 · 多体系临床证据对照\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理多体系临床证据对照底稿\n\n逐篇对照人群界定、研究设计与结局工具，分别记录不同诊断框架。用[空白表格](assets/worksheet.csv)记录研究编号、诊断标准、比较组、结局定义、时间窗、偏倚来源。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究多体系临床证据对照时，如何从研究编号追溯到偏倚来源，哪些记录不能直接比较？ 抽取一条研究编号记录，沿“研究编号 → 诊断标准 → 比较组 → 结局定义 → 时间窗 → 偏倚来源”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n定义不同的结局不能直接合并，说明间接证据的限制。以研究编号为索引，单列偏倚来源和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "中药学": {
    "aliases": [
      "中药文献"
    ],
    "discipline": "中药学",
    "skill": "paper-traditional-pharmacy",
    "focus": "药材名称与文献溯源",
    "fields": [
      "本草版本",
      "药名",
      "异名",
      "篇目",
      "时代",
      "现代证据出处"
    ],
    "deliverable": "药材名称与文献溯源底稿",
    "question": "研究药材名称与文献溯源时，如何从本草版本追溯到现代证据出处，哪些记录不能直接比较？",
    "queries": [
      "中药学 AND 药材名称与文献溯源",
      "药材名称与文献溯源 AND 现代证据出处"
    ],
    "method": "核对历史名称的版本异文，将现代研究按来源和证据等级另列。",
    "risk": "同名未必同物，不能用古籍记载替代现代有效性评价。",
    "layout": "以本草版本为索引，单列现代证据出处和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "本草版本来源记录",
      "药材名称与文献溯源工作表",
      "现代证据出处复核说明"
    ],
    "templateVariables": [
      "本草版本",
      "药名",
      "异名",
      "篇目",
      "时代",
      "现代证据出处"
    ],
    "scenarios": [
      {
        "topic": "整理药材名称与文献溯源的证据",
        "procedure": "核对历史名称的版本异文，将现代研究按来源和证据等级另列。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "同名未必同物，不能用古籍记载替代现代有效性评价。"
      }
    ],
    "checks": [
      "本草版本与药名能否定位到同一份原始材料？",
      "调整异名的口径后，现代证据出处的解释是否仍然成立？"
    ],
    "example": "抽取一条本草版本记录，沿“本草版本 → 药名 → 异名 → 篇目 → 时代 → 现代证据出处”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "TEI P5 校勘记",
        "url": "https://tei-c.org/Vault/P5/4.11.0/doc/tei-p5-doc/en/html/TC.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "PRISMA 2020 · 文献筛选流程图",
        "url": "https://www.prisma-statement.org/prisma-2020-flow-diagram",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 中药学 · 药材名称与文献溯源\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理药材名称与文献溯源底稿\n\n核对历史名称的版本异文，将现代研究按来源和证据等级另列。用[空白表格](assets/worksheet.csv)记录本草版本、药名、异名、篇目、时代、现代证据出处。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究药材名称与文献溯源时，如何从本草版本追溯到现代证据出处，哪些记录不能直接比较？ 抽取一条本草版本记录，沿“本草版本 → 药名 → 异名 → 篇目 → 时代 → 现代证据出处”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n同名未必同物，不能用古籍记载替代现代有效性评价。以本草版本为索引，单列现代证据出处和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "法医学": {
    "aliases": [
      "法医学研究"
    ],
    "discipline": "法医学",
    "skill": "paper-forensic-medicine",
    "focus": "公开鉴定文献评价",
    "fields": [
      "公开文献编号",
      "研究对象",
      "测量方法",
      "参照依据",
      "不确定度",
      "适用边界"
    ],
    "deliverable": "公开鉴定文献评价底稿",
    "question": "研究公开鉴定文献评价时，如何从公开文献编号追溯到适用边界，哪些记录不能直接比较？",
    "queries": [
      "法医学 AND 公开鉴定文献评价",
      "公开鉴定文献评价 AND 适用边界"
    ],
    "method": "只对公开匿名研究中的方法评价指标及证据局限作对照，分开记录测量与推断。",
    "risk": "研究均值不能替代个案鉴定，保留争议和样本选择限制。",
    "layout": "以公开文献编号为索引，单列适用边界和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "公开文献编号来源记录",
      "公开鉴定文献评价工作表",
      "适用边界复核说明"
    ],
    "templateVariables": [
      "公开文献编号",
      "研究对象",
      "测量方法",
      "参照依据",
      "不确定度",
      "适用边界"
    ],
    "scenarios": [
      {
        "topic": "整理公开鉴定文献评价的证据",
        "procedure": "只对公开匿名研究中的方法评价指标及证据局限作对照，分开记录测量与推断。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "研究均值不能替代个案鉴定，保留争议和样本选择限制。"
      }
    ],
    "checks": [
      "公开文献编号与研究对象能否定位到同一份原始材料？",
      "调整测量方法的口径后，适用边界的解释是否仍然成立？"
    ],
    "example": "抽取一条公开文献编号记录，沿“公开文献编号 → 研究对象 → 测量方法 → 参照依据 → 不确定度 → 适用边界”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "STROBE · 观察性研究分设计清单",
        "url": "https://www.strobe-statement.org/checklists/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 法医学 · 公开鉴定文献评价\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理公开鉴定文献评价底稿\n\n只对公开匿名研究中的方法评价指标及证据局限作对照，分开记录测量与推断。用[空白表格](assets/worksheet.csv)记录公开文献编号、研究对象、测量方法、参照依据、不确定度、适用边界。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究公开鉴定文献评价时，如何从公开文献编号追溯到适用边界，哪些记录不能直接比较？ 抽取一条公开文献编号记录，沿“公开文献编号 → 研究对象 → 测量方法 → 参照依据 → 不确定度 → 适用边界”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n研究均值不能替代个案鉴定，保留争议和样本选择限制。以公开文献编号为索引，单列适用边界和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "软件工程": {
    "aliases": [
      "软件开发工程"
    ],
    "discipline": "软件工程",
    "skill": "paper-software-engineering",
    "focus": "需求与测试追溯",
    "fields": [
      "需求号",
      "变更版本",
      "用例编号",
      "期望行为",
      "实际行为",
      "日志位置"
    ],
    "deliverable": "需求与测试追溯底稿",
    "question": "研究需求与测试追溯时，如何从需求号追溯到日志位置，哪些记录不能直接比较？",
    "queries": [
      "软件工程 AND 需求与测试追溯",
      "需求与测试追溯 AND 日志位置"
    ],
    "method": "从需求映射到正常、边界和异常用例，固定构建版本并记录可复现步骤。",
    "risk": "界面截图不能替代业务结果验证，变更后补跑关联回归用例。",
    "layout": "以需求号为索引，单列日志位置和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "环境与版本清单",
      "可复现实验脚本",
      "原始测试日志"
    ],
    "templateVariables": [
      "需求号",
      "变更版本",
      "用例编号",
      "期望行为",
      "实际行为",
      "日志位置"
    ],
    "scenarios": [
      {
        "topic": "整理需求与测试追溯的证据",
        "procedure": "从需求映射到正常、边界和异常用例，固定构建版本并记录可复现步骤。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "界面截图不能替代业务结果验证，变更后补跑关联回归用例。"
      }
    ],
    "checks": [
      "需求号与变更版本能否定位到同一份原始材料？",
      "调整用例编号的口径后，日志位置的解释是否仍然成立？"
    ],
    "example": "抽取一条需求号记录，沿“需求号 → 变更版本 → 用例编号 → 期望行为 → 实际行为 → 日志位置”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "ACM · Artifact Review and Badging",
        "url": "https://www.acm.org/publications/policies/artifact-review-and-badging-current",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "Grafana k6 · Thresholds",
        "url": "https://grafana.com/docs/k6/latest/using-k6/thresholds/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 软件工程 · 需求与测试追溯\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理需求与测试追溯底稿\n\n从需求映射到正常、边界和异常用例，固定构建版本并记录可复现步骤。用[空白表格](assets/worksheet.csv)记录需求号、变更版本、用例编号、期望行为、实际行为、日志位置。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究需求与测试追溯时，如何从需求号追溯到日志位置，哪些记录不能直接比较？ 抽取一条需求号记录，沿“需求号 → 变更版本 → 用例编号 → 期望行为 → 实际行为 → 日志位置”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n界面截图不能替代业务结果验证，变更后补跑关联回归用例。以需求号为索引，单列日志位置和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "工业设计": {
    "aliases": [
      "产品造型设计"
    ],
    "discipline": "工业设计",
    "skill": "paper-industrial-design",
    "focus": "产品原型与人机评价",
    "fields": [
      "任务",
      "用户组",
      "原型版本",
      "操作路径",
      "完成时间",
      "失败类型"
    ],
    "deliverable": "产品原型与人机评价底稿",
    "question": "研究产品原型与人机评价时，如何从任务追溯到失败类型，哪些记录不能直接比较？",
    "queries": [
      "工业设计 AND 产品原型与人机评价",
      "产品原型与人机评价 AND 失败类型"
    ],
    "method": "按使用场景列出动作与障碍，在相同任务下比较原型迭代。",
    "risk": "顺序效应可能让第二次操作更快，分组调换体验顺序。",
    "layout": "以任务为索引，单列失败类型和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "任务来源记录",
      "产品原型与人机评价工作表",
      "失败类型复核说明"
    ],
    "templateVariables": [
      "任务",
      "用户组",
      "原型版本",
      "操作路径",
      "完成时间",
      "失败类型"
    ],
    "scenarios": [
      {
        "topic": "整理产品原型与人机评价的证据",
        "procedure": "按使用场景列出动作与障碍，在相同任务下比较原型迭代。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "顺序效应可能让第二次操作更快，分组调换体验顺序。"
      }
    ],
    "checks": [
      "任务与用户组能否定位到同一份原始材料？",
      "调整原型版本的口径后，失败类型的解释是否仍然成立？"
    ],
    "example": "抽取一条任务记录，沿“任务 → 用户组 → 原型版本 → 操作路径 → 完成时间 → 失败类型”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "AAPOR / WAPOR · 比较调查质量工作组报告",
        "url": "https://aapor.org/wp-content/uploads/2022/11/AAPOR-WAPOR-Task-Force-Report-on-Quality-in-Comparative-Surveys_Full-Report.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "Kohavi · 在线对照实验课程材料",
        "url": "https://www.exp-platform.com/Documents/2014-10-11MITCodeKohaviExP.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 工业设计 · 产品原型与人机评价\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理产品原型与人机评价底稿\n\n按使用场景列出动作与障碍，在相同任务下比较原型迭代。用[空白表格](assets/worksheet.csv)记录任务、用户组、原型版本、操作路径、完成时间、失败类型。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究产品原型与人机评价时，如何从任务追溯到失败类型，哪些记录不能直接比较？ 抽取一条任务记录，沿“任务 → 用户组 → 原型版本 → 操作路径 → 完成时间 → 失败类型”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n顺序效应可能让第二次操作更快，分组调换体验顺序。以任务为索引，单列失败类型和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "信息安全": {
    "aliases": [
      "网络信息安全"
    ],
    "discipline": "信息安全",
    "skill": "paper-information-security",
    "focus": "信息治理与合规研究",
    "fields": [
      "制度版本",
      "数据类别",
      "责任角色",
      "授权依据",
      "保留周期",
      "审计记录"
    ],
    "deliverable": "信息治理与合规研究底稿",
    "question": "研究信息治理与合规研究时，如何从制度版本追溯到审计记录，哪些记录不能直接比较？",
    "queries": [
      "信息安全 AND 信息治理与合规研究",
      "信息治理与合规研究 AND 审计记录"
    ],
    "method": "从公开制度或获授权的脱敏记录整理数据生命周期和责任矩阵。",
    "risk": "区分制度承诺和实际执行证据，不把制度存在当成有效性证明。",
    "layout": "以制度版本为索引，单列审计记录和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "制度版本来源记录",
      "信息治理与合规研究工作表",
      "审计记录复核说明"
    ],
    "templateVariables": [
      "制度版本",
      "数据类别",
      "责任角色",
      "授权依据",
      "保留周期",
      "审计记录"
    ],
    "scenarios": [
      {
        "topic": "整理信息治理与合规研究的证据",
        "procedure": "从公开制度或获授权的脱敏记录整理数据生命周期和责任矩阵。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "区分制度承诺和实际执行证据，不把制度存在当成有效性证明。"
      }
    ],
    "checks": [
      "制度版本与数据类别能否定位到同一份原始材料？",
      "调整责任角色的口径后，审计记录的解释是否仍然成立？"
    ],
    "example": "抽取一条制度版本记录，沿“制度版本 → 数据类别 → 责任角色 → 授权依据 → 保留周期 → 审计记录”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "徐汇区重大行政决策公开专栏",
        "url": "https://www.xuhui.gov.cn/xxgk/portal/zdxzjc/titleList?menuCode=zdxzjcml2025&subject=5&year=2025",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "世界银行 成果衡量与影响评估",
        "url": "https://blogs.worldbank.org/zh/opendata/finding-the-signal-in-the-score--how-the-world-bank-group-is-ali",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 信息安全 · 信息治理与合规研究\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理信息治理与合规研究底稿\n\n从公开制度或获授权的脱敏记录整理数据生命周期和责任矩阵。用[空白表格](assets/worksheet.csv)记录制度版本、数据类别、责任角色、授权依据、保留周期、审计记录。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究信息治理与合规研究时，如何从制度版本追溯到审计记录，哪些记录不能直接比较？ 抽取一条制度版本记录，沿“制度版本 → 数据类别 → 责任角色 → 授权依据 → 保留周期 → 审计记录”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n区分制度承诺和实际执行证据，不把制度存在当成有效性证明。以制度版本为索引，单列审计记录和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "集成电路": {
    "aliases": [
      "集成电路设计"
    ],
    "discipline": "集成电路",
    "skill": "paper-integrated-circuits",
    "focus": "电路仿真与时序结果",
    "fields": [
      "电路模块",
      "模型版本",
      "工况",
      "输入向量",
      "输出时序",
      "延迟"
    ],
    "deliverable": "电路仿真与时序结果底稿",
    "question": "研究电路仿真与时序结果时，如何从电路模块追溯到延迟，哪些记录不能直接比较？",
    "queries": [
      "集成电路 AND 电路仿真与时序结果",
      "电路仿真与时序结果 AND 延迟"
    ],
    "method": "在相同模型与输入序列下比较逻辑功能和传播延迟，保留仿真波形。",
    "risk": "典型工况不能覆盖全部边界，注明模型有效范围与采样步长。",
    "layout": "以电路模块为索引，单列延迟和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "电路模块来源记录",
      "电路仿真与时序结果工作表",
      "延迟复核说明"
    ],
    "templateVariables": [
      "电路模块",
      "模型版本",
      "工况",
      "输入向量",
      "输出时序",
      "延迟"
    ],
    "scenarios": [
      {
        "topic": "整理电路仿真与时序结果的证据",
        "procedure": "在相同模型与输入序列下比较逻辑功能和传播延迟，保留仿真波形。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "典型工况不能覆盖全部边界，注明模型有效范围与采样步长。"
      }
    ],
    "checks": [
      "电路模块与模型版本能否定位到同一份原始材料？",
      "调整工况的口径后，延迟的解释是否仍然成立？"
    ],
    "example": "抽取一条电路模块记录，沿“电路模块 → 模型版本 → 工况 → 输入向量 → 输出时序 → 延迟”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "MIT 电路定律课程材料",
        "url": "https://ocw.mit.edu/courses/6-071j-introduction-to-electronics-signals-and-measurement-spring-2006/resources/03_kirchhoff1/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "MathWorks 时域响应指标",
        "url": "https://de.mathworks.com/help/control/ug/obtain-system-characteristics.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 集成电路 · 电路仿真与时序结果\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理电路仿真与时序结果底稿\n\n在相同模型与输入序列下比较逻辑功能和传播延迟，保留仿真波形。用[空白表格](assets/worksheet.csv)记录电路模块、模型版本、工况、输入向量、输出时序、延迟。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究电路仿真与时序结果时，如何从电路模块追溯到延迟，哪些记录不能直接比较？ 抽取一条电路模块记录，沿“电路模块 → 模型版本 → 工况 → 输入向量 → 输出时序 → 延迟”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n典型工况不能覆盖全部边界，注明模型有效范围与采样步长。以电路模块为索引，单列延迟和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "智能制造": {
    "aliases": [
      "数字化制造"
    ],
    "discipline": "智能制造",
    "skill": "paper-smart-manufacturing",
    "focus": "产线设备数据与工单",
    "fields": [
      "设备号",
      "工单号",
      "状态码",
      "时间戳",
      "合格数",
      "计划工时"
    ],
    "deliverable": "产线设备数据与工单底稿",
    "question": "研究产线设备数据与工单时，如何从设备号追溯到计划工时，哪些记录不能直接比较？",
    "queries": [
      "智能制造 AND 产线设备数据与工单",
      "产线设备数据与工单 AND 计划工时"
    ],
    "method": "按工单对齐设备状态与产出，拆分等待、换线、生产和停机时间。",
    "risk": "重发的设备消息先按序号去重，核对跨班次记录。",
    "layout": "以设备号为索引，单列计划工时和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "设备号来源记录",
      "产线设备数据与工单工作表",
      "计划工时复核说明"
    ],
    "templateVariables": [
      "设备号",
      "工单号",
      "状态码",
      "时间戳",
      "合格数",
      "计划工时"
    ],
    "scenarios": [
      {
        "topic": "整理产线设备数据与工单的证据",
        "procedure": "按工单对齐设备状态与产出，拆分等待、换线、生产和停机时间。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "重发的设备消息先按序号去重，核对跨班次记录。"
      }
    ],
    "checks": [
      "设备号与工单号能否定位到同一份原始材料？",
      "调整状态码的口径后，计划工时的解释是否仍然成立？"
    ],
    "example": "抽取一条设备号记录，沿“设备号 → 工单号 → 状态码 → 时间戳 → 合格数 → 计划工时”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "MQTT 协议规范入口",
        "url": "https://mqtt.org/mqtt-specification/",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "Google OR-Tools 作业车间调度",
        "url": "https://developers.google.com/optimization/scheduling/job_shop",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 智能制造 · 产线设备数据与工单\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理产线设备数据与工单底稿\n\n按工单对齐设备状态与产出，拆分等待、换线、生产和停机时间。用[空白表格](assets/worksheet.csv)记录设备号、工单号、状态码、时间戳、合格数、计划工时。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究产线设备数据与工单时，如何从设备号追溯到计划工时，哪些记录不能直接比较？ 抽取一条设备号记录，沿“设备号 → 工单号 → 状态码 → 时间戳 → 合格数 → 计划工时”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n重发的设备消息先按序号去重，核对跨班次记录。以设备号为索引，单列计划工时和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "网络与新媒体": {
    "aliases": [
      "新媒体传播"
    ],
    "discipline": "网络与新媒体",
    "skill": "paper-new-media",
    "focus": "平台内容与互动行为",
    "fields": [
      "作品编号",
      "平台",
      "采集时刻",
      "发布时长",
      "曝光量",
      "互动量"
    ],
    "deliverable": "平台内容与互动行为底稿",
    "question": "研究平台内容与互动行为时，如何从作品编号追溯到互动量，哪些记录不能直接比较？",
    "queries": [
      "网络与新媒体 AND 平台内容与互动行为",
      "平台内容与互动行为 AND 互动量"
    ],
    "method": "按发布后的相同观察时长统计互动，分开处理原创、转发和多平台复用。",
    "risk": "播放量不等于独立观众数，跨平台比较前核对指标定义。",
    "layout": "以作品编号为索引，单列互动量和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "作品编号来源记录",
      "平台内容与互动行为工作表",
      "互动量复核说明"
    ],
    "templateVariables": [
      "作品编号",
      "平台",
      "采集时刻",
      "发布时长",
      "曝光量",
      "互动量"
    ],
    "scenarios": [
      {
        "topic": "整理平台内容与互动行为的证据",
        "procedure": "按发布后的相同观察时长统计互动，分开处理原创、转发和多平台复用。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "播放量不等于独立观众数，跨平台比较前核对指标定义。"
      }
    ],
    "checks": [
      "作品编号与平台能否定位到同一份原始材料？",
      "调整采集时刻的口径后，互动量的解释是否仍然成立？"
    ],
    "example": "抽取一条作品编号记录，沿“作品编号 → 平台 → 采集时刻 → 发布时长 → 曝光量 → 互动量”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "Google Analytics · 用户获取与流量获取报告",
        "url": "https://support.google.com/analytics/answer/14731736?hl=zh-Hans",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "宾夕法尼亚大学 · Systematic and Random Disagreement and the Reliability of Nominal Data",
        "url": "https://repository.upenn.edu/entities/publication/01edc743-ca61-44fe-8eb0-37923026b390",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 网络与新媒体 · 平台内容与互动行为\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理平台内容与互动行为底稿\n\n按发布后的相同观察时长统计互动，分开处理原创、转发和多平台复用。用[空白表格](assets/worksheet.csv)记录作品编号、平台、采集时刻、发布时长、曝光量、互动量。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究平台内容与互动行为时，如何从作品编号追溯到互动量，哪些记录不能直接比较？ 抽取一条作品编号记录，沿“作品编号 → 平台 → 采集时刻 → 发布时长 → 曝光量 → 互动量”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n播放量不等于独立观众数，跨平台比较前核对指标定义。以作品编号为索引，单列互动量和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "审计学": {
    "aliases": [
      "审计"
    ],
    "discipline": "审计学",
    "skill": "paper-auditing",
    "focus": "公开审计报告分析",
    "fields": [
      "企业",
      "报告期",
      "审计意见",
      "关键事项",
      "相关附注",
      "文本依据"
    ],
    "deliverable": "公开审计报告分析底稿",
    "question": "研究公开审计报告分析时，如何从企业追溯到文本依据，哪些记录不能直接比较？",
    "queries": [
      "审计学 AND 公开审计报告分析",
      "公开审计报告分析 AND 文本依据"
    ],
    "method": "从年报定位审计意见和关键事项，按年度追踪披露内容与科目变化。",
    "risk": "关键审计事项不是非标准意见，不能仅据事项数量断定错报。",
    "layout": "以企业为索引，单列文本依据和出处。引文保留页码或时间码，分开记录材料与解释。",
    "materials": [
      "企业来源记录",
      "公开审计报告分析工作表",
      "文本依据复核说明"
    ],
    "templateVariables": [
      "企业",
      "报告期",
      "审计意见",
      "关键事项",
      "相关附注",
      "文本依据"
    ],
    "scenarios": [
      {
        "topic": "整理公开审计报告分析的证据",
        "procedure": "从年报定位审计意见和关键事项，按年度追踪披露内容与科目变化。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "关键审计事项不是非标准意见，不能仅据事项数量断定错报。"
      }
    ],
    "checks": [
      "企业与报告期能否定位到同一份原始材料？",
      "调整审计意见的口径后，文本依据的解释是否仍然成立？"
    ],
    "example": "抽取一条企业记录，沿“企业 → 报告期 → 审计意见 → 关键事项 → 相关附注 → 文本依据”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "巨潮资讯 · 威帝股份 2025 年年度报告",
        "url": "https://www.cninfo.com.cn/new/disclosure/detail?announcementId=1225259149&announcementTime=2026-04-30&orgId=9900023114&stockCode=603023",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "财政部 · 企业会计准则第 1 号——存货",
        "url": "http://kjs.mof.gov.cn/zt/kjzzss/kuaijizhunzeshishi/200806/t20080618_46216.htm",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 审计学 · 公开审计报告分析\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理公开审计报告分析底稿\n\n从年报定位审计意见和关键事项，按年度追踪披露内容与科目变化。用[空白表格](assets/worksheet.csv)记录企业、报告期、审计意见、关键事项、相关附注、文本依据。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究公开审计报告分析时，如何从企业追溯到文本依据，哪些记录不能直接比较？ 抽取一条企业记录，沿“企业 → 报告期 → 审计意见 → 关键事项 → 相关附注 → 文本依据”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n关键审计事项不是非标准意见，不能仅据事项数量断定错报。以企业为索引，单列文本依据和出处。引文保留页码或时间码，分开记录材料与解释。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "碳中和科学与工程": {
    "aliases": [
      "碳中和研究"
    ],
    "discipline": "碳中和科学与工程",
    "skill": "paper-carbon",
    "focus": "排放核算与边界",
    "fields": [
      "活动来源",
      "统计边界",
      "活动量",
      "排放因子来源",
      "年度",
      "排放单位"
    ],
    "deliverable": "排放核算与边界底稿",
    "question": "研究排放核算与边界时，如何从活动来源追溯到排放单位，哪些记录不能直接比较？",
    "queries": [
      "碳中和科学与工程 AND 排放核算与边界",
      "排放核算与边界 AND 排放单位"
    ],
    "method": "按活动量和因子口径分项估算，标注地域、适用年份和系数出处。",
    "risk": "核查范围重复与单位换算，模拟值与实际清单分别呈现。",
    "layout": "以活动来源为索引，单列排放单位和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "活动来源来源记录",
      "排放核算与边界工作表",
      "排放单位复核说明"
    ],
    "templateVariables": [
      "活动来源",
      "统计边界",
      "活动量",
      "排放因子来源",
      "年度",
      "排放单位"
    ],
    "scenarios": [
      {
        "topic": "整理排放核算与边界的证据",
        "procedure": "按活动量和因子口径分项估算，标注地域、适用年份和系数出处。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "核查范围重复与单位换算，模拟值与实际清单分别呈现。"
      }
    ],
    "checks": [
      "活动来源与统计边界能否定位到同一份原始材料？",
      "调整活动量的口径后，排放单位的解释是否仍然成立？"
    ],
    "example": "抽取一条活动来源记录，沿“活动来源 → 统计边界 → 活动量 → 排放因子来源 → 年度 → 排放单位”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "SUMO 道路车辆排放统计",
        "url": "https://sumo.dlr.de/userdoc/Simulation/Output/Lane-_or_Edge-based_Emissions_Measures.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "NIST TN1297 测量不确定度",
        "url": "https://nvlpubs.nist.gov/nistpubs/Legacy/TN/nbstechnicalnote1297-1993.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 碳中和科学与工程 · 排放核算与边界\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理排放核算与边界底稿\n\n按活动量和因子口径分项估算，标注地域、适用年份和系数出处。用[空白表格](assets/worksheet.csv)记录活动来源、统计边界、活动量、排放因子来源、年度、排放单位。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究排放核算与边界时，如何从活动来源追溯到排放单位，哪些记录不能直接比较？ 抽取一条活动来源记录，沿“活动来源 → 统计边界 → 活动量 → 排放因子来源 → 年度 → 排放单位”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n核查范围重复与单位换算，模拟值与实际清单分别呈现。以活动来源为索引，单列排放单位和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "智慧城市与空间规划": {
    "aliases": [
      "城市规划"
    ],
    "discipline": "智慧城市与空间规划",
    "skill": "paper-urban-planning",
    "focus": "公共设施空间可达性",
    "fields": [
      "设施类别",
      "服务区域",
      "人口基数",
      "交通方式",
      "时间阈值",
      "边界年份"
    ],
    "deliverable": "公共设施空间可达性底稿",
    "question": "研究公共设施空间可达性时，如何从设施类别追溯到边界年份，哪些记录不能直接比较？",
    "queries": [
      "智慧城市与空间规划 AND 公共设施空间可达性",
      "公共设施空间可达性 AND 边界年份"
    ],
    "method": "统一人口网格与路网年度，按出行方式绘制不同时间阈值的覆盖范围。",
    "risk": "直线距离不能直接当作实际路程，核查跨界服务与重复覆盖。",
    "layout": "以设施类别为索引，单列边界年份和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "设施类别来源记录",
      "公共设施空间可达性工作表",
      "边界年份复核说明"
    ],
    "templateVariables": [
      "设施类别",
      "服务区域",
      "人口基数",
      "交通方式",
      "时间阈值",
      "边界年份"
    ],
    "scenarios": [
      {
        "topic": "整理公共设施空间可达性的证据",
        "procedure": "统一人口网格与路网年度，按出行方式绘制不同时间阈值的覆盖范围。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "直线距离不能直接当作实际路程，核查跨界服务与重复覆盖。"
      }
    ],
    "checks": [
      "设施类别与服务区域能否定位到同一份原始材料？",
      "调整人口基数的口径后，边界年份的解释是否仍然成立？"
    ],
    "example": "抽取一条设施类别记录，沿“设施类别 → 服务区域 → 人口基数 → 交通方式 → 时间阈值 → 边界年份”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "联合国 城乡发展指标元数据",
        "url": "https://unstats.un.org/sdgs/metadata/files/Metadata-11-0a-01.pdf",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "国家统计局 第七次人口普查公报",
        "url": "https://www.stats.gov.cn/xxgk/sjfb/zxfb2020/202105/t20210511_1817197.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 智慧城市与空间规划 · 公共设施空间可达性\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理公共设施空间可达性底稿\n\n统一人口网格与路网年度，按出行方式绘制不同时间阈值的覆盖范围。用[空白表格](assets/worksheet.csv)记录设施类别、服务区域、人口基数、交通方式、时间阈值、边界年份。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究公共设施空间可达性时，如何从设施类别追溯到边界年份，哪些记录不能直接比较？ 抽取一条设施类别记录，沿“设施类别 → 服务区域 → 人口基数 → 交通方式 → 时间阈值 → 边界年份”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n直线距离不能直接当作实际路程，核查跨界服务与重复覆盖。以设施类别为索引，单列边界年份和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  },
  "具身智能": {
    "aliases": [
      "具身智能研究"
    ],
    "discipline": "具身智能",
    "skill": "paper-embodied-intelligence",
    "focus": "仿真交互任务评测",
    "fields": [
      "场景编号",
      "初始状态",
      "感知输入",
      "模型版本",
      "随机种子",
      "完成条件"
    ],
    "deliverable": "仿真交互任务评测底稿",
    "question": "研究仿真交互任务评测时，如何从场景编号追溯到完成条件，哪些记录不能直接比较？",
    "queries": [
      "具身智能 AND 仿真交互任务评测",
      "仿真交互任务评测 AND 完成条件"
    ],
    "method": "在教学仿真内固定初始状态和任务成功条件，比较训练内外场景。",
    "risk": "同一场景的随机扰动不能替代新场景验证，记录全部失败回合。",
    "layout": "以场景编号为索引，单列完成条件和出处。图表注明单位、版本与工况，原始记录和派生量分列。",
    "materials": [
      "场景编号来源记录",
      "仿真交互任务评测工作表",
      "完成条件复核说明"
    ],
    "templateVariables": [
      "场景编号",
      "初始状态",
      "感知输入",
      "模型版本",
      "随机种子",
      "完成条件"
    ],
    "scenarios": [
      {
        "topic": "整理仿真交互任务评测的证据",
        "procedure": "在教学仿真内固定初始状态和任务成功条件，比较训练内外场景。"
      },
      {
        "topic": "检查结论适用条件",
        "procedure": "同一场景的随机扰动不能替代新场景验证，记录全部失败回合。"
      }
    ],
    "checks": [
      "场景编号与初始状态能否定位到同一份原始材料？",
      "调整感知输入的口径后，完成条件的解释是否仍然成立？"
    ],
    "example": "抽取一条场景编号记录，沿“场景编号 → 初始状态 → 感知输入 → 模型版本 → 随机种子 → 完成条件”回查。遇到无法核实的环节就标明缺口。",
    "references": [
      {
        "name": "ROS 2 tf2 坐标系",
        "url": "https://docs.ros.org/en/rolling/ROS-Framework/interfaces/Working-with-interfaces/About-Tf2/About-Tf2.html",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      },
      {
        "name": "scikit-learn 数据泄漏与常见误区",
        "url": "https://scikit-learn.org/dev/_sources/common_pitfalls.rst.txt",
        "use": "按题目核查资料的定义、适用范围与版本。",
        "basis": "公开检索摘要与入口，正式引用前须回查原文",
        "checked": "2026-12-14"
      }
    ],
    "instructions": "# 具身智能 · 仿真交互任务评测\n\n先读[专业知识库](references/knowledge.json)，核对实际专业和任务书。若题目属于同类其他方向，只取适用步骤，补查该方向规范与直接证据。参考入口供检索，不能充当已读论文。\n\n## 整理仿真交互任务评测底稿\n\n在教学仿真内固定初始状态和任务成功条件，比较训练内外场景。用[空白表格](assets/worksheet.csv)记录场景编号、初始状态、感知输入、模型版本、随机种子、完成条件。附原始来源与定位，区分实测、文献、模拟和作者推断。资料不足时交付缺项清单和验证方法，不填造数值或代写提交稿。\n\n## 练习问题\n\n研究仿真交互任务评测时，如何从场景编号追溯到完成条件，哪些记录不能直接比较？ 抽取一条场景编号记录，沿“场景编号 → 初始状态 → 感知输入 → 模型版本 → 随机种子 → 完成条件”回查。遇到无法核实的环节就标明缺口。\n\n## 复核\n\n同一场景的随机扰动不能替代新场景验证，记录全部失败回合。以场景编号为索引，单列完成条件和出处。图表注明单位、版本与工况，原始记录和派生量分列。先给出一个能回到原始材料的例子，再列出限制和需要作者确认的判断。"
  }
};

const $=id=>root.getElementById(id),key='research';let db=read(),current=db.projects[0]||null,snapshot=localStorage.getItem(key);
let activeTab='roadmap',editingMeta=!current,fileCatFilter='全部',noteCatFilter='全部',openStageId='',editingFileId='',openFileMenuId='',openNoteMenuId='',logStageTouched=false;
const SUB_TAB_LABELS={outline:'提纲与数据',sources:'文献库',quality:'查重与验收',logs:'进度记录'};
function sync(){
 const old=current;db=read();snapshot=localStorage.getItem(key);
 current=old?.id==='new'?old:db.projects.find(p=>p.id===old?.id)||db.projects[0]||null;
 if(!current)editingMeta=true;
 if(old?.draft?.sha256!==current?.draft?.sha256||old?.id!==current?.id){
  for(const k of ['reportForm','draftForm','browserForm'])$(k)?.reset()
 }
 if(current&&current.id!=='new')fillMetaForm(current);
 render()
}
window.addEventListener('storage',e=>{if(e.key===key)sync()})
if(typeof channel!=='undefined')channel.addEventListener('message',e=>{if(e.data?.op==='research-change'&&snapshot!==localStorage.getItem(key))sync()});
function save(){
 if(snapshot!==localStorage.getItem(key)){sync();alert('其他窗口或 AI 更新了项目。本次更改未保存，请核对后重试。');return}
 try{PaperExperience.sync(db,JSON.parse(snapshot||'{}'));const data=JSON.stringify(db);localStorage.setItem(key,data);window.savePaperArchive?.('研究项目编辑');snapshot=data}
 catch(err){sync();alert('保存失败，请先导出资料并检查本机存储空间。');return}
 render()
}
function esc(x){return String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function mk(parent,tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;parent.append(n);return n}
function fmtSize(n){if(!n)return '0 KB';return n>=1024*1024?(n/1024/1024).toFixed(1)+' MB':Math.max(1,Math.ceil(n/1024))+' KB'}
function fmtTime(iso){if(!iso)return '';try{const d=new Date(iso);return d.toLocaleDateString()+' '+d.toTimeString().slice(0,5)}catch{return String(iso).slice(0,16)}}

function setWorkspaceTab(name){
 activeTab=name;
 root.querySelectorAll('#wsTabs button[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===name)));
 root.querySelectorAll('#moreToolsMenu button[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===name)));
 const isSub=Object.hasOwn(SUB_TAB_LABELS,name);
 $('moreToolsBtn').setAttribute('aria-pressed',String(isSub));
 $('activeSubBadge').hidden=!isSub;
 if(isSub)$('activeSubBadge').textContent=SUB_TAB_LABELS[name];
 $('moreToolsMenu').hidden=true;$('moreToolsBtn').setAttribute('aria-expanded','false');
 for(const t of ['roadmap','kb','outline','sources','quality','logs'])$('tab-'+t).hidden=t!==name;
}
root.querySelectorAll('#wsTabs button[data-tab], #moreToolsMenu button[data-tab]').forEach(b=>b.onclick=()=>setWorkspaceTab(b.dataset.tab));
$('moreToolsBtn').onclick=()=>{
 const open=$('moreToolsMenu').hidden;
 $('moreToolsMenu').hidden=!open;$('moreToolsBtn').setAttribute('aria-expanded',String(open));
};
$('moreMenuBtn').onclick=()=>{
 const open=$('moreMenu').hidden;
 $('moreMenu').hidden=!open;$('moreMenuBtn').setAttribute('aria-expanded',String(open));
};
$('openSearchBtn').onclick=()=>{
 $('moreMenu').hidden=true;$('moreMenuBtn').setAttribute('aria-expanded','false');
 $('wsSearchWrap').hidden=false;$('wsGlobalSearch').focus();
};
$('dockOpenKB').onclick=()=>setWorkspaceTab('kb');
const toggleInst=()=>{
 const open=$('instEditor').hidden;
 $('instEditor').hidden=!open;$('instPreview').hidden=open;
 $('toggleInstEdit').textContent=open?'收起':'编辑';
 if(open)$('quickInstructions').focus();
};
$('toggleInstEdit').onclick=toggleInst;
$('instPreview').onclick=toggleInst;
$('toggleOutlineAdd').onclick=()=>{$('outlineForm').hidden=!$('outlineForm').hidden;if(!$('outlineForm').hidden){$('dataForm').hidden=true;$('chapter').focus()}};
$('toggleDataAdd').onclick=()=>{$('dataForm').hidden=!$('dataForm').hidden;if(!$('dataForm').hidden){$('outlineForm').hidden=true;$('varName').focus()}};
$('toggleSourceAdd').onclick=()=>{$('sourceForm').hidden=!$('sourceForm').hidden;if(!$('sourceForm').hidden){$('zoteroPanel').hidden=true;$('sourceTitle').focus()}};
let zoteroMode='local';
$('toggleZotero').onclick=()=>{$('zoteroPanel').hidden=!$('zoteroPanel').hidden;if(!$('zoteroPanel').hidden)$('sourceForm').hidden=true};
$('toggleKbLink').onclick=()=>{$('kbLinkForm').hidden=!$('kbLinkForm').hidden;if(!$('kbLinkForm').hidden)$('kbLinkUrl').focus()};
$('kbLinkForm').onsubmit=e=>{
 e.preventDefault();if(!current||current.id==='new')return;
 const rawUrl=$('kbLinkUrl').value.trim();if(!rawUrl)return;
 let url=rawUrl;if(!/^https?:\/\//i.test(url))url='https://'+url;
 let host='';try{host=new URL(url).hostname}catch{return alert('请输入有效网址')}
 const title=$('kbLinkTitle').value.trim()||host;
 const asRef=$('kbLinkAsRef').checked||/doi\.org|cnki|arxiv|sciencedirect|springer|ieee|wanfang|cqvip|scholar|nature\.com|wiley/i.test(url);
 if(asRef){
  const doiMatch=url.match(/10\.\d{4,9}\/\S+/i);
  db.sources.unshift({id:crypto.randomUUID(),project:current.title,title,authors:'',year:null,doi:doiMatch?doiMatch[0]:'',url,note:'从资料库添加的文献链接',verified:false,importedAt:new Date().toISOString()});
 }else{
  db.notes.unshift({id:crypto.randomUUID(),project:current.title,title,category:'案例资料',tags:['链接'],sourceRef:url,content:'参考链接：'+url,pinned:false,created:new Date().toISOString(),updated:new Date().toISOString()});
 }
 $('kbLinkForm').reset();$('kbLinkForm').hidden=true;save();
 $('handoff').textContent='已保存链接「'+title+'」到'+(asRef?'文献库':'知识笔记');
};

// Interactive Stage Progress Slider + Unified 3-in-1 Intake Queue
let INIT_STEPS=[];
let projCatFilter='all';
function buildInitSteps(cat='thesis'){
 const meta=PROJECT_CATEGORIES[cat]||PROJECT_CATEGORIES.thesis;
 const stages=meta.stages;
 const steps=[{id:'',short:'刚开始',badge:'刚开始 · 从「'+stages[0].name+'」做起',hint:'支持拖放学校模板、任务要求、资料文档或文献，或先跳过'}];
 for(let i=0;i<stages.length-1;i++){
  const s=stages[i],nxt=stages[i+1];
  steps.push({id:s.id,short:s.short||s.name.slice(0,2),badge:'已完成 '+(i+1)+'/'+stages.length+' · '+s.name+'（进入'+nxt.name+'）',hint:'可拖放「'+s.name+'」已有文件、参考资料或初稿（选填）'});
 }
 return steps;
}
let initQueue=[];
function guessFileCategory(name){
 if(window.paperFiles){const r=window.paperFiles.classify(name);return {cat:r.category,isBib:r.isBib}}
 return {cat:'其他资料',isBib:false};
}
function refreshInitSliderForCategory(cat='thesis',resetIdx=true){
 INIT_STEPS=buildInitSteps(cat);
 const sel=$('startStage');sel.replaceChildren();
 for(const s of INIT_STEPS)sel.add(new Option(s.short,s.id));
 $('startStageRange').max=String(Math.max(1,INIT_STEPS.length-1));
 $('stageTicks').style.gridTemplateColumns='repeat('+INIT_STEPS.length+',minmax(0,1fr))';
 setInitStep(resetIdx?0:Number($('startStageRange').value)||0,false);
}
function setInitStep(idx,autoOpen=true){
 if(!INIT_STEPS.length)INIT_STEPS=buildInitSteps($('projectCategory')?.value||'thesis');
 const n=Math.max(0,Math.min(INIT_STEPS.length-1,Number(idx)||0));
 const step=INIT_STEPS[n];
 $('startStageRange').value=String(n);
 $('startStageRange').style.setProperty('--pct',INIT_STEPS.length>1?Math.round(n/(INIT_STEPS.length-1)*100)+'%':'0%');
 $('startStage').value=step.id;
 $('startStageLabel').textContent=step.badge;
 $('initDropHint').textContent=step.hint;
 const box=$('stageTicks');box.replaceChildren();
 INIT_STEPS.forEach((s,i)=>{
  const b=mk(box,'button','','sp-tick'+(i<n?' done':i===n?' active':''));b.type='button';
  mk(b,'i','');mk(b,'span',s.short);
  b.onclick=()=>setInitStep(i,true);
 });
 if(autoOpen&&n>0)$('initFilesFold').open=true;
}
$('startStageRange').oninput=()=>setInitStep($('startStageRange').value,true);
$('startStage').onchange=()=>{const i=INIT_STEPS.findIndex(s=>s.id===$('startStage').value);setInitStep(i<0?0:i,true)};
$('projectCategory').onchange=()=>{
 const cat=$('projectCategory').value||'thesis';
 const meta=PROJECT_CATEGORIES[cat]||PROJECT_CATEGORIES.thesis;
 if(current?.id==='new'||!current){
  if([...$('degree').options].some(o=>o.value===meta.defaultDegree))$('degree').value=meta.defaultDegree;
  refreshInitSliderForCategory(cat,true);
 }
};
$('degree').onchange=()=>{
 const cat=inferCategory('',$('degree').value,$('title').value);
 if($('projectCategory').value!==cat){
  $('projectCategory').value=cat;
  if(current?.id==='new'||!current)refreshInitSliderForCategory(cat,true);
 }
};
refreshInitSliderForCategory('thesis',true);

function setIntakeTab(mode){
 root.querySelectorAll('#initIntakeTabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.intake===mode)));
 $('intakePaneFile').hidden=mode!=='file';
 $('intakePaneText').hidden=mode!=='text';
 $('intakePaneLink').hidden=mode!=='link';
}
root.querySelectorAll('#initIntakeTabs button').forEach(b=>b.onclick=()=>setIntakeTab(b.dataset.intake));

function renderInitQueue(){
 const box=$('initQueue');box.replaceChildren();
 const badge=$('intakeCountBadge');
 badge.hidden=!initQueue.length;
 badge.textContent='已添加 '+initQueue.length+' 项';
 for(const item of initQueue){
  const row=mk(box,'div','','q-item');
  const main=mk(row,'div','','q-item-main');
  if(item.kind==='file'){
   mk(main,'b','📎 '+item.file.name);
   mk(main,'small',fmtSize(item.file.size)+(item.category==='初稿 / 修订稿'?' · 保存后自动登记稿件指纹':item.isBib?' · 保存后自动解析入文献库':item.category==='参考文献原文'?' · 保存后关联文献卡片':''));
   if(!item.isBib){
    const sel=mk(row,'select','');sel.setAttribute('aria-label',item.file.name+'分类');
    for(const c of FILE_CATS)sel.add(new Option(c,c));
    sel.value=FILE_CATS.includes(item.category)?item.category:'其他资料';
    sel.onchange=()=>{item.category=sel.value;renderInitQueue()};
   }else{
    mk(row,'span','Zotero 题录','pill');
   }
  }else if(item.kind==='text'){
   mk(main,'b','📝 '+item.title);
   mk(main,'small',(item.category==='bibliography'?'参考文献题录':'知识笔记 · '+item.category)+' · '+item.content.slice(0,55)+(item.content.length>55?'…':''));
  }else if(item.kind==='link'){
   mk(main,'b','🔗 '+item.title);
   mk(main,'small',(item.asRef?'文献卡片':'参考链接')+' · '+item.url);
  }
  const rm=mk(row,'button','×','q-remove');rm.type='button';rm.title='移除';
  rm.onclick=()=>{initQueue=initQueue.filter(x=>x.id!==item.id);renderInitQueue()};
 }
}
function queueFiles(fileList){
 for(const f of Array.from(fileList||[])){
  if(initQueue.some(x=>x.kind==='file'&&x.file.name===f.name&&x.file.size===f.size))continue;
  const g=guessFileCategory(f.name);
  initQueue.push({kind:'file',id:crypto.randomUUID(),file:f,category:g.cat,isBib:g.isBib});
 }
 renderInitQueue();
}
function flushInitText(){
 const content=$('initPasteBody').value.trim();if(!content)return false;
 const cat=$('initPasteCat').value||'写作规范';
 const autoBib=cat==='bibliography'||/^@[a-zA-Z]+\s*[{(]|^TY\s{1,2}-/m.test(content);
 const title=$('initPasteTitle').value.trim()||content.split(/\r?\n/)[0].replace(/^#+\s*/,'').slice(0,40)||'粘贴资料';
 initQueue.push({kind:'text',id:crypto.randomUUID(),title,category:autoBib?'bibliography':cat,content});
 $('initPasteTitle').value='';$('initPasteBody').value='';renderInitQueue();return true;
}
function flushInitLinks(){
 const lines=$('initLinkInput').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(!lines.length)return false;
 const forceRef=$('initLinkAsRef').checked;
 for(const line of lines){
  const parts=line.split(/[|｜\t]/).map(s=>s.trim());
  let title='',rawUrl='';
  if(parts.length>=2){title=parts[0];rawUrl=parts[1]}else{rawUrl=parts[0]}
  if(!rawUrl)continue;
  let url=rawUrl;if(!/^https?:\/\//i.test(url))url='https://'+url;
  let host='';try{host=new URL(url).hostname}catch{continue}
  const asRef=forceRef||/doi\.org|cnki|arxiv|sciencedirect|springer|ieee|wanfang|cqvip|scholar|nature\.com|wiley/i.test(url);
  initQueue.push({kind:'link',id:crypto.randomUUID(),title:title||host,url,asRef});
 }
 $('initLinkInput').value='';renderInitQueue();return true;
}
const initAnyInput=$('initAnyFiles');
initAnyInput.onchange=()=>{queueFiles(initAnyInput.files);initAnyInput.value=''};
const initDZ=$('initDropZone');
initDZ.ondragover=e=>{e.preventDefault();initDZ.classList.add('dragover')};
initDZ.ondragleave=()=>initDZ.classList.remove('dragover');
initDZ.ondrop=e=>{e.preventDefault();initDZ.classList.remove('dragover');if(e.dataTransfer?.files?.length)queueFiles(e.dataTransfer.files)};
$('addInitTextBtn').onclick=()=>flushInitText();
$('addInitLinkBtn').onclick=()=>flushInitLinks();

function fillMetaForm(p){
 const cat=p?inferCategory(p.category,p.degree,p.title):'thesis';
 $('title').value=p?.title||'';$('projectCategory').value=cat;
 const deg=p?.degree||PROJECT_CATEGORIES[cat].defaultDegree;
 if(![...$('degree').options].some(o=>o.value===deg))$('degree').add(new Option(deg,deg));
 $('degree').value=deg;$('discipline').value=p?.discipline||'';
 $('words').value=p?.words||'';$('deadline').value=p?.deadline||'';$('methods').value=p?.methods||'';
 $('instructions').value=p?.instructions||'';
}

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

function renderSidebar(){
 const tabs=$('projCatTabs');
 const counts={all:db.projects.length};
 for(const p of db.projects){ensureProject(p);counts[p.category]=(counts[p.category]||0)+1}
 if(projCatFilter!=='all'&&!counts[projCatFilter])projCatFilter='all';
 tabs.replaceChildren();
 if(db.projects.length){
  const entries=[['all','全部 '+counts.all],...Object.values(PROJECT_CATEGORIES).filter(c=>counts[c.key]).map(c=>[c.key,c.short+' '+counts[c.key]])];
  for(const [k,label] of entries){
   const tb=mk(tabs,'button',label,'cat-tab');tb.type='button';tb.setAttribute('aria-pressed',String(projCatFilter===k));
   tb.onclick=()=>{projCatFilter=k;renderSidebar()};
  }
 }
 const box=$('projects');box.replaceChildren();
 const visible=db.projects.filter(p=>projCatFilter==='all'||p.category===projCatFilter);
 $('empty').hidden=visible.length>0;
 for(const p of visible){
  ensureProject(p);
  const meta=PROJECT_CATEGORIES[p.category]||PROJECT_CATEGORIES.thesis;
  const prog=stageProgress(p);
  const b=mk(box,'button','','proj-item'+(p.id===current?.id?' selected':''));b.type='button';
  mk(b,'span',meta.short,'proj-cat-badge');
  mk(b,'b',p.title);
  const m=mk(b,'div','','proj-meta');
  mk(m,'span',prog.currentStage?.name||'已完成');
  mk(m,'span',prog.percent+'%');
  b.onclick=()=>select(p);
 }
}

function renderHero(p){
 ensureProject(p);
 const meta=PROJECT_CATEGORIES[p.category]||PROJECT_CATEGORIES.thesis;
 const prog=stageProgress(p);
 $('wsTitle').textContent=p.title;
 const sub=[meta.label,p.degree!==meta.label&&p.degree!==meta.defaultDegree?p.degree:'',p.discipline,p.words?p.words+' 字':'',p.deadline?'截止 '+p.deadline:''].filter(Boolean).join(' · ');
 $('wsSubline').textContent=sub||'在右上角「⋯」补充专业、字数或截止日期';
 if($('wsRoadTitle'))$('wsRoadTitle').textContent=meta.roadmapTitle;
 if($('stagePresetSwitch'))$('stagePresetSwitch').value=p.category;
 $('wsCurrentStage').textContent=(prog.currentStage?.name||'全部完成')+' · '+prog.done+' / '+prog.total;
 $('wsProgressText').textContent=prog.percent+'%';
 $('wsProgressFill').style.width=prog.percent+'%';

 const projFiles=db.kbFiles.filter(x=>x.project===p.title);
 const notes=db.notes.filter(x=>x.project===p.title).length;
 const sources=db.sources.filter(x=>x.project===p.title).length;
 if(projFiles.length){
  const grouped=window.paperFiles?window.paperFiles.groupOrder(projFiles,f=>f.category):[];
  const breakdown=grouped.slice(0,4).map(g=>g.category+' '+g.items.length).join(' · ')+(grouped.length>4?' 等':'');
  $('dockFilesSummary').textContent=projFiles.length+' 份文件（'+breakdown+'）'+(notes?' · '+notes+' 条笔记':'')+(sources?' · '+sources+' 篇文献':'');
 }else{
  $('dockFilesSummary').textContent='0 份文件 · '+notes+' 条笔记'+(sources?' · '+sources+' 篇文献':'');
 }
 $('instPreview').textContent=p.instructions?.trim()||'点击添加学校排版、引用规范或导师要求，AI 每次写作都会自动遵循。';
}

function renderRoadmap(p){
 $('quickInstructions').value=p.instructions||'';
 const logSel=$('logStage'),prevSel=logSel.value;logSel.replaceChildren();
 for(const s of p.stages)logSel.add(new Option(s.name,s.id));
 const prog=stageProgress(p);
 logSel.value=(logStageTouched&&[...logSel.options].some(o=>o.value===prevSel))?prevSel:(prog.currentStage?.id||p.stages[0]?.id||'');
 logSel.onchange=()=>{logStageTouched=true};

 const list=$('stageList');list.replaceChildren();
 const statusLabel={todo:'待开始',doing:'进行中',done:'已完成'};
 const nextStatus={todo:'doing',doing:'done',done:'todo'};
 p.stages.forEach((s)=>{
  const isOpen=openStageId===s.id;
  const row=mk(list,'div','','stage-row is-'+s.status+(isOpen?' is-open':''));
  const main=mk(row,'div','','stage-main');
  const chk=mk(main,'button',s.status==='done'?'✓':s.status==='doing'?'●':'','stage-check');
  chk.type='button';chk.title='切换状态：'+statusLabel[s.status];chk.setAttribute('aria-label',s.name+' '+statusLabel[s.status]);
  chk.onclick=e=>{
   e.stopPropagation();
   s.status=nextStatus[s.status];s.updatedAt=new Date().toISOString();
   const pr=stageProgress(p);p.status=pr.done===pr.total?'已完成':pr.done>0||p.stages.some(x=>x.status==='doing')?'进行中':'未开始';
   p.logs.unshift({id:crypto.randomUUID(),at:s.updatedAt,stageId:s.id,stageName:s.name,text:'阶段状态更新为「'+statusLabel[s.status]+'」'});
   p.logs=p.logs.slice(0,80);save();
  };
  mk(main,'span',s.name,'stage-name');
  mk(main,'span',statusLabel[s.status],'stage-pill');
  main.onclick=()=>{openStageId=isOpen?'':s.id;renderRoadmap(p)};

  if(isOpen){
   const det=mk(row,'div','','stage-detail');
   if(s.desc)mk(det,'small',s.desc);
   const bar=mk(det,'div','','stage-detail-bar');
   const sel=mk(bar,'select','');sel.setAttribute('aria-label',s.name+'状态');
   for(const [k,v] of Object.entries(statusLabel))sel.add(new Option(v,k));
   sel.value=s.status;
   sel.onchange=()=>{
    s.status=sel.value;s.updatedAt=new Date().toISOString();
    const pr=stageProgress(p);p.status=pr.done===pr.total?'已完成':pr.done>0||p.stages.some(x=>x.status==='doing')?'进行中':'未开始';
    p.logs.unshift({id:crypto.randomUUID(),at:s.updatedAt,stageId:s.id,stageName:s.name,text:'阶段状态更新为「'+statusLabel[s.status]+'」'});
    p.logs=p.logs.slice(0,80);save();
   };
   const go=mk(bar,'button','推进此步 →','soft sm');go.type='button';go.onclick=()=>handoffToWriting(s,true);
   const nIn=mk(det,'textarea','');nIn.rows=2;nIn.placeholder='阶段备注、导师反馈或待办…';nIn.value=s.note||'';
   const dIn=mk(det,'input','');dIn.placeholder='交付物记录（如 开题报告_v2.docx）';dIn.value=s.deliverables||'';
   const foot=mk(det,'div','','ws-inline-between');
   const left=mk(foot,'div','');
   if(p.stages.length>1){
    const del=mk(left,'button','删除阶段','danger sm');del.type='button';
    del.onclick=()=>{if(del.textContent==='删除阶段'){del.textContent='确认删除';return}p.stages=p.stages.filter(x=>x.id!==s.id);openStageId='';save()};
   }
   const sv=mk(foot,'button','保存备注','primary-sm');sv.type='button';
   sv.onclick=()=>{s.note=nIn.value.trim();s.deliverables=dIn.value.trim();s.updatedAt=new Date().toISOString();const arc=autoArchiveStageDeliverables(p,s.deliverables,s.name,s.note);openStageId='';save();if(arc)$('handoff').textContent='已保存备注，登记了 '+arc+' 条文件路径。未存副本的文件可在资料库导入。'};
  }
 });

 const logsBox=$('progressLogs');logsBox.replaceChildren();
 const exp=PaperExperience.list(p), hints=PaperExperience.recall(db,p).similar;
 const panel=mk(logsBox,'details',null,'log-item');
 mk(panel,'summary','项目经验 · '+exp.filter(x=>!x.disabled).length+' 条启用 · '+hints.length+' 条同类建议');
 mk(panel,'small','在进度中写下具体反馈，如“导师要求表题与表格同页”。关联项目写作时自动带入最近 8 条。停用和删除只影响经验库，原笔记与日志保留。');
 for(const hint of hints)mk(panel,'div','同类复核 · '+hint);
 for(const r of exp){
  const item=mk(panel,'div',null,'log-item');
  mk(item,'small',r.topic+' · '+r.kind+' · '+fmtTime(r.at)+' · '+r.count+' 次'+(r.disabled?' · 已停用':''));
  mk(item,'div',r.text);
  const buttons=mk(item,'div');
  for(const [label,act] of [[r.disabled?'恢复':'停用',r.disabled?'enable':'disable'],['删除','delete']]){
   const b=mk(buttons,'button',label,'soft sm');b.type='button';b.onclick=()=>{
    if(act==='delete'&&b.textContent==='删除'){b.textContent='确认删除';return}
    PaperExperience.change(p,r.id,act);save();const next=$('progressLogs').querySelector('details');if(next)next.open=true;
   };
  }
 }

 $('logCount').textContent='共 '+(p.logs?.length||0)+' 条';
 if(!p.logs?.length){mk(logsBox,'div','还没有进度记录，在概览底部输入一句话即可保存。','empty-hint');return}
 for(const l of p.logs.slice(0,40)){
  const row=mk(logsBox,'div','','log-item');
  mk(row,'small',fmtTime(l.at)+' · '+(l.stageName||'项目进展'));
  mk(row,'div',l.text);
 }
}

function renderKB(p){
 ensureProject(p);
 const files=db.kbFiles.filter(x=>x.project===p.title);
 const notes=db.notes.filter(x=>x.project===p.title);
 const kb=window.paperProjectKB;
 const selCount=kb?kb.selectedIds(p.title).filter(id=>files.some(f=>f.id===id&&f.hasBlob!==false)).length:0;
 const autoCount=files.filter(f=>f.autoArchived&&f.archived).length;
 $('kbAttachBadge').textContent=files.length?(files.length+' 份文件（'+PROJECT_CATEGORIES[p.category]?.short+'分区'+(autoCount?' · 含 '+autoCount+' 份自动归档':'')+(selCount?' · 已勾 '+selCount+' 份随批次发送':'')+'）'):'尚未导入文件（'+PROJECT_CATEGORIES[p.category]?.short+'分区）';

 // Category-specific core materials checklist (作业/报告不会出现“开题报告”等毕设清单)
 const checkBox=$('kbCoreChecklist');checkBox.replaceChildren();
 const coreCats=window.paperFiles?.coreCategoriesFor?window.paperFiles.coreCategoriesFor(p.category):((window.paperFiles?.CATEGORIES||[]).slice(0,5));
 for(const c of coreCats){
  const cnt=files.filter(f=>f.hasBlob!==false&&normFileCat(f.category)===c.key).length;
  const chip=mk(checkBox,'button',(cnt?'✓ ':'○ ')+c.key+(cnt?' ('+cnt+')':''),'core-chip'+(cnt?' has':''));
  chip.type='button';chip.title=cnt?'点击筛选「'+c.key+'」':'点击设为待上传分类：'+c.hint;
  chip.onclick=()=>{
   if(cnt){fileCatFilter=fileCatFilter===c.key?'全部':c.key;renderKB(p)}
   else{$('kbUploadCat').value=c.key;$('kbUploadStatus').textContent='当前预设分类：「'+c.key+'」（'+c.hint+'），直接拖入或点「＋ 导入文件」'}
  };
 }

 // Only show filter bar when 2+ files exist
 $('kbFileFilterBar').hidden=files.length<2;
 const fCats=$('kbFileCats');fCats.replaceChildren();
 const usedFCats=['全部',...FILE_CATS.filter(c=>files.some(f=>normFileCat(f.category)===c)||c===fileCatFilter)];
 for(const c of usedFCats){
  const b=mk(fCats,'button',c);b.type='button';b.setAttribute('aria-pressed',String(fileCatFilter===c));
  b.onclick=()=>{fileCatFilter=c;renderKB(p)};
 }
 const fq=$('kbFileSearch').value.trim().toLowerCase();
 const shownFiles=files.filter(f=>(fileCatFilter==='全部'||normFileCat(f.category)===fileCatFilter)&&(!fq||[f.name,normFileCat(f.category),f.localPath,f.stageName,f.note,f.excerpt,(f.tags||[]).join(' ')].join(' ').toLowerCase().includes(fq)));
 const fBox=$('kbFileList');fBox.replaceChildren();
 if(!shownFiles.length){
  mk(fBox,'div',files.length?'没有匹配的文件。':'把'+PROJECT_CATEGORIES[p.category]?.short+'相关模板、资料或成品拖进来，每次完成的交付物也会自动分类归档至此，与其他类型项目完全隔离。','empty-hint');
 }else{
  const groups=window.paperFiles?window.paperFiles.groupOrder(shownFiles,f=>f.category):[{category:'项目文件',items:shownFiles}];
  for(const g of groups){
   const folder=mk(fBox,'div','','kb-folder');
   const fhead=mk(folder,'div','','kb-folder-head');
   mk(fhead,'span',g.category);mk(fhead,'small',g.items.length+' 份');
   const listWrap=mk(folder,'div','','kb-folder-list');
   for(const f of g.items){
    const cat=normFileCat(f.category);
    const card=mk(listWrap,'div','','kb-item');
    const top=mk(card,'div','','kb-row-top');
    const left=mk(top,'div','','kb-title-col');
    const titleRow=mk(left,'div','','kb-title-line');
    mk(titleRow,'b',f.name);
    if(f.archived)mk(titleRow,'span','已存副本','kb-auto-badge');
    if(f.addedAt)mk(left,'small',new Date(f.addedAt).toLocaleString('zh-CN'));
    if(f.archiveError)mk(card,'small','补存失败 · '+f.archiveError);
    const metaParts=[f.size?fmtSize(f.size):'',f.stageName?'阶段:'+f.stageName:'',...(f.tags||[]).filter(t=>t!=='自动归档').map(t=>'#'+t)].filter(Boolean);
    mk(left,'small',metaParts.join(' · ')||(f.localPath||'本地归档记录'));
    const right=mk(top,'div','','kb-row-right');
    if(f.hasBlob!==false){
     const get=mk(right,'button','下载','ghost sm');get.type='button';get.onclick=()=>kb?.downloadFile(f).catch(e=>alert(e.message));
     const chkLabel=mk(right,'label','','chk');
     const chk=mk(chkLabel,'input','');chk.type='checkbox';chk.checked=!!(kb&&kb.isAttached(p.title,f.id));
     chkLabel.append('随批次');
     chk.onchange=()=>{if(kb){kb.toggleAttach(p.title,f.id,chk.checked);renderKB(p);if(el('linked').dataset.project===p.title)updateLinkedBanner(p.title)}};
    }else if(f.localPath){
     mk(right,'span','仅记录 · 待补存','muted-inline');
    }
    const menuBtn=mk(right,'button','⋯','ghost sm');menuBtn.type='button';menuBtn.title='文件操作';
    menuBtn.onclick=()=>{openFileMenuId=openFileMenuId===f.id?'':f.id;if(openFileMenuId!==f.id)editingFileId='';renderKB(p)};

    if(f.localPath)mk(card,'small','路径：'+f.localPath,'kb-path-line');
    if(f.note)mk(card,'p',f.note);
    if(f.excerpt)mk(card,'pre',f.excerpt.slice(0,220)+(f.excerpt.length>220?'…':''),'kb-excerpt');

    if(openFileMenuId===f.id){
     const menu=mk(card,'div','','kb-menu');
     if(f.hasBlob!==false){
      const dl=mk(menu,'button','下载','ghost');dl.type='button';dl.onclick=()=>kb?.downloadFile(f).catch(e=>alert(e.message));
     }else if(f.localPath){
      const cp=mk(menu,'button','复制路径','ghost');cp.type='button';cp.onclick=()=>{navigator.clipboard?.writeText(f.localPath);$('handoff').textContent='已复制路径：'+f.localPath};
     }
     const ed=mk(menu,'button',editingFileId===f.id?'收起编辑':'更改分类/备注','ghost');ed.type='button';ed.onclick=()=>{editingFileId=editingFileId===f.id?'':f.id;renderKB(p)};
     if(f.sha256){
      const dr=mk(menu,'button','设为稿件指纹','ghost');dr.type='button';
      dr.onclick=()=>{try{bindDraft(db,p,f.name,f.sha256);openFileMenuId='';save();$('handoff').textContent='已将「'+f.name+'」登记为当前稿件指纹。'}catch(e){alert(e.message)}};
     }
     const rm=mk(menu,'button','移除','danger');rm.type='button';
     rm.onclick=async()=>{
      if(rm.textContent==='移除'){rm.textContent='确认移除';return}
      if(f.hasBlob!==false){try{await kb?.removeBlob(f.id)}catch{}}
      kb?.toggleAttach(p.title,f.id,false);openFileMenuId='';
      db.kbFiles=db.kbFiles.filter(x=>x.id!==f.id);save();
     };
    }
    if(editingFileId===f.id){
     const form=mk(card,'div','','stage-detail');form.style.paddingLeft='0';
     const cSel=mk(form,'select','');for(const c of FILE_CATS)cSel.add(new Option(c,c));cSel.value=cat;
     const tIn=mk(form,'input','');tIn.placeholder='标签（逗号分隔）';tIn.value=(f.tags||[]).join(', ');
     const nIn=mk(form,'textarea','');nIn.rows=2;nIn.placeholder='文件说明或重点页码…';nIn.value=f.note||'';
     const bar=mk(form,'div','','ws-inline-end');
     const cnl=mk(bar,'button','取消','ghost sm');cnl.type='button';cnl.onclick=()=>{editingFileId='';renderKB(p)};
     const ok=mk(bar,'button','保存','primary-sm');ok.type='button';
     ok.onclick=()=>{f.category=cSel.value;f.tags=tIn.value.split(/[,，、\s]+/).map(x=>x.trim()).filter(Boolean).slice(0,10);f.note=nIn.value.trim();editingFileId='';openFileMenuId='';save()};
    }
   }
  }
 }

 // Notes
 $('kbNoteFilterBar').hidden=notes.length<2;
 const nCats=$('kbNoteCats');nCats.replaceChildren();
 const usedNCats=['全部',...NOTE_CATS.filter(c=>notes.some(n=>n.category===c)||c===noteCatFilter)];
 for(const c of usedNCats){
  const b=mk(nCats,'button',c);b.type='button';b.setAttribute('aria-pressed',String(noteCatFilter===c));
  b.onclick=()=>{noteCatFilter=c;renderKB(p)};
 }
 const nq=$('kbNoteSearch').value.trim().toLowerCase();
 const shownNotes=notes.filter(n=>(noteCatFilter==='全部'||n.category===noteCatFilter)&&(!nq||[n.title,n.content,n.category,n.sourceRef,(n.tags||[]).join(' ')].join(' ').toLowerCase().includes(nq))).sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned));
 const nBox=$('kbNoteList');nBox.replaceChildren();
 if(!shownNotes.length){
  mk(nBox,'div',notes.length?'没有匹配的笔记。':'点右上角「＋ 新建笔记」，记录导师意见、数据口径或答辩问答。','empty-hint');
 }else{
  for(const n of shownNotes){
   const card=mk(nBox,'div','','kb-item'+(n.pinned?' pinned':''));
   const top=mk(card,'div','','kb-row-top');
   const left=mk(top,'div','','kb-title-col');
   mk(left,'b',(n.pinned?'★ ':'')+n.title);
   mk(left,'small',[n.category||'核心观点',n.sourceRef||'',...(n.tags||[]).map(t=>'#'+t)].filter(Boolean).join(' · '));
   const menuBtn=mk(top,'button','⋯','ghost sm');menuBtn.type='button';menuBtn.title='笔记操作';
   menuBtn.onclick=()=>{openNoteMenuId=openNoteMenuId===n.id?'':n.id;renderKB(p)};
   mk(card,'p',n.content);
   if(openNoteMenuId===n.id){
    const menu=mk(card,'div','','kb-menu');
    const pin=mk(menu,'button',n.pinned?'取消置顶':'置顶给 AI','ghost');pin.type='button';pin.onclick=()=>{n.pinned=!n.pinned;n.updated=new Date().toISOString();openNoteMenuId='';save()};
    const ed=mk(menu,'button','编辑','ghost');ed.type='button';
    ed.onclick=()=>{
     $('noteForm').hidden=false;$('noteEditId').value=n.id;$('noteTitle').value=n.title;$('noteCat').value=NOTE_CATS.includes(n.category)?n.category:'其他';
     $('noteTags').value=(n.tags||[]).join(', ');$('noteRef').value=n.sourceRef||'';$('noteContent').value=n.content;$('notePinned').checked=!!n.pinned;
     $('cancelNoteEdit').hidden=false;$('saveNoteBtn').textContent='更新';openNoteMenuId='';$('noteTitle').focus();
    };
    const rm=mk(menu,'button','删除','danger');rm.type='button';
    rm.onclick=()=>{if(rm.textContent==='删除'){rm.textContent='确认删除';return}openNoteMenuId='';db.notes=db.notes.filter(x=>x.id!==n.id);save()};
   }
  }
 }
}

function render(){
 renderSidebar();
 const validCurrent=current&&current.id!=='new'&&db.projects.some(x=>x.id===current.id);
 if(!validCurrent){
  $('wsWorkspace').hidden=true;$('projectMetaPanel').hidden=false;
  $('initProgressWrap').hidden=false;$('metaSub').hidden=false;
  $('metaHeading').textContent='新建项目';$('closeMeta').hidden=!db.projects.length;$('deleteProject').hidden=true;
  showPolicy();showDraft();renderGuide('');reviewPanel();return;
 }
 ensureProject(current);
 $('projectMetaPanel').hidden=!editingMeta;
 $('wsWorkspace').hidden=editingMeta;
 $('initProgressWrap').hidden=true;$('metaSub').hidden=true;
 $('metaHeading').textContent='项目设置';$('closeMeta').hidden=false;$('deleteProject').hidden=false;

 renderHero(current);
 renderMatchedCases(current);
 renderRoadmap(current);
 renderKB(current);
 showPolicy();showDraft();renderGuide(current.discipline);reviewPanel();

 // Sources
 const allSources=db.sources.filter(s=>s.project===current.title);
 const verifiedCount=allSources.filter(s=>s.verified).length;
 $('sourceStats').textContent=allSources.length+' 篇 · 已核对 '+verifiedCount+' 篇';
 const sq=$('sourceSearch').value.trim().toLowerCase();
 const ss=$('sources');ss.replaceChildren();
 const filteredSources=allSources.filter(s=>!sq||[s.title,s.authors,s.year,s.doi,s.url,s.note,s.journal].join(' ').toLowerCase().includes(sq));
 if(!filteredSources.length){mk(ss,'div',allSources.length?'没有匹配的文献。':'暂无文献卡片，点「＋ 添加文献」录入或由 AI 调研导入。','empty-hint')}
 filteredSources.forEach(s=>{
  const d=document.createElement('article');
  const head=mk(d,'div','','outline-row');
  mk(head,'b',s.title);
  const actions=mk(head,'div','','src-actions');
  mk(actions,'span',s.verified?'已核对':'待核对','pill '+(s.verified?'done':'muted'));
  const linkedFile=s.kbFileId?db.kbFiles.find(f=>f.id===s.kbFileId&&f.project===current.title):null;
  if(linkedFile){
   const dl=mk(actions,'button','📎 原文','ghost sm');dl.type='button';dl.title=linkedFile.name;
   dl.onclick=()=>window.paperProjectKB?.downloadFile(linkedFile).catch(e=>alert(e.message));
  }else{
   const up=mk(actions,'label','＋ 原文','ghost-btn sm');up.title='上传该文献的 PDF 或文档原文';
   const inp=document.createElement('input');inp.type='file';inp.hidden=true;inp.accept='.pdf,.doc,.docx';
   inp.onchange=async()=>{
    const f=inp.files[0];inp.value='';if(!f||!window.paperProjectKB)return;
    try{
     const meta=await window.paperProjectKB.putFile(f);
     let rec=db.kbFiles.find(x=>x.project===current.title&&x.hasBlob!==false&&x.sha256===meta.sha256);
     if(rec){await window.paperProjectKB.removeBlob(meta.id)}
     else{rec={...meta,project:current.title,category:'参考文献原文',note:'关联文献：'+s.title,tags:['参考文献']};db.kbFiles.unshift(rec);window.paperProjectKB.toggleAttach(current.title,rec.id,true)}
     s.kbFileId=rec.id;s.fileName=rec.name;save();
    }catch(e){alert(e.message)}
   };
   up.append(inp);
  }
  const sub=[s.authors,s.year,s.doi||s.url].filter(Boolean).join(' · ');
  if(sub)mk(d,'small',sub);
  if(s.note)mk(d,'p',s.note);
  sourceDetails(d,s);ss.append(d);
 });

 // Outline & Data
 const od=$('outlineData');od.replaceChildren();
 let hasOD=false;
 db.outlines.filter(x=>x.project===current.title).forEach(o=>o.items.forEach((x,i)=>{
  hasOD=true;
  const d=mk(od,'article','');
  const top=mk(d,'div','','outline-row');
  mk(top,'b',x.chapter);
  const right=mk(top,'div','','kb-row-right');
  const st=mk(right,'select','');for(const opt of ['待开始','撰写中','已完成'])st.add(new Option(opt,opt));
  st.value=['待开始','撰写中','已完成'].includes(x.status)?x.status:'待开始';
  st.onchange=()=>{x.status=st.value;save()};
  const del=mk(right,'button','移除','ghost sm');del.type='button';del.onclick=()=>{o.items.splice(i,1);save()};
  mk(d,'p',x.claim);if(x.evidence)mk(d,'small','证据：'+x.evidence);
 }));
 db.data.filter(x=>x.project===current.title).forEach(o=>o.variables.forEach((v,i)=>{
  hasOD=true;
  const d=mk(od,'article','');
  const top=mk(d,'div','','outline-row');
  mk(top,'b','变量 · '+v.name);
  const del=mk(top,'button','移除','ghost sm');del.type='button';del.onclick=()=>{o.variables.splice(i,1);save()};
  mk(d,'small',v.definition);mk(d,'p','编码：'+v.coding+' ｜ 来源：'+v.source);
 }));
 if(!hasOD)mk(od,'div','暂无提纲或变量字典，点右上角添加。','empty-hint');

 // Reports, Browser Tasks, Checks
 const rr=$('reports');rr.replaceChildren();
 db.reports.filter(x=>x.project===current.title).forEach(x=>{const d=document.createElement('article');d.innerHTML='<b>'+esc(x.reportType==='aigc'?'AIGC':'查重')+' · '+esc(x.provider)+'</b><small>'+esc(x.reportDate)+' · 原始报告：'+esc(x.reportUrl)+'</small><p>原始数值：'+esc(x.score??'未提供')+' · '+esc(x.status)+'</p>';d.append(versionLabel(x));rr.append(d)});
 const bt=$('browserTasks');if(bt){bt.replaceChildren();(db.browserTasks||[]).filter(x=>x.project===current.title).forEach(x=>{const d=document.createElement('article');d.innerHTML='<b>'+esc(x.reportType==='aigc'?'AIGC':'查重')+' · '+esc(x.platform)+'</b><small>'+esc(x.fileName)+' · '+esc(stageOf(x)==='reported'?x.status:detectionStages[stageOf(x)][0])+'</small><p>'+esc(x.notes)+'</p>';d.append(versionLabel(x));showRecovery(d,x);bt.append(d)})}
 const cc=$('checks');cc.replaceChildren();
 db.checks.filter(c=>c.project===current.title).forEach(c=>{const d=document.createElement('article');d.innerHTML='<b>诚信检查清单</b><small>'+c.created.slice(0,10)+' · 来源 '+c.sourceCount+' 条</small><ul>'+c.items.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';cc.append(d)});
}

function select(p){
 if(current?.id!==p.id)for(const f of root.querySelectorAll('form'))f.reset();
 current=p;editingMeta=false;openStageId='';editingFileId='';openFileMenuId='';openNoteMenuId='';fileCatFilter='全部';noteCatFilter='全部';logStageTouched=false;
 $('moreMenu').hidden=true;$('moreToolsMenu').hidden=true;$('instEditor').hidden=true;$('instPreview').hidden=false;$('toggleInstEdit').textContent='编辑';
 fillMetaForm(p);$('handoff').textContent='';render();
}
$('new').onclick=()=>{
 current={id:'new'};editingMeta=true;$('moreMenu').hidden=true;
 Array.from(root.querySelectorAll('form')).forEach(f=>f.reset());
 $('projectCategory').value='thesis';$('degree').value='本科毕业论文';initQueue=[];renderInitQueue();
 refreshInitSliderForCategory('thesis',true);$('initFilesFold').open=false;setIntakeTab('file');
 render();requestAnimationFrame(()=>$('title').focus());
};
$('toggleInfo').onclick=()=>{if(!current||current.id==='new')return;$('moreMenu').hidden=true;fillMetaForm(current);editingMeta=true;render();requestAnimationFrame(()=>$('title').focus())};
$('closeMeta').onclick=()=>{if(current?.id==='new')current=db.projects[0]||null;editingMeta=false;if(current)fillMetaForm(current);render()};
$('deleteProject').onclick=async()=>{
 if(!current||current.id==='new')return;
 const btn=$('deleteProject');
 if(btn.textContent==='删除项目'){btn.textContent='确认删除该项目';return}
 const title=current.title,kb=window.paperProjectKB;
 for(const f of db.kbFiles.filter(x=>x.project===title)){try{await kb?.removeBlob(f.id)}catch{}}
 kb?.clearProjectSelection(title);
 db.projects=db.projects.filter(x=>x.id!==current.id);
 for(const k of ['sources','outlines','data','formats','checks','reports','browserTasks','notes','kbFiles'])db[k]=db[k].filter(x=>x.project!==title);
 if(el('linked').dataset.project===title){delete el('linked').dataset.project;el('linked').hidden=true}
 current=db.projects[0]||null;editingMeta=!current;btn.textContent='删除项目';save();
};

async function saveProjectFile(projectTitle,file,category,note='',tags=[]){
 const kb=window.paperProjectKB;if(!kb)return null;
 const meta=await kb.putFile(file);
 const dup=db.kbFiles.find(x=>x.project===projectTitle&&x.hasBlob!==false&&x.sha256===meta.sha256);
 if(dup){await kb.removeBlob(meta.id);return dup}
 const owner=db.projects.find(x=>x.title===projectTitle);
 const rec={...meta,project:projectTitle,projectCategory:owner?ensureProject(owner).category:'thesis',category,note,tags};
 db.kbFiles.unshift(rec);kb.toggleAttach(projectTitle,rec.id,true);
 return rec;
}
function linkRefPdfToSource(projectTitle,rec){
 const baseTitle=rec.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim();
 const key=titleKey(baseTitle);
 let src=db.sources.find(s=>s.project===projectTitle&&(s.kbFileId===rec.id||titleKey(s.title)===key));
 if(src){src.kbFileId=rec.id;src.fileName=rec.name;return false}
 db.sources.unshift({id:crypto.randomUUID(),project:projectTitle,title:baseTitle||rec.name,authors:'',year:null,doi:'',url:'',note:'已上传原文文件：'+rec.name+'（可补充作者/年份/DOI 后核对）',kbFileId:rec.id,fileName:rec.name,verified:false,importedAt:new Date().toISOString()});
 return true;
}

$('projectForm').onsubmit=async e=>{
 e.preventDefault();
 const isNew=!current||current.id==='new';
 const until=isNew?$('startStage').value:'';
 const cat=inferCategory($('projectCategory').value,$('degree').value,$('title').value.trim());
 const catMeta=PROJECT_CATEGORIES[cat]||PROJECT_CATEGORIES.thesis;
 let stages=isNew?applyCompletedUntil(defaultStages(cat),until):ensureProject(current).stages;
 if(!isNew&&current.category!==cat&&stages.every(s=>s.status==='todo'&&!s.note&&!s.deliverables))stages=defaultStages(cat);
 const prog=stageProgress({category:cat,stages,logs:[]});
 const p=ensureProject({...(isNew?{}:current),id:isNew?crypto.randomUUID():current.id,title:$('title').value.trim(),category:cat,degree:$('degree').value||catMeta.defaultDegree,discipline:$('discipline').value.trim(),words:+$('words').value||0,deadline:$('deadline').value,methods:$('methods').value.trim(),instructions:$('instructions').value.trim(),status:isNew?(prog.done?'进行中':'研究中'):(current.status||'研究中'),stages,created:current?.created||new Date().toISOString()});
 if(!p.title)return;
 if(db.projects.some(x=>x.id!==p.id&&x.title===p.title))return alert('项目名称已存在');
 if(!isNew&&current.title!==p.title){
  if(db.projects.filter(x=>x.title===current.title).length!==1)return alert('存在重名项目，需先核对归属');
  for(const k of ['sources','outlines','data','formats','checks','reports','browserTasks','notes','kbFiles'])for(const r of db[k])if(r.project===current.title){r.project=p.title;if(r.plan)r.plan.project=p.title}
  window.paperProjectKB?.renameProject(current.title,p.title);
 }
 if(isNew&&!p.logs.length){
  const doneLast=stages.filter(s=>s.status==='done').at(-1);
  p.logs.unshift({id:crypto.randomUUID(),at:p.created,stageId:prog.currentStage?.id||stages[0]?.id||'',stageName:prog.currentStage?.name||stages[0]?.name||'',text:doneLast?'创建'+catMeta.short+'项目 · 已完成至「'+doneLast.name+'」':'创建'+catMeta.short+'项目空间（'+catMeta.roadmapTitle+'）'});
 }
 const i=db.projects.findIndex(x=>x.id===p.id);i<0?db.projects.unshift(p):db.projects[i]=p;
 current=p;editingMeta=false;$('deleteProject').textContent='删除项目';

 if(isNew){flushInitText();flushInitLinks()}
 const queued=isNew?initQueue.slice():[];
 const bibPayloads=[],notesSummary=[];
 let uploaded=0,notesAdded=0,linksAdded=0,draftBound=false;
 for(const item of queued){
  if(item.kind==='file'){
   if(item.isBib){
    try{bibPayloads.push({content:await item.file.text(),filename:item.file.name})}catch{}
    continue;
   }
   try{
    const rec=await saveProjectFile(p.title,item.file,item.category,'建项时导入资料',['初始资料']);
    if(rec){
     uploaded++;
     if(item.category==='初稿 / 修订稿'&&!draftBound&&rec.sha256){bindDraft(db,p,rec.name,rec.sha256);draftBound=true}
     if(item.category==='参考文献原文')linkRefPdfToSource(p.title,rec);
    }
   }catch{}
  }else if(item.kind==='text'){
   if(item.category==='bibliography'){
    bibPayloads.push({content:item.content,filename:'pasted.bib'});
   }else{
    db.notes.unshift({id:crypto.randomUUID(),project:p.title,title:item.title,category:item.category,tags:['初始粘贴'],sourceRef:'',content:item.content,pinned:item.category==='写作规范'||item.category==='导师意见',created:new Date().toISOString(),updated:new Date().toISOString()});
    notesAdded++;
   }
  }else if(item.kind==='link'){
   if(item.asRef){
    const doiMatch=item.url.match(/10\.\d{4,9}\/\S+/i);
    db.sources.unshift({id:crypto.randomUUID(),project:p.title,title:item.title,authors:'',year:null,doi:doiMatch?doiMatch[0]:'',url:item.url,note:'建项时添加的文献链接',verified:false,importedAt:new Date().toISOString()});
   }else{
    db.notes.unshift({id:crypto.randomUUID(),project:p.title,title:item.title,category:'案例资料',tags:['链接'],sourceRef:item.url,content:'参考链接：'+item.url,pinned:false,created:new Date().toISOString(),updated:new Date().toISOString()});
   }
   linksAdded++;
  }
 }
 if(isNew){initQueue=[];renderInitQueue();setInitStep(0,false);$('initFilesFold').open=false}
 save();
 if(bibPayloads.length){
  let totalImported=0;
  for(const bp of bibPayloads){
   try{
    const res=await rpc('zotero',{args:{action:'parse_import',project:p.title,content:bp.content,filename:bp.filename}});
    totalImported+=res.addedCount||0;
   }catch(err){notesSummary.push(bp.filename+' 解析失败：'+err.message)}
  }
  if(totalImported){sync();notesSummary.push('导入 '+totalImported+' 篇题录')}
 }
 if(uploaded)notesSummary.unshift('入库 '+uploaded+' 份文件');
 if(notesAdded)notesSummary.push('保存 '+notesAdded+' 条粘贴文本');
 if(linksAdded)notesSummary.push('保存 '+linksAdded+' 条链接');
 if(notesSummary.length)$('handoff').textContent='已保存：'+notesSummary.join(' · ');
};

// Quick Instructions, Quick Progress Log, Custom Stage
$('saveInstructions').onclick=()=>{
 if(!current||current.id==='new')return;
 current.instructions=$('quickInstructions').value.trim();$('instructions').value=current.instructions;
 $('instEditor').hidden=true;$('instPreview').hidden=false;$('toggleInstEdit').textContent='编辑';
 save();
};
$('logForm').onsubmit=e=>{
 e.preventDefault();if(!current||current.id==='new')return;
 const txt=$('logText').value.trim();if(!txt)return;
 const st=current.stages.find(s=>s.id===$('logStage').value)||stageProgress(current).currentStage;
 current.logs.unshift({id:crypto.randomUUID(),at:new Date().toISOString(),stageId:st?.id||'',stageName:st?.name||'项目进展',text:txt});
 current.logs=current.logs.slice(0,80);$('logText').value='';
 $('handoff').textContent='已记录进展 · '+(st?.name||'项目');setTimeout(()=>{if($('handoff')?.textContent.startsWith('已记录进展'))$('handoff').textContent=''},2200);
 save();
};
$('toggleAddStage').onclick=()=>{$('addStageForm').hidden=!$('addStageForm').hidden;if(!$('addStageForm').hidden)$('newStageName').focus()};
if($('stagePresetSwitch'))$('stagePresetSwitch').onchange=()=>{
 if(!current||current.id==='new')return;
 const nextCat=$('stagePresetSwitch').value;
 if(nextCat===current.category)return;
 const nextMeta=PROJECT_CATEGORIES[nextCat]||PROJECT_CATEGORIES.thesis;
 const hasProgress=current.stages.some(s=>s.status!=='todo'||s.note||s.deliverables);
 if(hasProgress&&!confirm('切换为「'+nextMeta.label+'」并重置为 '+nextMeta.stages.length+' 步流程模板？原有阶段备注将清空（进度日志会保留）。')){
  $('stagePresetSwitch').value=current.category;return;
 }
 current.category=nextCat;
 current.stages=defaultStages(nextCat);
 for(const f of db.kbFiles)if(f.project===current.title)f.projectCategory=nextCat;
 current.status='未开始';openStageId='';
 current.logs.unshift({id:crypto.randomUUID(),at:new Date().toISOString(),stageId:current.stages[0]?.id||'',stageName:nextMeta.roadmapTitle,text:'切换项目分类为「'+nextMeta.label+'」，套用 '+current.stages.length+' 步模板'});
 current.logs=current.logs.slice(0,80);
 fillMetaForm(current);save();
};
$('addStageForm').onsubmit=e=>{
 e.preventDefault();if(!current||current.id==='new')return;
 const name=$('newStageName').value.trim();if(!name)return;
 current.stages.push({id:'custom_'+crypto.randomUUID().slice(0,8),name,desc:$('newStageDesc').value.trim(),type:$('newStageType').value.trim()||'毕业论文',format:$('newStageFormat').value||'Word',status:'todo',note:'',deliverables:'',updatedAt:new Date().toISOString()});
 $('addStageForm').reset();$('newStageType').value='毕业论文';$('addStageForm').hidden=true;save();
};

// File Upload (both Overview Dock quick drop AND KB tab, with smart auto-classification)
async function importKBFiles(fileList,overrideCat){
 if(!current||current.id==='new')return alert('请先保存项目');
 const kb=window.paperProjectKB;if(!kb)return alert('本机文件库未就绪');
 const chosen=overrideCat||$('kbUploadCat').value||'auto';
 const msgs=[];let added=0,bibAdded=0;
 $('kbUploadStatus').textContent='正在分类导入…';
 for(const file of Array.from(fileList||[])){
  const guessed=guessFileCategory(file.name);
  if(guessed.isBib){
   try{
    const res=await rpc('zotero',{args:{action:'parse_import',project:current.title,content:await file.text(),filename:file.name}});
    bibAdded+=res.addedCount||0;
   }catch(e){msgs.push(file.name+'：'+e.message)}
   guessed.cat='参考文献';
  }
  const cat=chosen==='auto'?normFileCat(guessed.cat):normFileCat(chosen);
  try{
   const meta=await kb.putFile(file);
   if(db.kbFiles.some(x=>x.project===current.title&&x.hasBlob!==false&&x.sha256===meta.sha256)){
    await kb.removeBlob(meta.id);msgs.push(file.name+' 已在库中');continue;
   }
   const rec={...meta,project:current.title,projectCategory:current.category||'thesis',category:cat,note:'',tags:[]};
   db.kbFiles.unshift(rec);
   if(cat==='参考文献原文')linkRefPdfToSource(current.title,rec);
   kb.toggleAttach(current.title,meta.id,true);added++;
  }catch(e){msgs.push(e.message)}
 }
 if(added)save();
 if(bibAdded)sync();
 const parts=[];
 if(added)parts.push('已自动分类导入 '+added+' 份文件');
 if(bibAdded)parts.push('解析导入 '+bibAdded+' 篇文献');
 if(msgs.length)parts.push(msgs.join('；'));
 const summary=parts.join(' · ');
 $('kbUploadStatus').textContent=summary||'拖放文件到此处，或点右上角导入';
 if(activeTab==='roadmap'&&summary){$('handoff').textContent=summary;setTimeout(()=>{if($('handoff')?.textContent===summary)$('handoff').textContent=''},2600)}
}
const kbInput=$('kbFileInput');kbInput.onchange=async()=>{await importKBFiles(kbInput.files);kbInput.value=''};
const qInput=$('quickFileInput');qInput.onchange=async()=>{await importKBFiles(qInput.files,'auto');qInput.value=''};
// Reference PDF batch upload in Literature tab
const refPdfInput=$('refPdfInput');
refPdfInput.onchange=async()=>{
 if(!current||current.id==='new')return;
 const files=Array.from(refPdfInput.files||[]);refPdfInput.value='';if(!files.length)return;
 let ok=0,created=0;
 for(const f of files){
  try{const rec=await saveProjectFile(current.title,f,'参考文献原文','参考文献原文',['参考文献']);if(rec){ok++;if(linkRefPdfToSource(current.title,rec))created++}}catch(e){alert(e.message)}
 }
 if(ok){save();$('handoff').textContent='已上传 '+ok+' 份参考文献原文'+(created?'，并生成 '+created+' 条关联文献卡片':'')}
};
// Zotero local / cloud / offline export sync in Literature tab
async function loadZoteroCollections(source){
 $('zoteroStatus').textContent=source==='local'?'正在连接本机 Zotero 7 (127.0.0.1:23119)…':'正在连接 Zotero 云端…';
 $('zoteroPickRow').hidden=true;
 try{
  const res=await rpc('zotero',{args:{action:'collections',source}});
  zoteroMode=res.mode||source;
  const sel=$('zoteroCollections');sel.replaceChildren(new Option('全部文献（最近 50 篇）',''));
  for(const c of res.collections||[])sel.add(new Option(c.name+(c.count!=null?' ('+c.count+')':''),c.key));
  $('zoteroPickRow').hidden=false;
  $('zoteroStatus').textContent=(zoteroMode==='local'?'已连接本机 Zotero 7':'已连接 Zotero 云端'+(res.username?' · '+res.username:''))+'，共 '+(res.collections?.length||0)+' 个集合。选择集合后点导入。';
 }catch(e){
  $('zoteroStatus').textContent=source==='local'?'未检测到本机 Zotero 7（请在 Zotero 设置 → 高级 → 勾选允许本机应用通信），或直接点右侧导入 .bib / .ris / .json。':e.message;
 }
}
$('zotLocalBtn').onclick=()=>loadZoteroCollections('local');
$('zotCloudBtn').onclick=()=>loadZoteroCollections('cloud');
$('zotImportBtn').onclick=async()=>{
 if(!current||current.id==='new')return;
 $('zotImportBtn').disabled=true;$('zoteroStatus').textContent='正在同步 Zotero 文献…';
 try{
  const res=await rpc('zotero',{args:{action:'import',source:zoteroMode,project:current.title,collection_key:$('zoteroCollections').value||undefined,query:$('zoteroQuery').value.trim()||undefined,limit:60}});
  sync();
  $('zoteroStatus').textContent='同步完成：新增 '+res.addedCount+' 篇文献'+(res.skippedCount?'，跳过重复 '+res.skippedCount+' 篇':'')+'。';
 }catch(e){$('zoteroStatus').textContent='同步失败：'+e.message}
 finally{$('zotImportBtn').disabled=false}
};
const zotExp=$('zoteroExportInput');
zotExp.onchange=async()=>{
 const f=zotExp.files[0];zotExp.value='';if(!f||!current||current.id==='new')return;
 $('zoteroStatus').textContent='正在解析 '+f.name+'…';
 try{
  const res=await rpc('zotero',{args:{action:'parse_import',project:current.title,content:await f.text(),filename:f.name}});
  sync();
  $('zoteroStatus').textContent='导入完成：从 '+f.name+' 新增 '+res.addedCount+' 篇文献'+(res.skippedCount?'，跳过重复 '+res.skippedCount+' 篇':'')+'。';
 }catch(e){$('zoteroStatus').textContent='解析失败：'+e.message}
};
for(const [zone,cat] of [[$('kbDropZone'),null],[$('quickDropZone'),'auto']]){
 zone.ondragover=e=>{e.preventDefault();zone.classList.add('dragover')};
 zone.ondragleave=()=>zone.classList.remove('dragover');
 zone.ondrop=async e=>{e.preventDefault();zone.classList.remove('dragover');if(e.dataTransfer?.files?.length)await importKBFiles(e.dataTransfer.files,cat)};
}
$('kbFileSearch').oninput=()=>{if(current&&current.id!=='new')renderKB(current)};
$('kbNoteSearch').oninput=()=>{if(current&&current.id!=='new')renderKB(current)};
$('sourceSearch').oninput=()=>render();

// Knowledge Notes form
function resetNoteForm(){
 $('noteForm').reset();$('noteEditId').value='';$('cancelNoteEdit').hidden=true;$('saveNoteBtn').textContent='保存';$('noteForm').hidden=true;
}
$('toggleNoteForm').onclick=()=>{
 if($('noteForm').hidden){$('noteForm').hidden=false;$('noteEditId').value='';$('cancelNoteEdit').hidden=true;$('saveNoteBtn').textContent='保存';$('noteTitle').focus()}
 else resetNoteForm();
};
$('cancelNoteEdit').onclick=resetNoteForm;
$('noteForm').onsubmit=e=>{
 e.preventDefault();if(!current||current.id==='new')return alert('请先保存项目');
 const title=$('noteTitle').value.trim(),content=$('noteContent').value.trim();if(!title||!content)return;
 const tags=$('noteTags').value.split(/[,，、\s]+/).map(x=>x.trim()).filter(Boolean).slice(0,10);
 const editId=$('noteEditId').value;
 if(editId){
  const n=db.notes.find(x=>x.id===editId&&x.project===current.title);
  if(n)Object.assign(n,{title,category:$('noteCat').value,tags,sourceRef:$('noteRef').value.trim(),content,pinned:$('notePinned').checked,updated:new Date().toISOString()});
 }else{
  db.notes.unshift({id:crypto.randomUUID(),project:current.title,title,category:$('noteCat').value,tags,sourceRef:$('noteRef').value.trim(),content,pinned:$('notePinned').checked,created:new Date().toISOString(),updated:new Date().toISOString()});
 }
 resetNoteForm();save();
};

// Global DB search (hidden until opened from ⋯)
function runGlobalSearch(){
 const q=$('wsGlobalSearch').value.trim();
 const box=$('wsSearchResults');box.replaceChildren();
 if(!q){$('wsSearchTitle').textContent='';return}
 const scope=current&&current.id!=='new'?current.title:'';
 const hits=searchProjectDB(db,scope,q);
 $('wsSearchTitle').textContent='找到 '+hits.length+' 条结果';
 if(!hits.length){mk(box,'div','没有匹配的资料、笔记、文献或日志。','empty-hint');return}
 for(const h of hits){
  const b=mk(box,'button','','search-hit');b.type='button';
  mk(b,'b','['+h.kind+'] '+h.title);
  if(h.sub)mk(b,'small',h.sub);
  b.onclick=()=>{
   const target=db.projects.find(p=>p.title===h.project);
   if(target)select(target);
   setWorkspaceTab(h.tab==='roadmap'?'logs':h.tab);$('wsSearchWrap').hidden=true;
  };
 }
}
$('wsGlobalSearch').oninput=runGlobalSearch;
$('wsSearchClose').onclick=()=>{$('wsGlobalSearch').value='';$('wsSearchTitle').textContent='';$('wsSearchResults').replaceChildren();$('wsSearchWrap').hidden=true};

// Export project packet JSON
$('exportPacket').onclick=()=>{
 $('moreMenu').hidden=true;
 if(!current||current.id==='new')return;
 const title=current.title,own=arr=>arr.filter(x=>x.project===title);
 const packet={exportedAt:new Date().toISOString(),project:current,progress:stageProgress(current),notes:own(db.notes),kbFiles:own(db.kbFiles),sources:own(db.sources),outlines:own(db.outlines),data:own(db.data),formats:own(db.formats),checks:own(db.checks),reports:own(db.reports),browserTasks:own(db.browserTasks)};
 const blob=new Blob([JSON.stringify(packet,null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=title.slice(0,32)+'-项目知识库.json';
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
};

$('sourceForm').onsubmit=e=>{e.preventDefault();if(!current||current.id==='new')return alert('请先保存研究项目');db.sources.unshift({id:crypto.randomUUID(),project:current.title,title:$('sourceTitle').value.trim(),authors:$('authors').value.trim(),year:+$('year').value||null,doi:$('doi').value.trim(),note:$('note').value.trim(),verified:false});e.target.reset();$('sourceForm').hidden=true;save()}
$('outlineForm').onsubmit=e=>{e.preventDefault();if(!current||current.id==='new')return alert('请先保存研究项目');let o=db.outlines.find(x=>x.project===current.title);if(!o){o={id:crypto.randomUUID(),project:current.title,items:[]};db.outlines.unshift(o)}o.items.push({chapter:$('chapter').value,claim:$('claim').value,evidence:$('evidence').value,status:'待开始'});e.target.reset();$('outlineForm').hidden=true;save()}
$('dataForm').onsubmit=e=>{e.preventDefault();if(!current||current.id==='new')return alert('请先保存研究项目');let o=db.data.find(x=>x.project===current.title);if(!o){o={id:crypto.randomUUID(),project:current.title,variables:[]};db.data.unshift(o)}o.variables.push({name:$('varName').value,definition:$('definition').value,coding:$('coding').value,source:$('dataSource').value});e.target.reset();$('dataForm').hidden=true;save()}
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
$('check').onclick=()=>{if(!current||current.id==='new')return alert('请先保存项目');db.checks.unshift({id:crypto.randomUUID(),project:current.title,created:new Date().toISOString(),sourceCount:db.sources.filter(s=>s.project===current.title).length,items:['逐段核对引用与参考文献是否对应','标记直接引用并补充页码或段落位置','核验数据、图表和原始出处','区分本人分析与来源观点','使用学校认可的查重和 AIGC 工具并保存原始报告'],status:'待人工复核'});save()}
if(current)fillMetaForm(current);
render();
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

function updateLinkedBanner(title){
 const kb=window.paperProjectKB,files=db.kbFiles.filter(x=>x.project===title);
 const p=db.projects.find(x=>x.title===title);
 if(p){ensureProject(p);window.paperShelf?.setScope?.(p.category)}
 const sel=kb?kb.selectedIds(title).filter(id=>files.some(f=>f.id===id&&f.hasBlob!==false)).length:0;
 const notes=db.notes.filter(x=>x.project===title).length;
 const catTag=p?('['+PROJECT_CATEGORIES[p.category]?.short+'] '):'';
 el('linkedTitle').textContent='已关联项目 · '+catTag+title+'（指令、进度、'+notes+' 条笔记'+(sel?'、已附 '+sel+' 份知识库文件':'')+'）';
}

function handoffToWriting(stage=null,useBoard=false){
 $('moreMenu').hidden=true;
 const p=read().projects.find(x=>x.id===current?.id),warn=t=>$('handoff').textContent=t;
 if(!p)return warn('请先选择并保存项目。');
 if(busy)return warn('请等待当前批次完成派发。');
 if(/[|｜\t\r\n]/.test(p.title))return warn('请移除题目中的分隔符后保存。');
 const field=el('lines');
 if(field.value.trim()&&field.value.trim().split(/[|｜\t]/)[0].trim()!==p.title)return warn('写作区已有其他题目，请先保存或清空题目清单。');
 if(useBoard&&!board.on)el('free').click();
 if(!useBoard)board.detach();
 const type=stage?.type||'毕业论文',fmt=stage?.format||'Word';
 field.value=stage?(p.title+' | '+type+' | '+fmt):p.title;
 if([...el('kind').options].some(o=>o.value===type))el('kind').value=type;
 if([...el('format').options].some(o=>o.value===fmt))el('format').value=fmt;
 if(stage&&(stage.note||stage.deliverables)&&!el('req').value.trim()){
  el('req').value=['当前阶段：'+stage.name,stage.note?'阶段要求：'+stage.note:'',stage.deliverables?'预期交付：'+stage.deliverables:''].filter(Boolean).join('\n');
 }
 el('linked').dataset.project=p.title;el('linked').hidden=false;
 updateLinkedBanner(p.title);warn('');switchTab(false);preview();
}

function renderMatchedCases(p){
 const box=$('wsMatchedCases'),profEl=$('wsCaseProfile');
 if(!box||!window.paperCases)return;
 ensureProject(p);
 const res=window.paperCases.matchForProject(p);
 if(profEl)profEl.textContent=' · '+res.profile.taskType+'（优先参考：'+res.profile.refs+'）';
 box.replaceChildren();
 if(!res.matched.length){
  mk(box,'div','当前分类暂无已录入的同类型合格案例（已自动隔离跨分类作品、普通初稿与未脱敏私稿）。点右上角「打开案例库」录入，或在 AI 制作前自动检索拆解。','empty-hint');
  return;
 }
 for(const c of res.matched){
  const item=mk(box,'div','','ws-case-item');
  const top=mk(item,'div','','ws-case-top');
  mk(top,'span',c.grade+'级','ws-grade g-'+c.grade.toLowerCase());
  mk(top,'strong',c.title);
  mk(top,'span',[c.docType,c.school,c.year].filter(Boolean).join(' · '),'ws-case-meta');
  if(c.strengths||c.structure)mk(item,'div',[c.structure?('结构：'+c.structure):'',c.strengths?('亮点：'+c.strengths):''].filter(Boolean).join(' ｜ '),'ws-case-desc');
 }
}

if($('openCasesLibBtn'))$('openCasesLibBtn').onclick=()=>{window.paperCases?.openWithFilter?.(current?.category||'all')};
if($('togglePromoteCase'))$('togglePromoteCase').onclick=()=>{
 const box=$('promoteCaseBox');if(!box||!current||current.id==='new')return;
 box.hidden=!box.hidden;
 if(!box.hidden){$('promoteMsg').textContent='';$('promoteStructure').value='';$('promoteStrengths').value='';$('promoteAward').value='';$('promoteSanitized').checked=false}
};
if($('cancelPromoteCase'))$('cancelPromoteCase').onclick=()=>{if($('promoteCaseBox'))$('promoteCaseBox').hidden=true};
if($('savePromoteCase'))$('savePromoteCase').onclick=()=>{
 if(!current||current.id==='new'||!window.paperCases)return;
 try{
  const rec=window.paperCases.promoteProject(current,{
   reviewStatus:$('promoteStatus').value,
   grade:$('promoteGrade').value,
   awardEvidence:$('promoteAward').value,
   structure:$('promoteStructure').value,
   strengths:$('promoteStrengths').value,
   sanitized:$('promoteSanitized').checked
  });
  $('promoteMsg').textContent='已沉淀为自有历史案例（'+rec.grade+'级）';
  setTimeout(()=>{if($('promoteCaseBox'))$('promoteCaseBox').hidden=true;sync()},500);
 }catch(err){$('promoteMsg').textContent=err.message}
};

window.openHistoryProject=id=>{switchTab('study');const p=db.projects.find(x=>x.id===id);if(p){projCatFilter='all';select(p)}};function switchTab(mode){
 const target=mode===true?'study':mode===false?'write':mode;
 el('writePane').hidden=target!=='write';
 el('studyPane').hidden=target!=='study';
 if(el('casesPane'))el('casesPane').hidden=target!=='cases';
 el('writeTab').setAttribute('aria-pressed',String(target==='write'));
 el('studyTab').setAttribute('aria-pressed',String(target==='study'));
 if(el('casesTab'))el('casesTab').setAttribute('aria-pressed',String(target==='cases'));
 if(target==='study'&&snapshot!==localStorage.getItem(key))sync();
 if(target==='cases')window.paperCases?.render?.();
 window.scrollTo(0,0);
}
el('studyTab').onclick=()=>switchTab('study');el('writeTab').onclick=()=>switchTab('write');
if(el('casesTab'))el('casesTab').onclick=()=>switchTab('cases');
el('unlink').onclick=()=>{delete el('linked').dataset.project;el('linked').hidden=true;window.paperShelf?.setScope?.('all');preview()};
$('sendWriting').onclick=()=>handoffToWriting(null,false);
$('obOpen').onclick=()=>{$('moreMenu').hidden=true;window.openPaperReview(current)};
$('sendBoard').onclick=()=>handoffToWriting(stageProgress(current).currentStage,true);
})();