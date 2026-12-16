async function paperReview(a,callId){
 const action=a.action||'preview';
 if(localStorage.getItem('paperos.orchbee.enabled')!=='1'){
  if(action==='preview')return {enabled:false,workers:0};
  throw Error('Orchbee 未开启。请先在 PaperOS 设置中心的全局页启用。');
 }
 if(action==='environment'){
  const result=await cindy.node.request({method:'environment',params:{},timeoutMs:10000});
  if(!result.ok)throw Error(result.message||'环境检查失败');
  return result.result;
 }
 function project(){const d=read(),matches=d.projects.filter(p=>a.projectId?p.id===a.projectId:p.title===a.project);if(matches.length!==1||d.projects.filter(x=>x.title===matches[0].title).length!==1)throw Error('请选择唯一的已保存项目');return {d,p:matches[0]}}
 const {d,p}=project(),own=k=>d[k].filter(x=>x.project===p.title);
 const packet={ai:a.ai===true,text:String(a.text||''),instructions:p.instructions||'',categories:own('kbFiles').filter(f=>!f.tags?.includes('Orchbee')).map(f=>f.category),sources:own('sources').map(({title,authors,year,doi,url,verified})=>({title,authors,year,doi,url,verified})),variables:own('data').flatMap(x=>x.variables||[]),outline:own('outlines').flatMap(x=>x.items||[])};
 if(action==='preview')return {project:p.title,sources:packet.sources.length,variables:packet.variables.length,characters:packet.text.length,workers:packet.ai?3:0};
 if(!['start','list','status'].includes(action))throw Error('未知核查操作');
 if(action==='start'&&packet.ai&&(a.confirm!==true||!packet.text.trim()))throw Error('请提供稿件并确认调用三次本机 Codex，可能消耗额度');
 const r=await cindy.node.request({method:action,params:{projectId:p.id,run:a.run,retry:a.retry,packet:action==='start'?packet:undefined},timeoutMs:38000,...(callId?{callId}:{})});
 if(!r.ok)throw Error(r.message||'无法连接本机核查服务');
 const s=r.result;if(action==='list')return s;
 if(action==='start'||s.report){
  const {d:latest,p:target}=project();if(target.id!==p.id||target.title!==p.title)throw Error('项目已切换，请重新打开该项目');
  const marker='Orchbee '+s.run+' '+(s.report?'结果':'派发');
  if(!target.logs.some(x=>x.text?.startsWith(marker))){
   const summary=s.report?'本地初筛 '+s.count+' 项提醒，'+(s.state==='partial'?'部分模型失败':'待人工复核'):'状态 '+s.state;
   if(s.report)registerDeliverableFile(latest,target,{name:'协作核查-'+s.run+'.json',path:s.path,sha256:s.sha256,category:'其他资料',note:summary,stageName:'协作核查',tags:['Orchbee'],excerpt:s.report.issues.map(x=>x.role+' · '+x.text).join('\n')});
   target.logs.unshift({id:crypto.randomUUID(),at:new Date().toISOString(),stageName:'协作核查',stageId:'',text:marker+' · '+summary});write(latest);
  }
 }
 return s;
}
