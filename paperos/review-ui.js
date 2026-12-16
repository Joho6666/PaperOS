;(()=>{
 const root=document.getElementById('studyPane').shadowRoot;
 const key='paperos.orchbee.enabled';
 const enabled=()=>localStorage.getItem(key)==='1';
 function syncReview(){
  const active=enabled();
  root.getElementById('obOpen').hidden=!active;
  if(!active&&dialog.open)dialog.close();
  const toggle=document.getElementById('obToggle');
  if(toggle){toggle.checked=active;document.getElementById('obCheck').hidden=!active;
   document.getElementById('obHint').textContent=active?'已启用。项目更多菜单可启动本机核查，模型调用需单独确认。':'已关闭。普通论文流程无需安装额外工具。';}
 }
 window.renderReviewSettings=body=>{
  const card=document.createElement('section');card.className='p3-card';card.style.marginTop='16px';
  card.innerHTML='<h2>后台协作（可选）</h2><label class="p3-check"><input id="obToggle" type="checkbox"> 启用 Orchbee 协作核查</label><p>需本机安装 Orchbee 和 Node.js 18+。仅模型复核需要 Codex。关闭后已启动的任务仍会继续。</p><button id="obCheck" type="button" hidden>检测环境</button><p id="obHint" role="status"></p>';
  body.append(card);syncReview();
  const hint=card.querySelector('#obHint'),button=card.querySelector('#obCheck');
  card.querySelector('#obToggle').onchange=e=>{try{localStorage.setItem(key,e.target.checked?'1':'0');syncReview()}catch{syncReview();hint.textContent='保存失败，请检查本机存储。'}};
  button.onclick=async()=>{if(!enabled())return;button.disabled=true;
   try{const env=await rpc('orchbeeReview',{args:{action:'environment'}});if(enabled())hint.textContent=env.message}
   catch(e){if(enabled())hint.textContent=e.message}finally{button.disabled=false}};
 };
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null)syncReview()});
 const dialog=document.createElement('dialog');dialog.id='obReview';
 dialog.innerHTML='<style>#obReview{width:min(620px,94vw);max-height:90vh;overflow:auto;color:var(--text-primary,CanvasText);background:var(--surface,Canvas);border:1px solid var(--border-default,#8886);border-radius:16px;padding:20px;box-sizing:border-box;font-size:14px}#obReview::backdrop{background:#10142166}#obReview header,#obReview footer{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:space-between}#obReview button,#obReview textarea,#obReview select{border:1px solid #90909066;border-radius:8px;padding:8px;background:transparent;color:inherit;font:inherit}#obReview button{cursor:pointer}#obReview button:disabled{opacity:.5}#obReview textarea,#obReview select{box-sizing:border-box;width:100%;margin:10px 0}#obReview pre{white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;line-height:1.7;font:inherit}#obReview p{line-height:1.6;overflow-wrap:anywhere}#obReview #obStart{background:#126455;color:white}#obReview input{width:auto}#obReview label{display:block;margin:10px 0}</style><header><b>Orchbee · 协作核查</b><button id="obClose">关闭</button></header><p id="obTitle"></p><input type="file" accept=".docx,.txt,.md" id="obFile"><textarea id="obText" rows="4" maxlength="80000" placeholder="粘贴正文或选取文件。留空只检查项目登记资料。"></textarea><label><input type="checkbox" id="obAI"> 使用 Codex 并行核查并独立复核</label><p id="obInfo">默认仅在本机检查资料登记、题录缺项和单编号引文。任务副本保留在本机，原稿不变。</p><footer><button id="obStart">启动本机核查</button><button id="obRefresh">刷新与回收</button></footer><select aria-label="历史核查" id="obHistory"></select><div id="obState" role="status"></div><pre id="obOutput"></pre></dialog>';
 root.append(dialog);syncReview();const $=id=>root.getElementById('ob'+id);let projectId,seq=0,timer,lock=false;
 const labels={starting:'正在派发',running:'核查中',review:'待人工复核',partial:'部分失败',unknown:'状态未确认，请查看 Orchbee',failed:'启动或执行失败'};
 const call=(action,args={})=>rpc('orchbeeReview',{args:{action,projectId,...args}});
 function fail(e){$('State').textContent=e.message}
 $('Close').onclick=()=>dialog.close();dialog.onclose=()=>{clearTimeout(timer);seq++;$('Text').value='';$('File').value='';$('Output').textContent=''};
 $('AI').onchange=()=>{$('Start').textContent=$('AI').checked?'确认并提交给 Codex':'启动本机核查';$('Info').textContent=$('AI').checked?'将正文、项目要求、提纲、文献和变量信息交给本机 Codex 账号的模型服务。最多 3 次调用，可能消耗额度。请先脱敏。':'本机检查登记资料和单编号引文，保留核查副本。不会覆盖原稿。'};
 $('File').onchange=async()=>{const f=$('File').files[0],s=seq;if(!f)return;$('Text').value='';try{const t=/\.docx$/i.test(f.name)?await PaperOSDocx.extractDocxText(await f.arrayBuffer()):await f.text();if(s!==seq)return;if(t.length>80000||!t.trim())throw Error('正文为空或超过 8 万字，请分段粘贴');$('Text').value=t}catch(e){fail(e)}};
 async function refresh(id){
  if(lock)return;lock=true;const s=seq;clearTimeout(timer);$('Start').disabled=true;
  try{const list=await call('list');if(s!==seq)return;
   const menu=$('History');menu.replaceChildren(...list.map(x=>new Option(new Date(x.started).toLocaleString()+' · '+labels[x.state]+' · '+x.run.slice(0,8),x.run)));
   if(!list.length){$('State').textContent='本项目还没有核查记录';return}
   if(list.some(x=>x.run===id))menu.value=id;
   const r=await call('status',{run:menu.value});if(s!==seq)return;
   $('State').textContent=labels[r.state]+' · '+r.run.slice(0,10)+(r.report?' · 已登记到资料库':'');
   $('Output').textContent=[r.error,...Object.entries(r.steps).map(([k,v])=>k+'　'+v),r.report?.scope,...(r.report?.issues||[]).map(i=>i.role+' · '+i.text),...Object.entries(r.report?.reviews||{}).map(([k,v])=>k+'\n'+v),r.path].filter(Boolean).join('\n\n');
   if(['starting','running'].includes(r.state))timer=setTimeout(()=>refresh(r.run),4500);
  }catch(e){fail(e)}finally{lock=false;$('Start').disabled=false}
 }
 $('Refresh').onclick=$('History').onchange=()=>refresh($('History').value);
 $('Start').onclick=async()=>{if(lock)return;const s=seq;lock=true;clearTimeout(timer);$('Start').disabled=true;$('State').textContent='正在创建独立工作区…';$('Output').textContent='';let run;
 try{const ai=$('AI').checked;run=(await call('start',{text:$('Text').value,ai,confirm:ai})).run}catch(e){fail(e)}finally{lock=false;$('Start').disabled=false}if(run&&s===seq)refresh(run)};
 window.openPaperReview=p=>{if(!enabled()||!p||p.id==='new')return;seq++;projectId=p.id;$('Title').textContent=p.title;$('History').replaceChildren();$('AI').checked=false;$('AI').onchange();$('State').textContent='正在加载…';dialog.showModal();refresh()};
})();
