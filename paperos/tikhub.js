async function paperTikHub(m){
 const done=result=>cindy.send({type:'tool-result',callId:m.callId,ok:true,result});
 const fail=message=>cindy.send({type:'tool-result',callId:m.callId,ok:false,errorCode:'TIKHUB_ERROR',message});
 const {source,query}=m.args||{},x=source==='xiaohongshu';
 const networkError=r=>{
  const msg=String(r?.message||'');
  if(/尚未配置|未保存|未填写|未设置|未配置/.test(msg))return fail('PaperOS 中的 TikHub 凭证尚未配置。');
  if(/凭证|密钥|保险库|keychain/i.test(msg))return fail('Cindy 无法加载 TikHub 凭证，请检查保险库状态。');
  if(/白名单|未声明|批准|未授权|权限/.test(msg))return fail('Cindy 未允许此请求，请核对插件网络权限。');
  if(/私网|非公网|内网|保留地址|禁止访问/.test(msg))return fail('网络地址检查未通过，请核对本机 DNS 与代理设置。');
  const codes={NETWORK_TIMEOUT:'请求超时',TLS_ERROR:'TLS 证书校验失败',DNS_FAILED:'域名解析失败',CONNECTION_REFUSED:'连接被拒绝',CONNECTION_RESET:'连接中断',NETWORK_UNREACHABLE:'网络不可达',NETWORK_ERROR:'网络请求失败',NETWORK_INSECURE_ORIGIN:'目标来源未获允许'};
  const k=Object.hasOwn(codes,r?.errorCode)?r.errorCode:'HOST_FETCH_FAILED';
  const sys=msg.match(/\b(?:ECONNRESET|ETIMEDOUT|ENOTFOUND|UND_ERR_[A-Z_]+|ENETUNREACH|ECONNREFUSED|EAI_AGAIN)\b/)?.[0];
  return fail([k,codes[k]||'Cindy 未返回 HTTP 状态码',sys].filter(Boolean).join(' · '));
 };
 const serviceError=code=>fail('TikHub '+Number(code)+' · '+({400:'请求参数无效',401:'身份验证未通过',402:'请检查额度',403:'账号或接口未获授权',404:'接口不存在',422:'参数校验失败',429:'访问频率受限',500:'服务内部错误',502:'网关错误',503:'服务暂不可用',504:'上游超时'}[Number(code)]||'接口请求失败'));
 if(source==='check'){
  try{const r=await cindy.fetch({url:'https://api.tikhub.io/',method:'GET',callId:m.callId,timeoutMs:15000});
   if(!r.ok)return networkError(r);
   return done({connected:true,httpStatus:r.status,notice:'已收到官网响应，尚未验证搜索权限。'});
  }catch(e){return networkError(e)}
 }
 if((!x&&source!=='douyin')||typeof query!=='string'||!query.trim()||query.length>120||/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]|\d{11}|[a-zA-Z0-9+/=_-]{35,}|@/.test(query))return fail('请使用公开脱敏关键词，不含学号、联系方式或密钥。');
 try{
 const q=query.trim();
 if(!m.args.route||m.args.route==='plugin')return done({sent:false,stage:'planned',next:{ghost_id:'tikhub-search',tool:'search',args:{platform:source,query:q,mode:'content'}},notice:'由当前助手核对 TikHub 搜索插件身份和就绪状态，再执行一次。保留原生确认。取消、失败或状态未知时停止，禁止自动重放。'});
 if(m.args.route!=='direct')return fail('未知检索方式');
 const ok=await cindy.confirm({body:'向 TikHub 发送以下关键词，搜索'+(x?'小红书':'抖音')+'一次，可能按次收费。请核对不含个人资料和未公开内容。\n'+q,confirmText:'搜索一次',cancelText:'取消'});
 if(!ok?.ok)return fail("Cindy 无法显示确认框，未发起请求。");if(!ok.confirmed)return done({sent:false,items:[]});
 const base='https://api.tikhub.io/api/v1/';
 const req=x?{method:'GET',url:base+'xiaohongshu/app_v2/search_notes?keyword='+encodeURIComponent(q)+'&page=1&sort_type=general'}:{method:'POST',url:base+'douyin/search/fetch_video_search_v3',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:q,cursor:0,count:10})};
 const r=await cindy.fetch({...req,callId:m.callId,timeoutMs:55000});
 if(!r.ok)return networkError(r);
 if(r.status!==200)return serviceError(r.status);
 if(r.truncated)return fail('响应过大，未解析。');
 let j;try{j=JSON.parse(r.body)}catch{return fail('收到非 JSON 响应，请核查网络与接口。')}
 if(j?.code!=null&&![0,200].includes(Number(j.code)))return serviceError(j.code);
 let a=j.data??j;
 for(let i=0;i<5&&a&&!Array.isArray(a);i++)a=a.items??a.notes??a.aweme_list??a.video_list??a.data??a.results;
 if(!Array.isArray(a))return fail('未识别返回结构，未重试。');
 const items=[],seen=new Set();
 for(const v of a){
 const n=v?.note_card??v?.note??v?.aweme_info??v?.aweme??v;if(!n)continue;
 const id=String(x?n.note_id||n.id||v.id||'':n.aweme_id||'');
 if(!/^[a-zA-Z0-9_-]{5,36}$/.test(id)||seen.has(id))continue;
 seen.add(id);items.push({title:String(n.display_title||n.title||n.note_title||n.desc||'无标题').slice(0,160),excerpt:String(n.desc||n.description||'').slice(0,420),author:String(n.user?.nickname||n.author?.nickname||'').slice(0,64),url:(x?'https://www.xiaohongshu.com/explore/':'https://www.douyin.com/video/')+id});if(items.length===10)break;
 }
 if(a.length&&!items.length)return fail('未识别作品编号，未重试。');
 return done({source,items,notice:'仅作线索，请另核原文和评审依据。'});
 }catch(e){return networkError(e)}
}
