const $=x=>document.getElementById(x),key='originality_api_key';
async function state(){try{const r=await fetch('/secrets');if(!r.ok)throw Error();const x=(await r.json()).find(x=>x.key===key);$('state').textContent=x?.saved?'已保存，尚未验证平台可用性':'未配置。当前仅运行本地比对。'}catch{$('state').textContent='暂时无法读取配置状态'}}
async function update(method){const v=$('key').value.trim();if(method==='PUT'&&!v)return $('state').textContent='请输入密钥';$('key').value='';$('save').disabled=$('clear').disabled=true;
try{const r=await fetch('/secrets/'+key,{method,...(method==='PUT'?{body:JSON.stringify({value:v})}:{})});if(!r.ok)throw Error();await state()}catch{$('state').textContent='操作失败，请重新核对配置'}finally{$('save').disabled=$('clear').disabled=false}}
$('save').onclick=()=>update('PUT');$('clear').onclick=()=>update('DELETE');state()
