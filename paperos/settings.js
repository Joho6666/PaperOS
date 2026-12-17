const $=x=>document.getElementById(x);
function bindSecret(secretKey,inputId,saveId,clearId,stateId,savedMsg,emptyMsg){
 async function refresh(){
  try{
   const r=await fetch('/secrets');if(!r.ok)throw Error();
   const x=(await r.json()).find(i=>i.key===secretKey);
   $(stateId).textContent=x?.saved?savedMsg:emptyMsg;
  }catch{$(stateId).textContent='暂时无法读取配置状态'}
 }
 async function update(method){
  const v=$(inputId).value.trim();
  if(method==='PUT'&&!v)return $(stateId).textContent='请输入密钥';
  $(inputId).value='';$(saveId).disabled=$(clearId).disabled=true;
  try{
   const r=await fetch('/secrets/'+secretKey,{method,...(method==='PUT'?{body:JSON.stringify({value:v})}:{})});
   if(!r.ok)throw Error();
   await refresh();
  }catch{$(stateId).textContent='操作失败，请重新核对配置'}
  finally{$(saveId).disabled=$(clearId).disabled=false}
 }
 $(saveId).onclick=()=>update('PUT');
 $(clearId).onclick=()=>update('DELETE');
 refresh();
}
bindSecret('zotero_api_key','zkey','zsave','zclear','zstate','已保存 Zotero API Key，可在「文献库 → Zotero / 导入」同步云端文献。','未配置云端密钥。仍可直接连接本机 Zotero 7 或导入 .bib / .ris / .json。');
bindSecret('originality_api_key','key','save','clear','state','已保存，尚未验证平台可用性','未配置。当前仅运行本地比对。');

bindSecret('tikhub_api_key','thkey','thsave','thclear','thstate','已保存。未发起付费验证。','未配置备用直连。独立 TikHub 搜索插件的密钥在该插件中管理。');
