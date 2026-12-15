(function(){
  "use strict";
  var P3_EXT_KEY = "paperos.extra.v1";
  var P3_PENDING_KEY = "paperos.extra.pending.v1";
  var P3_DEFAULT_TEMPLATES=[
    {id:"tpl-taskbook",type:"taskbook",name:"通用任务书结构",content:"一、论文题目\n二、研究对象与范围\n三、研究目标\n四、主要研究内容\n五、研究方法与技术路线\n六、进度安排\n七、预期成果\n八、指导教师意见（留空）"},
    {id:"tpl-proposal",type:"proposal",name:"通用开题报告结构",content:"一、选题背景与研究意义\n二、国内外研究现状与文献评述\n三、研究内容与拟解决的关键问题\n四、研究方法与技术路线\n五、创新点与预期成果\n六、研究进度安排\n七、参考文献"},
    {id:"tpl-thesis",type:"thesis",name:"学位论文结构",content:"摘要\n关键词\n第一章 绪论\n第二章 文献综述与理论基础\n第三章 研究设计\n第四章 结果与分析\n第五章 结论与建议\n参考文献\n附录\n致谢"},
    {id:"tpl-charts",type:"charts",name:"科研图表规范",content:"图题置于图下，表题置于表上；编号连续；注明数据来源与单位；优先使用三线表；矢量图使用统一配色。"},
    {id:"tpl-layout",type:"layout",name:"通用论文排版规则",content:"中文正文宋体小四；西文 Times New Roman；行距 1.5 倍；一级标题黑体三号；页边距上下 2.54cm、左右 3.17cm；图下表上；参考文献 GB/T 7714。"},
    {id:"tpl-ppt",type:"ppt",name:"答辩 PPT 结构",content:"封面\n研究背景与问题\n文献与方法\n结果与分析\n结论与建议\n研究不足与展望\n致谢与问答"},
    {id:"tpl-refine",type:"refine",name:"学术精修规则",content:"只调整表达，不添加事实；保留文献角标、数字、变量、公式与专有术语；避免机械排比、空泛套话和口语化表达。"},
    {id:"tpl-creator",type:"creator",name:"学术文章创作规则",content:"先列研究问题与结构，再展开论证；区分事实、推断和待补证据；不编造数据、文献或研究经历。"},
    {id:"tpl-quality",type:"quality",name:"论文质量检查清单",content:"检查标题层级、引用编号、图表题注、数据与单位一致性、空泛套话、重复表达和待补占位。"}
  ];
  function p3Id(p){ return p + "-" + Date.now() + "-" + Math.random().toString(36).slice(2,7); }
  function p3ReadExt(){
    try{ var d = JSON.parse(localStorage.getItem(P3_EXT_KEY) || "null"); if(d && typeof d === "object") return d; }catch(e){}
    return {version:1, settings:{global:{model:"跟随当前任务",pointsPerK:10,style:"学术、客观、简洁",reviewMode:"both",citationProtection:true,numberProtection:true,webSearch:false,freeTextLimit:20000,maxWordMB:20,modules:{},moduleDefaults:{}},overrides:{}}, templates:P3_DEFAULT_TEMPLATES.map(function(x){return Object.assign({},x);}), presets:[], refineJobs:[], creatorJobs:[], usageEvents:[], detectionNotes:[]};
  }
  function p3WriteExt(d){ localStorage.setItem(P3_EXT_KEY, JSON.stringify(d)); }
  function p3SplitParagraphs(t){ return String(t || "").replace(/\r\n/g, "\n").split(/\n+/).map(function(x){ return x.trim(); }).filter(Boolean); }
  function p3Estimate(text, pts){
    var s=String(text||""); var chars=s.length, charsNoSpace=s.replace(/\s/g,"").length;
    var base=Number.isFinite(Number(pts))?Number(pts):10;
    return {chars:chars, charsNoSpace:charsNoSpace, estTokens:Math.ceil(chars/4), estPoints:Number((charsNoSpace/1000*base).toFixed(2))};
  }
  function p3Protect(text){
    var tokens=[], s=String(text||"");
    var patterns=[/\$\$[\s\S]*?\$\$/g,/\\\([\s\S]*?\\\)/g,/\$[^$\n]{1,120}\$/g,/https?:\/\/[^\s)，。；;]+/g,/10\.\d{4,9}\/[^\s，。；;]+/g,/\[\d+(?:\s*[-–,，、]\s*\d+)*\]/g,/[（(][^（）()\n]{1,30}(?:19|20)\d{2}[a-z]?[）)]/g,/[A-Za-zα-ωΑ-Ω][A-Za-z0-9_α-ωΑ-Ω]*(?:\s*[=<>+−\-×÷/]\s*[A-Za-z0-9_α-ωΑ-Ω.]+)+/g,
/\b(?:19|20)\d{2}\b/g,/\b\d+(?:\.\d+)?%?\b/g];
    patterns.forEach(function(re){ s=s.replace(re,function(m){ var k="⟦P"+tokens.length+"⟧"; tokens.push(m); return k; }); });
    return {text:s,tokens:tokens};
  }
  function p3Restore(s,tokens){ for(var i=0;i<tokens.length;i++) s=s.split("⟦P"+i+"⟧").join(tokens[i]); return s; }
  function p3AutoRevise(text, english, protect){
    var lines=String(text||"").replace(/\r\n/g,"\n").split("\n"), out=[], changes=[];
    lines.forEach(function(line){
      if(!line.trim()){ out.push(""); return; }
      var g = protect !== false ? p3Protect(line) : {text:line,tokens:[]};
      var s=g.text;
      s=s.replace(/[\u00a0\u3000]+/g," ").replace(/[ \t]+/g," ").replace(/ {2,}/g," ").trim();
      var pairs = english ? [[/In conclusion[,，]?\s*/gi,"Overall, "],[/It is worth noting that\s*/gi,"Notably, "],[/First of all[,，]?\s*/gi,"First, "],[/Secondly[,，]?\s*/gi,"Second, "],[/In addition[,，]?\s*/gi,"Additionally, "],[/Due to the fact that\s*/gi,"Because "],[/has a significant impact on/gi,"affects"],[/plays an important role in/gi,"contributes to"]] : [[/综上所述[，,]?\s*/g,"因此，"],[/由此可见[，,]?\s*/g,"可见，"],[/值得注意的是[，,]?\s*/g,"需要注意的是，"],[/需要指出的是[，,]?\s*/g,"需要说明的是，"],[/众所周知[，,]?\s*/g,""],[/显而易见[，,]?\s*/g,""],[/不可否认的是[，,]?\s*/g,""],[/毋庸置疑[，,]?\s*/g,""],[/除此之外[，,]?\s*/g,"此外，"],[/与此同时[，,]?\s*/g,"同时，"],[/在此基础上[，,]?\s*/g,"据此，"],[/总而言之[，,]?\s*/g,"总体而言，"],[/首先[，,]\s*/g,""],[/其次[，,]\s*/g,"进一步，"],[/最后[，,]\s*/g,"最终，"],[/对其进行了研究/g,"研究了其"],[/具有一定的/g,"具有"],[/非常重要/g,"重要"],[/非常显著/g,"显著"],[/；/g,"。"],[/——/g,"，"],[/，，+/g,"，"],[/。。+/g,"。"],[/\s+([，。；：！？])/g,"$1"]];
      pairs.forEach(function(p){ s=s.replace(p[0],p[1]); });
      s=s.replace(/\s+([，。；：！？])/g,"$1").replace(/^[，。；：]+/,"").trim();
      var restored=p3Restore(s,g.tokens), raw=protect !== false ? p3Restore(g.text,g.tokens) : g.text;
      if(restored !== raw) changes.push({from:raw,to:restored});
      out.push(restored !== raw ? restored : line);
    });
    var revised=out.join("\n");
    return {revised:revised, changed:revised!==String(text||""), changes:changes};
  }
  function p3ParseJson(txt){
    var s=String(txt||"").trim().replace(/^\x60{3}(?:json)?\s*/i,"").replace(/\x60{3}$/,"");
    var a=s.indexOf("["), o=s.indexOf("{"); var start = a>=0 && (o<0 || a<o) ? a : o;
    if(start<0) return null;
    var end = s[start]==="[" ? s.lastIndexOf("]") : s.lastIndexOf("}");
    if(end<start) return null;
    try{ return JSON.parse(s.slice(start,end+1)); }catch(e){ return null; }
  }
  function p3GenerateDrafts(spec){
    var titles=Array.isArray(spec.titles)?spec.titles:p3SplitParagraphs(spec.titles||"");
    var variants=Math.max(1,Math.min(10,Number(spec.variants)||1));
    var length=Number(spec.length)||1200, style=spec.style||"学术论文";
    var angles=["理论机制与概念界定","实证设计与数据来源","案例比较与实践启示","文献述评与研究缺口","政策分析与优化路径"];
    var drafts=[];
    titles.forEach(function(title,ti){
      for(var vi=0;vi<variants;vi++){
        var angle=(variants>1||spec.differentAngles)?angles[(ti*variants+vi)%angles.length]:"综合论证";
        var sections=[["一、研究问题与背景","围绕“"+title+"”明确研究对象、范围与核心问题。此处仅给出写作骨架，具体背景与数据须依据真实材料补充。"],["二、文献与理论依据","从"+angle+"角度梳理已有研究，列出经核验的来源。"],["三、研究设计与方法","说明资料获取、样本或案例选择、变量与分析方法；拟采用数据与已完成内容分开标注。"],["四、分析与讨论","结合真实数据或案例展开论证，不得补造统计结果或文献。"],["五、结论与局限","回答研究问题，说明适用边界、局限与后续研究方向。"]];
        var lines=["# "+title,"","写作风格："+style+"｜目标字数：约 "+length+" 字｜角度："+angle,""];
        sections.forEach(function(s){ lines.push("## "+s[0],s[1],""); });
        drafts.push({id:"draft-"+Date.now()+"-"+ti+"-"+vi,title:title,variant:vi+1,angle:angle,length:length,style:style,outline:sections.map(function(x){return x[0];}),content:lines.join("\n")});
      }
    });
    return drafts;
  }
  function p3ReadPending(){ try{ return JSON.parse(localStorage.getItem(P3_PENDING_KEY)||"{}"); }catch(e){ return {}; } }
  function p3WritePending(p){ localStorage.setItem(P3_PENDING_KEY, JSON.stringify(p)); }
  function p3SavePendingJob(jobId,job){ var pending=p3ReadPending(); pending[jobId]=job; p3WritePending(pending); }
  var p3Inflight={};
  async function p3StartAiJob(kind, payload, prompt, requestKey){
    if(!cindy.tasks) throw Error("当前 Cindy 未提供任务接口");
    requestKey=String(requestKey||p3Id("p3-request"));
    var pending=p3ReadPending(), existingId="";
    Object.keys(pending).some(function(k){ if(pending[k] && pending[k].requestKey===requestKey){ existingId=k; return true; } return false; });
    if(existingId && pending[existingId].runId) return {jobId:existingId};
    if(p3Inflight[requestKey]) return await p3Inflight[requestKey];
    var promise=(async function(){
      var jobId=existingId||p3Id("p3-ai-"+kind), job=existingId?pending[existingId]:null;
      try{
        if(!job){
          var task=await cindy.tasks.create({title:(kind==="refine"?"PaperOS · 精修任务 · ":"PaperOS · 文章创作 · ")+String(payload.title||"").slice(0,30),requestKey:requestKey+"-create",isolatedWorkspace:true});
          job={kind:kind,taskId:task.taskId,revision:task.revision,runId:"",payload:payload,prompt:prompt,requestKey:requestKey,at:Date.now()};
          p3SavePendingJob(jobId,job);
        }
        if(!job.runId){
          if(!job.taskId) throw Error("任务回执缺少 taskId");
          var run=await cindy.tasks.send({taskId:job.taskId,expectedRevision:job.revision,requestKey:jobId+"-send",text:job.prompt||prompt});
          if(!run.runId) throw Error("派发回执缺失");
          job.runId=run.runId; job.revision=run.revision||job.revision; job.dispatchedAt=Date.now(); p3SavePendingJob(jobId,job);
        }
        return {jobId:jobId};
      }catch(e){
        if(existingId) throw e;
        // 保留已创建的任务记录；同一 requestKey 再次进入时可继续派发，避免重复创建。
        throw e;
      }
    })();
    p3Inflight[requestKey]=promise;
    try{ return await promise; } finally { delete p3Inflight[requestKey]; }
  }
  async function p3ReadOutput(job, r){
    var after=null, found=null, last=null;
    do{
      var page=await cindy.tasks.readMessages({taskId:job.taskId,limit:100,...(after?{after:after}:{})});
      var items=page.items||[];
      items.forEach(function(it){ if(it && typeof it.content==="string" && it.content.trim()){ last=it; if(r.outputMessageId && it.id===r.outputMessageId) found=it; } });
      after=page.nextCursor;
    }while(after && !found);
    var msg=found || (last && last.content !== job.prompt ? last : null);
    return String((msg && msg.content) || (r.preview && r.preview.text) || "");
  }
  function p3NormalizeRefine(job, content){
    var parsed=p3ParseJson(content);
    var arr=Array.isArray(parsed)?parsed:(parsed && Array.isArray(parsed.paragraphs)?parsed.paragraphs:null);
    if(arr && arr.every(function(x){ return typeof x === "string"; })) return arr;
    var fallback=p3SplitParagraphs(content);
    return fallback.length ? fallback : [""];
  }
  function p3NormalizeDrafts(job, content){
    var parsed=p3ParseJson(content);
    var arr=Array.isArray(parsed)?parsed:(parsed && Array.isArray(parsed.drafts)?parsed.drafts:null);
    if(arr && arr.length){
      return arr.map(function(x,i){ return {id:"ai-draft-"+Date.now()+"-"+i,title:String(x.title||(job.payload.titles&&job.payload.titles[0])||"未命名"),variant:Number(x.variant)||1,angle:String(x.angle||(job.payload.differentAngles?"模型规划角度":"综合论证")),length:Number(job.payload.length)||1200,style:job.payload.style||"学术论文",outline:Array.isArray(x.outline)?x.outline:[],content:String(x.content||x.body||"")}; });
    }
    return [{id:"ai-draft-"+Date.now(),title:(job.payload.titles&&job.payload.titles[0])||"未命名",variant:1,angle:job.payload.differentAngles?"模型规划角度":"综合论证",length:Number(job.payload.length)||1200,style:job.payload.style||"学术论文",outline:[],content:String(content||"")}];
  }
  async function p3PollAiJob(jobId){
    var pending=p3ReadPending(), job=pending[jobId];
    if(!job) throw Error("未找到该 AI 任务");
    if(!job.runId) return {status:"running", preview:"正在派发到任务队列…", progress:"dispatching"};
    var r=await cindy.tasks.getRun({runId:job.runId});
    if(["completed","succeeded"].includes(r.status)){
      var content=await p3ReadOutput(job, r);
      if(job.kind==="refine") return {status:"completed", revised:p3NormalizeRefine(job, content), raw:content};
      return {status:"completed", drafts:p3NormalizeDrafts(job, content), raw:content};
    }
    if(["failed","cancelled","canceled","interrupted","rejected"].includes(r.status)){
      return {status:"failed", error:(r.error && r.error.message) || r.status};
    }
    return {status:"running", preview:(r.preview && r.preview.text) || ""};
  }
  var tools=new Set(["refine_document","create_articles","manage_templates","usage_summary","reverse_reference"]);
  var actions=new Set(["p3RefineStart","p3RefinePoll","p3CreatorStart","p3CreatorPoll"]);
  async function handleTool(m){
    try{
      var a=m.args||{};
      if(m.tool==="refine_document"){
        var d=p3ReadExt();
        var res=p3AutoRevise(a.text||"", !!a.english, a.protect !== false);
        var job={id:p3Id("refine"),at:new Date().toISOString(),title:String(a.text||"").slice(0,24)+"…",project:a.project||"",original:String(a.text||""),revised:res.revised,decisions:[],result:res.revised,mode:a.mode||"paragraph"};
        d.refineJobs=d.refineJobs||[]; d.refineJobs.unshift(job); if(d.refineJobs.length>30) d.refineJobs.length=30;
        var pts=(d.settings&&d.settings.global&&d.settings.global.pointsPerK)||10;
        var usage=p3Estimate(a.text||"",pts);
        d.usageEvents=d.usageEvents||[]; d.usageEvents.unshift({id:p3Id("use"),at:new Date().toISOString(),kind:"refine-tool",project:a.project||"",chars:usage.chars,points:usage.estPoints,note:"Agent 工具规则精修"});
        p3WriteExt(d);
        cindy.send({type:"tool-result",callId:m.callId,ok:true,result:{jobId:job.id,revised:res.revised,changed:res.changed,changes:res.changes,usage:usage}}); return;
      }
      if(m.tool==="create_articles"){
        var d2=p3ReadExt();
        var titles=Array.isArray(a.titles)?a.titles:p3SplitParagraphs(a.titles||"");
        var drafts=p3GenerateDrafts({titles:titles,requirements:a.requirements||"",style:a.style||"学术论文",length:a.length||1200,variants:a.variants||1,differentAngles:!!a.differentAngles});
        var job2={id:p3Id("creator"),at:new Date().toISOString(),project:a.project||"",spec:{titles:titles,style:a.style||"学术论文",length:a.length||1200,variants:a.variants||1,requirements:a.requirements||"",webSearch:false},drafts:drafts};
        d2.creatorJobs=d2.creatorJobs||[]; d2.creatorJobs.unshift(job2); if(d2.creatorJobs.length>20) d2.creatorJobs.length=20;
        var pts2=(d2.settings&&d2.settings.global&&d2.settings.global.pointsPerK)||10;
        var usage2=p3Estimate(titles.join("\n"),pts2);
        d2.usageEvents=d2.usageEvents||[]; d2.usageEvents.unshift({id:p3Id("use"),at:new Date().toISOString(),kind:"creator-tool",project:a.project||"",chars:usage2.chars,points:usage2.estPoints,note:"Agent 工具创作骨架"});
        p3WriteExt(d2);
        cindy.send({type:"tool-result",callId:m.callId,ok:true,result:{jobId:job2.id,titles:titles,drafts:drafts,usage:usage2}}); return;
      }
      if(m.tool==="manage_templates"){
        var d3=p3ReadExt(); d3.templates=d3.templates||[];
        if(a.action==="list"){ var result={templates:d3.templates}; cindy.send({type:"tool-result",callId:m.callId,ok:true,result:result}); return; }
        if(a.action==="save"){
          if(!a.name||!a.type||!a.content) throw Error("保存模板需要 name、type 和 content");
          var ex=a.id?d3.templates.find(function(t){return t.id===a.id;}):d3.templates.find(function(t){return t.name===a.name && t.type===a.type;});
          if(ex){ ex.name=a.name; ex.type=a.type; ex.content=a.content; ex.updatedAt=new Date().toISOString(); }
          else { ex={id:p3Id("tpl"),name:a.name,type:a.type,content:a.content,createdAt:new Date().toISOString()}; d3.templates.unshift(ex); }
          p3WriteExt(d3); cindy.send({type:"tool-result",callId:m.callId,ok:true,result:{template:ex,templates:d3.templates}}); return;
        }
        if(a.action==="delete"){
          var before=d3.templates.length; d3.templates=d3.templates.filter(function(t){ return t.id!==a.id; }); p3WriteExt(d3);
          cindy.send({type:"tool-result",callId:m.callId,ok:true,result:{deleted:before!==d3.templates.length,templates:d3.templates}}); return;
        }
        if(a.action==="export"){ cindy.send({type:"tool-result",callId:m.callId,ok:true,result:{templates:d3.templates}}); return; }
        throw Error("不支持的模板操作");
      }

      if(m.tool==="reverse_reference"){
        var intel = globalThis.P3_REVERSE_INTEL || {meta:{},modules:[],apiCatalog:[],backlog:[],pricing:{},rules:{}};
        var q = String(a.query || "").trim().toLowerCase();
        var modFilter = String(a.module || "").trim().toLowerCase();
        var status = a.status || "";
        var limit = Math.max(1, Math.min(50, Number(a.limit) || 15));
        function match(s){ return !q || String(s || "").toLowerCase().indexOf(q) >= 0; }
        var mods = (intel.modules || []).filter(function(m){
          if(status && m.migrationStatus !== status) return false;
          if(modFilter && m.id.toLowerCase() !== modFilter && m.name.toLowerCase().indexOf(modFilter) < 0) return false;
          return match([m.id,m.name,m.summary,m.route].concat(m.buttons || [], m.labels || [], m.apiRefs || []).join(" "));
        }).slice(0, limit).map(function(m){ return {id:m.id,name:m.name,portal:m.portal,route:m.route,summary:m.summary,migrationStatus:m.migrationStatus,buttons:(m.buttons||[]).slice(0,12),labels:(m.labels||[]).slice(0,10),apiRefs:(m.apiRefs||[]).slice(0,10)}; });
        var apis = (intel.apiCatalog || []).filter(function(x){
          if(modFilter && !(x.moduleIds || []).some(function(id){ return id.toLowerCase().indexOf(modFilter) >= 0; })) return false;
          return match([x.method,x.url,x.dataClass].join(" "));
        }).slice(0, limit);
        var backlog = (intel.backlog || []).filter(function(b){
          if(status && status !== "backlog") return false;
          return match([b.id,b.name,b.reason,b.route].join(" "));
        }).slice(0, limit);
        var result={meta:intel.meta || {},modules:mods,apis:apis,backlog:backlog};
        if(q && (q.indexOf("价格")>=0 || q.indexOf("费率")>=0 || q.indexOf("points")>=0 || q.indexOf("token")>=0)) result.pricing=intel.pricing || {};
        if(q && (q.indexOf("规则")>=0 || q.indexOf("字数")>=0 || q.indexOf("范围")>=0)) result.rules=intel.rules || {};
        if(!q || /算法|原理|逻辑|怎么|改写|润色|真人|ppt|排版|质检|开题|任务书|文章/i.test(q)) result.algorithms=intel.algorithms || {};
        cindy.send({type:"tool-result",callId:m.callId,ok:true,result:result}); return;
      }

      if(m.tool==="usage_summary"){
        var d4=p3ReadExt(); var events=(d4.usageEvents||[]).filter(function(e){ return !a.project || e.project===a.project; });
        var limit=Math.max(1,Math.min(100,Number(a.limit)||20));
        var totalChars=0,totalPoints=0; events.forEach(function(e){ totalChars+=Number(e.chars)||0; totalPoints+=Number(e.points)||0; });
        cindy.send({type:"tool-result",callId:m.callId,ok:true,result:{project:a.project||null,totalEvents:events.length,totalChars:totalChars,totalPoints:Number(totalPoints.toFixed(2)),refineJobs:(d4.refineJobs||[]).length,creatorJobs:(d4.creatorJobs||[]).length,recent:events.slice(0,limit)}}); return;
      }
    }catch(e){ cindy.send({type:"tool-result",callId:m.callId,ok:true,result:{error:e.message}}); return; }
  }
  async function handleAction(m){
    if(m.op==="p3RefineStart"){
      var paras=Array.isArray(m.paragraphs)?m.paragraphs:p3SplitParagraphs(m.text||"");
      var opts=m.options||{};
      var rules=(opts.english?"Use clear academic English. ":"使用客观、简洁的中文学术语体。")+(opts.protect!==false?"保留文献角标、数字、变量、公式、DOI与URL。":"")+"只修改表达，不添加事实，不编造文献或数据，不改变段落数量。只返回JSON数组，每个元素是一段修改后的文字，不要Markdown代码块。"+(opts.retryAttempt?" 上次改写仍与原文过于相似或改变了受保护内容，本次请显著重组句式和表达，但必须保持原意，并原样保留所有公式、引文、数字和变量符号。":"");
      var prompt=rules+"\n"+JSON.stringify({style:opts.style||"",paragraphs:paras});
      return await p3StartAiJob("refine",{title:(paras[0]||"").slice(0,20)},prompt,m.requestKey);
    }
    if(m.op==="p3RefinePoll") return await p3PollAiJob(m.jobId);
    if(m.op==="p3CreatorStart"){
      var spec={titles:m.titles||[],requirements:m.requirements||"",style:m.style||"学术论文",length:m.length||1200,variants:m.variants||1,differentAngles:!!m.differentAngles,webSearch:!!m.webSearch};
      var prompt2="你是论文与文章写作助手。请根据要求创作，严格区分真实材料、推断与待补内容，不编造文献、数据或研究经历。"+(spec.webSearch?"可使用联网检索，但必须保留可核验来源，无法核验的标为待补。":"不要假设已联网或虚构来源。")+"只返回JSON数组，每项为{title,variant,angle,outline:[...],content:'完整正文'}。要求："+JSON.stringify(spec);
      return await p3StartAiJob("creator",{title:(spec.titles[0]||""),titles:spec.titles,length:spec.length,style:spec.style,differentAngles:spec.differentAngles},prompt2,m.requestKey);
    }
    if(m.op==="p3CreatorPoll") return await p3PollAiJob(m.jobId);
    throw Error("未知 PaperOS 3.0 动作");
  }
  globalThis.PaperOS3={ hasTool:function(n){return tools.has(n);}, handleTool:handleTool, isAction:function(op){return actions.has(op);}, handleAction:handleAction };
})();
