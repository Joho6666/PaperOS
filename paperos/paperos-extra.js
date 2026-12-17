(function(){
  "use strict";
  var core = globalThis.PaperOSCore;
  if(!core){ console.error("PaperOSCore missing"); return; }
  var EXT_KEY = "paperos.extra.v1";
  var RESEARCH_KEY = "research";
  var state = loadState();
  var refineState = {original:"", revised:"", diff:[], decisions:[], sourceDocx:null, sourceName:"", mode:"paragraph", lang:"zh", integrity:null, evaluation:null, previousAttempt:null, aiHistory:[], docxInfo:null};
  var creatorDrafts = [], selectedDraft = 0;
  var activeCreatorJobId = "";
  var activeTool = "creator";
  var settingsTab = "global";
  var currentChartSvg = "";
  var bc = new BroadcastChannel("paperos.v1");

  function $(id){ return document.getElementById(id); }
  function esc(v){ return String(v == null ? "" : v).replace(/[&<>"']/g, function(c){ return ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"})[c]; }); }
  function clone(v){ return JSON.parse(JSON.stringify(v)); }
  function makeId(prefix){ return prefix + "-" + Date.now() + "-" + Math.random().toString(36).slice(2,7); }
  function nowText(){ return new Date().toLocaleString(); }
  function loadState(){
    try{ return core.mergeDefaults(JSON.parse(localStorage.getItem(EXT_KEY) || "null")); }
    catch(e){ return core.mergeDefaults(null); }
  }
  window.addEventListener("storage", function(event){
    if(event.key===EXT_KEY){ state=loadState(); window.dispatchEvent(new Event("paperos-settings")); }
  });
  function saveState(){ localStorage.setItem(EXT_KEY, JSON.stringify(state)); window.dispatchEvent(new Event("paperos-settings")); }
  function notice(el, msg, kind){ if(!el) return; el.textContent = msg || ""; el.className = "p3-notice" + (kind ? " " + kind : ""); }
  function downloadBlob(name, data, mime){
    var blob = data instanceof Blob ? data : new Blob([data], {type: mime || "application/octet-stream"});
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function(){ a.remove(); URL.revokeObjectURL(url); }, 800);
  }
  function getProjects(){
    try{ var d = JSON.parse(localStorage.getItem(RESEARCH_KEY) || "{}"); return Array.isArray(d.projects) ? d.projects : []; }
    catch(e){ return []; }
  }
  function fillProjectSelect(sel, allowEmpty){
    if(!sel) return;
    var current = sel.value || "";
    sel.innerHTML = allowEmpty ? '<option value="">不绑定项目</option>' : "";
    getProjects().forEach(function(p){ var o = document.createElement("option"); o.value = p.title || ""; o.textContent = p.title || "未命名项目"; sel.appendChild(o); });
    if(current && Array.from(sel.options).some(function(o){ return o.value === current; })) sel.value = current;
  }
  function addProjectNote(project, title, category, content){
    if(!project){ return false; }
    try{
      var d = JSON.parse(localStorage.getItem(RESEARCH_KEY) || "{}");
      d.notes = Array.isArray(d.notes) ? d.notes : [];
      d.notes.unshift({id: makeId("note"), project: project, title: title, category: category || "初稿 / 修订稿", tags:["PaperOS "+core.VERSION], sourceRef:"", content: content, pinned:false, created:new Date().toISOString(), updated:new Date().toISOString()});
      localStorage.setItem(RESEARCH_KEY, JSON.stringify(d));window.savePaperArchive?.('知识笔记');
      bc.postMessage({op:"research-change"});
      return true;
    }catch(e){ return false; }
  }
  function recordUsage(kind, text, note, project, extra){
    var u = core.estimateUsage(text || "", state.settings.global.pointsPerK);
    state.usageEvents.unshift(Object.assign({id: makeId("use"), at: new Date().toISOString(), kind: kind, project: project || "", chars: u.chars, points: u.estPoints, note: note || ""}, extra || {}));
    if(state.usageEvents.length > 300) state.usageEvents.length = 300;
    saveState();
    if(settingsTab === "usage" && !$("settingsPane").hidden) renderSettings();
    return u;
  }
  function p3Rpc(op, args){
    return new Promise(function(resolve, reject){
      var id = makeId("p3rpc");
      var done = false;
      function cleanup(){ done = true; bc.removeEventListener("message", onMessage); clearTimeout(timer); }
      function onMessage(e){
        if(!e.data || e.data.id !== id || done) return;
        cleanup(); e.data.error ? reject(Error(e.data.error)) : resolve(e.data.value);
      }
      bc.addEventListener("message", onMessage);
      var timer = setTimeout(function(){ if(!done){ cleanup(); reject(Error("等待插件回执超时，请检查任务列表")); } }, 90000);
      bc.postMessage(Object.assign({op:op, id:id}, args || {}));
    });
  }
  function showPane(name){
    ["writePane","studyPane","casesPane","refinePane","creatorPane","settingsPane"].forEach(function(id){ var el = $(id); if(el) el.hidden = true; });
    var target = name === "write" ? "writePane" : name === "study" ? "studyPane" : name === "cases" ? "casesPane" : name === "refine" ? "refinePane" : name === "creator" ? "creatorPane" : "settingsPane";
    if($(target)) $(target).hidden = false;
    var map = {writeTab:"write", studyTab:"study", casesTab:"cases", refineTab:"refine", creatorTab:"creator", settingsTab:"settings"};
    Object.keys(map).forEach(function(id){ var b = $(id); if(b) b.setAttribute("aria-pressed", String(map[id] === name)); });
    if(name === "cases" && window.paperCases && window.paperCases.render) window.paperCases.render();
    if(name==="refine") fillProjectSelect($("refineProject"),true);
    if(name==="creator") ["creatorProject","tbProject","prProject"].forEach(function(id){ fillProjectSelect($(id),true); });
    window.scrollTo(0, 0);
  }
  function wireNav(){
    var nav = $("paperTabs");
    if(!nav) return;
    function addTab(id, label, icon){
      if($(id)) return;
      var b = document.createElement("button"); b.id = id; b.type = "button"; b.setAttribute("aria-pressed", "false");
      b.innerHTML = '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + icon + '</svg>' + label;
      nav.appendChild(b);
    }
    addTab("refineTab", "精修对照", '<path d="M4 6h16M4 12h10M4 18h7M18 15l3 3-3 3"/>');
    addTab("creatorTab", "创作与工具", '<path d="M12 3 3 8l9 5 9-5-9-5ZM3 13l9 5 9-5M3 18l9 5 9-5"/>');
    addTab("settingsTab", "设置中心", '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.4 1a7 7 0 0 0-1.7-1L14.5 3h-4l-.3 2.6a7 7 0 0 0-1.7 1L6 5.6 4 9l2 1.5a7 7 0 0 0 0 3L4 15l2 3.4 2.5-1a7 7 0 0 0 1.7 1l.3 2.6h4l.3-2.6a7 7 0 0 0 1.7-1l2.4 1 2-3.4-2-1.5c.1-.3.1-.7.1-1Z"/>');
    $("writeTab").addEventListener("click", function(){ showPane("write"); });
    $("studyTab").addEventListener("click", function(){ showPane("study"); });
    if($("casesTab")) $("casesTab").addEventListener("click", function(){ showPane("cases"); });
    $("refineTab").onclick = function(){ showPane("refine"); };
    $("creatorTab").onclick = function(){ showPane("creator"); };
    $("settingsTab").onclick = function(){ showPane("settings"); renderSettings(); };
    var obs = new MutationObserver(function(){
      var wp = $("writePane"), sp = $("studyPane"), cp = $("casesPane");
      if((wp && !wp.hidden) || (sp && !sp.hidden) || (cp && !cp.hidden)){
        ["refinePane","creatorPane","settingsPane"].forEach(function(id){ if($(id)) $(id).hidden = true; });
        if(wp && !wp.hidden){ $("writeTab").setAttribute("aria-pressed","true"); ["studyTab","casesTab","refineTab","creatorTab","settingsTab"].forEach(function(id){ if($(id)) $(id).setAttribute("aria-pressed","false"); }); }
        if(sp && !sp.hidden){ $("studyTab").setAttribute("aria-pressed","true"); ["writeTab","casesTab","refineTab","creatorTab","settingsTab"].forEach(function(id){ if($(id)) $(id).setAttribute("aria-pressed","false"); }); }
        if(cp && !cp.hidden){ $("casesTab").setAttribute("aria-pressed","true"); ["writeTab","studyTab","refineTab","creatorTab","settingsTab"].forEach(function(id){ if($(id)) $(id).setAttribute("aria-pressed","false"); }); }
      }
    });
    ["writePane","studyPane","casesPane"].forEach(function(id){ if($(id)) obs.observe($(id), {attributes:true, attributeFilter:["hidden"]}); });
  }

  function createPanes(){
    var wrap = document.createElement("div");
    wrap.id = "paperos3Wrap";
    wrap.innerHTML = [
      '<main id="refinePane" class="p3-pane" hidden>',
      '  <div class="p3-head"><div><h1>精修对照</h1><p>导入原稿或粘贴正文。逐段核对修改后，再导出修订稿。</p></div></div>',
      '  <section class="p3-card">',
      '    <div class="p3-row">',
      '      <label>处理范围<select id="refineMode"><option value="paragraph">段落精修</option><option value="document">整篇文档</option></select></label>',
      '      <label>绑定项目<select id="refineProject"></select></label>',
      '      <label>语言与语体<select id="refineLang"><option value="zh">中文学术精修</option><option value="english">英文表达润色</option></select></label>',
      '    </div>',
      '    <div class="p3-row" style="margin-top:10px">',
      '      <label class="p3-upload">导入 .txt / .md / .docx<input id="refineFile" type="file" accept=".txt,.md,.docx"></label>',
      '      <button type="button" id="refineSample">填入学术样例</button><button type="button" id="refineClear">清空</button><button type="button" id="refineResume" hidden>恢复任务</button><button type="button" id="refineLoadJob">最近任务</button>',
      '    </div>',
      '    <textarea id="refineInput" maxlength="20000" rows="10" placeholder="粘贴需要精修的论文段落（至少 50 字）..."></textarea>',
      '    <div class="p3-meta"><span id="refineCount">0 / 20,000 字符</span><span id="refineEstimate">预计 0 点</span></div>',
      '    <div class="p3-row p3-between">',
      '      <label class="p3-check"><input type="checkbox" id="refineProtect" checked> 精修时保护引文、数字、公式、原话与标记</label>',
      '      <div class="p3-row"><button type="button" id="refineLocal" class="p3-primary">规则精修</button><button type="button" id="refineAI">AI 精修</button><button type="button" id="refineCopyPrompt">复制 AI 指令</button></div>',
      '    </div>',
      '    <details id="refineComparePanel" class="p3-compare"><summary>已有改稿？粘贴后对照检查</summary>',
      '      <p>按原文顺序粘贴。每个非空行算一段，代码块和多行公式按整体核对。只在本地比对，不调用 AI，不记用量。</p>',
      '      <textarea id="refineCandidate" rows="6" aria-label="已有改稿" placeholder="把改稿粘贴到这里，原稿留在上方"></textarea>',
      '      <button type="button" class="p3-primary" id="refineCheck">对照检查</button>',
      '    </details>',
      '    <div id="refineNotice" class="p3-notice" role="status"></div>',
      '  </section>',
      '  <section id="refineCompareWrap" class="p3-card" hidden style="margin-top:16px">',
      '    <div class="p3-row p3-between"><strong>对照审阅</strong><div class="p3-row"><button type="button" id="refineAcceptAll">接受无提示段</button><button type="button" id="refineRejectAll">全部还原</button></div></div>',
      '    <div id="refineFindings" class="p3-notice" role="status"></div><div id="refineDiff" class="p3-diff"></div><div id="refineGates" class="p3-notice"></div><div id="refineIntegrity" class="p3-notice"></div><div id="refinePrevWrap" hidden style="margin-top:8px"><h3>上一版（重试前）</h3><textarea id="refinePrevText" rows="5" readonly></textarea></div>',
      '    <div class="p3-row" style="margin-top:10px"><button type="button" id="refineApply" class="p3-primary">应用已选修改</button><button type="button" id="refineCopy">复制纯净全文</button><button type="button" id="refineExportDocx">导出对照 Word</button><button type="button" id="refinePatchDocx" hidden>导出保版式修订 Word</button><button type="button" id="refineAuditDocx">下载批注版 Word</button><button type="button" id="refineResponseDocx">下载说明表 Word</button><button type="button" id="refineReportJson">下载报告 JSON</button><button type="button" id="refineAuditZip">下载质检包</button><button type="button" id="refineSaveProject">写入项目资料</button><button type="button" id="refineSaveJob">保存任务</button></div>',
      '    <div id="refineResultWrap" hidden style="margin-top:12px"><h3>当前合成稿</h3><textarea id="refineResult" rows="8" readonly aria-label="当前合成稿"></textarea></div>',
      '  </section>',
      '</main>',

      '<main id="creatorPane" class="p3-pane" hidden>',
      '  <div class="p3-head"><div><h1>创作与论文工具</h1><p>按交付内容选择工具，生成的草稿可编辑并写入项目。</p></div><span class="p3-badge" id="creatorModuleBadge">模块已启用</span></div>',
      '  <nav id="toolNav" class="p3-subnav" aria-label="论文工具">',
      '    <button type="button" data-tool="creator" aria-pressed="true">文章创作</button>',
      '    <button type="button" data-tool="taskbook" aria-pressed="false">任务书</button>',
      '    <button type="button" data-tool="proposal" aria-pressed="false">开题报告</button>',
      '    <button type="button" data-tool="charts" aria-pressed="false">论文图表</button>',
      '    <button type="button" data-tool="layout" aria-pressed="false">论文排版</button>',
      '    <button type="button" data-tool="ppt" aria-pressed="false">答辩 PPT</button>',
      '    <button type="button" data-tool="quality" aria-pressed="false">质检与检测</button>',
      '  </nav>',
      '  <div id="toolsNotice" class="p3-notice" role="status"></div>', '  <div id="toolPanels">',
      '    <section class="p3-card p3-tool-panel" id="tool-creator">',
      '      <h2>文章创作</h2><p style="color:var(--sub);font-size:12.5px">每行一个标题，支持多版本、差异化角度与可选联网检索。本地生成可离线给出写作骨架。</p>',
      '      <div class="p3-two"><div>',
      '        <label>文章标题（每行一个）<textarea id="creatorTitles" rows="4" placeholder="输入文章标题，每行一个..."></textarea></label>',
      '        <label>通用写作要求<textarea id="creatorReq" rows="3" placeholder="例如：面向本科生，先陈述研究问题，再说明方法与证据..."></textarea></label>',
      '        <div class="p3-row">',
      '          <label>写作风格<select id="creatorStyle"><option>学术论文</option><option>开题报告</option><option>结构化干货</option><option>自然编辑</option><option>公众号深度长文</option><option>亲切故事共鸣</option><option>结构化干货清单</option><option>观点犀利克制</option><option>客观深度综述</option><option>通俗科普解读</option><option>独到观点评论</option></select></label>',
      '          <label>篇幅<select id="creatorLength"><option value="500">500 字</option><option value="800">800 字</option><option value="1200" selected>1200 字</option><option value="1800">1800 字</option><option value="2500">2500 字</option></select></label>',
      '          <label>每个标题<select id="creatorVariants"><option value="1">1 篇</option><option value="2">2 篇</option><option value="3">3 篇</option></select></label>',
      '        </div>',
      '        <div class="p3-row" style="margin-top:8px"><label class="p3-check"><input type="checkbox" id="creatorAngles" checked> 为每篇规划差异角度</label><label class="p3-check"><input type="checkbox" id="creatorWeb"> 联网检索实时资料</label><label>绑定项目<select id="creatorProject"></select></label></div>',
      '        <div class="p3-inline-actions"><button type="button" id="creatorLocal" class="p3-primary">生成本地草稿</button><button type="button" id="creatorAI">发起 AI 创作</button><button type="button" id="creatorResume" hidden>恢复任务</button><button type="button" id="creatorCopyPrompt">复制 AI 指令</button><button type="button" id="creatorSaveJob">保存任务</button></div>',
      '        <div class="p3-meta"><span id="creatorEstimate">预计 0 点</span></div><div id="creatorNotice" class="p3-notice"></div>',
      '      </div><div>',
      '        <div class="draft-heading"><strong>草稿编辑</strong><span id="draftPosition" aria-live="polite">尚未生成</span></div><div id="creatorDraftList" class="p3-list"></div>',
      '        <textarea id="creatorDraftPreview" rows="12" placeholder="生成后，选择上方的草稿进行编辑。"></textarea>',
      '        <div class="p3-inline-actions"><button type="button" id="creatorSaveDraft">保存当前草稿</button><button type="button" id="creatorToProject">写入项目资料</button><button type="button" id="creatorExportMd">导出 Markdown</button></div>',
      '      </div></div>',
      '    </section>',

      '    <section class="p3-card p3-tool-panel" id="tool-taskbook" hidden>',
      '      <h2>任务书</h2><p style="color:var(--sub);font-size:12.5px">按学校原表结构生成任务书内容，保留签审与日期留白；未提供材料处明确标为待填写。</p>',
      '      <div class="p3-two"><div>',
      '        <label>论文题目<input type="text" id="tbTitle" placeholder="论文题目"></label><label>学历层次<select id="tbLevel"><option>专科</option><option selected>本科</option><option>硕士</option></select></label>',
      '        <label>专业<input type="text" id="tbDiscipline" placeholder="专业 / 学科"></label>',
      '        <label>研究方法<textarea id="tbMethods" rows="3" placeholder="研究对象、资料与方法..."></textarea></label>',
      '        <label>进度安排<textarea id="tbSchedule" rows="3" placeholder="1. 选题调研...\\n2. 研究设计..."></textarea></label>',
      '        <label>预期成果<input type="text" id="tbOutcomes" placeholder="预期成果"></label>',
      '        <label>学校模板结构<textarea id="tbTemplate" rows="4"></textarea></label>',
      '        <div class="p3-inline-actions"><button type="button" id="tbGenerate" class="p3-primary">生成任务书</button><button type="button" id="tbSaveTemplate">保存模板</button><button type="button" id="tbCopy">复制</button></div>',
      '      </div><div><label>任务书预览<textarea id="tbPreview" rows="18"></textarea></label><label>绑定项目<select id="tbProject"></select></label><div class="p3-inline-actions"><button type="button" id="tbSaveNote">保存为项目笔记</button><button type="button" id="tbToBatch">转入批量写作</button></div></div></div>',
      '    </section>',

      '    <section class="p3-card p3-tool-panel" id="tool-proposal" hidden>',
      '      <h2>开题报告</h2><p style="color:var(--sub);font-size:12.5px">按开题结构组织背景、文献、方法、技术路线和进度；文献与数据必须来自真实材料。</p>',
      '      <div class="p3-two"><div>',
      '        <label>论文题目<input type="text" id="prTitle" placeholder="论文题目"></label><label>学历层次<select id="prLevel"><option>专科</option><option selected>本科</option><option>硕士</option></select></label>',
      '        <label>选题背景与意义<textarea id="prBackground" rows="2"></textarea></label>',
      '        <label>核心研究问题<textarea id="prQuestions" rows="2"></textarea></label>',
      '        <label>文献综述要点<textarea id="prLiterature" rows="2"></textarea></label>',
      '        <label>研究方法<textarea id="prMethods" rows="2"></textarea></label>',
      '        <label>技术路线<textarea id="prRoute" rows="2"></textarea></label>',
      '        <label>创新点与预期成果<textarea id="prInnovations" rows="2"></textarea></label>',
      '        <label>进度安排<textarea id="prSchedule" rows="2"></textarea></label>',
      '        <div class="p3-inline-actions"><button type="button" id="prGenerate" class="p3-primary">生成开题报告</button><button type="button" id="prCopy">复制</button></div>',
      '      </div><div><label>开题报告预览<textarea id="prPreview" rows="20"></textarea></label><label>绑定项目<select id="prProject"></select></label><div class="p3-inline-actions"><button type="button" id="prSaveNote">保存为项目笔记</button><button type="button" id="prToBatch">转入批量写作</button></div></div></div>',
      '    </section>',

      '    <section class="p3-card p3-tool-panel" id="tool-charts" hidden>',
      '      <h2>论文图表</h2><p style="color:var(--sub);font-size:12.5px">输入真实数据生成图表；柱状/折线格式：标签,数值；散点：x,y,标签；箱线：分组名,值1,值2…；三线表：制表符或逗号分隔。</p>',
      '      <div class="p3-two"><div>',
      '        <div class="p3-row"><label>图表类型<select id="chartType"><option value="bar">柱状图</option><option value="line">折线图</option><option value="scatter">散点图</option><option value="box">箱线图</option><option value="threeLine">三线表</option></select></label><label>图表标题<input type="text" id="chartTitle" placeholder="例如：各季度指标变化"></label></div>',
      '        <label>数据<textarea id="chartData" rows="8" placeholder="A,10\\nB,15\\nC,22"></textarea></label>',
      '        <label>题注与数据来源<input type="text" id="chartCaption" placeholder="图1 示例图（数据来源：……）"></label>',
      '        <div class="p3-inline-actions"><button type="button" id="chartRender" class="p3-primary">渲染图表</button><button type="button" id="chartSample">填入样例</button><button type="button" id="chartExportSvg">导出 SVG</button><button type="button" id="chartExportPng">导出 PNG</button><button type="button" id="chartSaveProject">保存图表配置</button></div>',
      '        <div id="chartNotice" class="p3-notice"></div>',
      '      </div><div><div id="chartPreview" class="p3-preview">在左侧输入数据后点击“渲染图表”。</div></div></div>',
      '    </section>',

      '    <section class="p3-card p3-tool-panel" id="tool-layout" hidden>',
      '      <h2>论文排版</h2><p style="color:var(--sub);font-size:12.5px">管理学校排版规则、检查逐页问题，并把当前版式参数导出为可继续编辑的 Word 文件。</p>',
      '      <div class="p3-row">',
      '        <label>中文字体<select id="layoutFont"><option>宋体</option><option>黑体</option><option>仿宋</option><option>楷体</option><option>微软雅黑</option><option>等线</option></select></label>',
      '        <label>西文字体<select id="layoutLatinFont"><option>Times New Roman</option><option>Arial</option><option>Calibri</option></select></label>',
      '        <label>正文字号（磅）<input type="number" id="layoutFontSize" value="12" min="8" max="18" step="0.5"></label>',
      '        <label>标题字号（磅）<input type="number" id="layoutHeadingSize" value="16" min="10" max="30" step="0.5"></label>',
      '        <label>行距（倍）<input type="number" id="layoutLineHeight" value="1.5" min="1" max="3" step="0.05"></label>',
      '      </div>',
      '      <div class="p3-row">',
      '        <label>上边距（cm）<input type="number" id="layoutMarginTop" value="2.54" min="1" max="5" step="0.1"></label>',
      '        <label>下边距（cm）<input type="number" id="layoutMarginBottom" value="2.54" min="1" max="5" step="0.1"></label>',
      '        <label>左边距（cm）<input type="number" id="layoutMarginLeft" value="3.18" min="1" max="5" step="0.1"></label>',
      '        <label>右边距（cm）<input type="number" id="layoutMarginRight" value="3.18" min="1" max="5" step="0.1"></label>',
      '      </div>',
      '      <div class="p3-two"><div><label>排版模板与规则<textarea id="layoutTemplate" rows="7"></textarea></label><div class="p3-inline-actions"><button type="button" id="layoutParseTemplate">从模板文字识别版式</button><button type="button" id="layoutSaveTemplate">保存为排版模板</button><button type="button" id="layoutReset">载入默认</button></div></div><div><label>粘贴待检查文本<textarea id="layoutDraft" rows="7" placeholder="粘贴正文或章节内容..."></textarea></label><div class="p3-inline-actions"><button type="button" id="layoutCheck" class="p3-primary">生成格式与逐页检查</button><button type="button" id="layoutExportDocx">按当前版式导出 Word</button><button type="button" id="layoutToBatch">转入批量写作</button></div></div></div>',
      '      <div id="layoutResult" style="margin-top:12px"></div>',
      '    </section>',

      '    <section class="p3-card p3-tool-panel" id="tool-ppt" hidden>',
      '      <h2>答辩 PPT</h2><p style="color:var(--sub);font-size:12.5px">生成幻灯片提纲、逐页讲稿与问答准备；正式 PPTX 可转入批量写作生成。</p>',
      '      <div class="p3-two"><div>',
      '        <label>汇报题目<input type="text" id="pptTitle" placeholder="论文题目"></label>',
      '        <label>核心观点 / 结论（每行一条）<textarea id="pptPoints" rows="4"></textarea></label>',
      '        <label>章节结构（每行一条）<textarea id="pptChapters" rows="3"></textarea></label>',
      '        <div class="p3-row"><label>学历层次<select id="pptLevel"><option>专科</option><option selected>本科</option><option>硕士</option></select></label><label>目标页数<input type="number" id="pptSlides" min="6" max="30" value="12"></label><label>演讲时长（分钟）<input type="number" id="pptDuration" min="3" max="40" value="8"></label><label>主题风格<select id="pptTemplate"><option value="zijing">紫荆丹霞</option><option value="weiming">未名绯红</option><option value="siyuan">思源深蓝</option><option value="qiushi">求是青碧</option><option value="summit">极简顶会</option></select></label></div>',
      '        <div class="p3-inline-actions"><button type="button" id="pptGenerate" class="p3-primary">生成幻灯片提纲</button><button type="button" id="pptExportPptx">导出可编辑 PPTX</button><button type="button" id="pptExportMd">导出提纲 Markdown</button><button type="button" id="pptToBatch">转入批量写作（AI）</button></div>',
      '      </div><div id="pptBlueprint" class="p3-notice"></div><div id="pptPreview" class="p3-preview"></div></div>',
      '    </section>',

      '    <section class="p3-card p3-tool-panel" id="tool-quality" hidden>',
      '      <h2>质检修复与检测记录</h2><p style="color:var(--sub);font-size:12.5px">本地问题检查与安全修复；外部检测报告请同时在“研究项目 → 查重与验收”中登记真实结果。</p>',
      '      <div class="p3-two"><div><label>待检查文本<textarea id="qaInput" rows="10" placeholder="粘贴正文或导师批注..."></textarea></label><div class="p3-inline-actions"><button type="button" id="qaCheck" class="p3-primary">开始检查</button><button type="button" id="qaFix">应用安全修复建议</button><button type="button" id="qaToRefine">转入对照修改</button></div><div id="qaResult"></div></div>',
      '        <div><h3>检测报告记录</h3><div class="p3-row"><label>平台<input type="text" id="detPlatform" placeholder="PaperPass / 维普 / Originality"></label><label>类型<select id="detType"><option>查重</option><option>AIGC</option><option>内容质量</option></select></label></div><div class="p3-row"><label>分数或结论<input type="text" id="detScore" placeholder="例如：12.5% 或待核对"></label><label>日期<input type="text" id="detDate" placeholder="YYYY-MM-DD"></label></div><label>备注<input type="text" id="detNote" placeholder="报告编号、版本或复核说明"></label><div class="p3-inline-actions"><button type="button" id="detSave">保存记录</button></div><div id="detList" class="p3-list"></div></div></div>',
      '    </section>',
      '  </div>',
      '</main>',

      '<main id="settingsPane" class="p3-pane" hidden>',
      '  <div class="p3-head"><div><h1>设置中心</h1><p>管理写作偏好、模板和各项目的独立设置。</p></div><span class="p3-badge" id="settingsStatus">PaperOS ' + core.VERSION + '</span></div>',
      '  <nav id="p3SettingsTabs" class="p3-tabs" aria-label="设置分类"><button type="button" data-stab="global" aria-pressed="true">全局设置</button><button type="button" data-stab="modules" aria-pressed="false">模块配置</button><button type="button" data-stab="templates" aria-pressed="false">模板与预设</button><button type="button" data-stab="overrides" aria-pressed="false">项目覆盖</button><button type="button" data-stab="usage" aria-pressed="false">用量统计</button><button type="button" data-stab="reverse" aria-pressed="false">逆向资料</button></nav>',
      '  <div id="settingsBody"></div>',
      '</main>'
    ].join("\n");
    document.body.appendChild(wrap);
  }

  function initRefine(){
    fillProjectSelect($("refineProject"), true);
    var input = $("refineInput"), candidate = $("refineCandidate");
    var readTicket=0, reading=false, busy=false, revision=0;
    function updateMeta(){
      input.maxLength = state.settings.global.freeTextLimit;
      var u = core.estimateUsage(input.value, state.settings.global.pointsPerK);
      $("refineCount").textContent = reading ? "正在读取文件…" : u.chars + " / " + state.settings.global.freeTextLimit + " 字符 · " + core.splitParagraphs(input.value).length + " 段";
      $("refineCount").className = u.chars > state.settings.global.freeTextLimit ? "over" : "";
      $("refineEstimate").textContent = reading ? "解析完成后再估算" : "本地估算 " + u.estPoints + " 点（不含空白的 " + u.charsNoSpace + " 字符，非实际扣费）";
      ["refineCheck","refineAI","refineLocal","refineCopyPrompt","refineResume"].forEach(function(id){$(id).disabled=reading||busy;});
      $("refineFile").disabled=busy;
      $("refineCompareWrap").hidden=reading||!refineState.original;
    }
    function resetReview(){
      revision++;
      refineState.original=""; refineState.revised=""; refineState.diff=[]; refineState.decisions=[];
      refineState.previousAttempt=null; refineState.aiHistory=[]; refineState.docxInfo=null; refineState.fromCompare=false;
      refineState.integrity=null; refineState.evaluation=null;
      $("refineResult").value=""; $("refineNotice").textContent="";
      $("refineMode").value=refineState.mode;
      updateMeta();
    }
    function replaceSource(){
      readTicket++; reading=false; candidate.value="";
      refineState.sourceDocx=null; refineState.sourceName=""; $("refinePatchDocx").hidden=true;
      resetReview();
    }
    window.addEventListener("paperos-settings",updateMeta);
    input.addEventListener("input", function(){
      // Keep the pasted candidate while correcting paragraph breaks in the original.
      readTicket++; reading=false;
      if(refineState.sourceDocx){
        refineState.sourceDocx=null; refineState.sourceName=""; $("refinePatchDocx").hidden=true;
        resetReview(); notice($("refineNotice"),"原文已编辑。为避免错段，保版式导出需重新导入原始 Word。",""); return;
      }
      resetReview();
    });
    candidate.addEventListener("input",function(){if(refineState.fromCompare) resetReview();});
    $("refineSample").onclick = function(){
      input.value = "综上所述，本研究具有重要意义。首先，随着调查的开展，本文对相关数据进行了分析；研究结果表明指标变化非常重要[1]，总体占比达到35.5%。其次，值得注意的是，该结论与既有研究基本一致[2]；最后，由此可见，后续仍需扩大样本范围并完善变量测量。";
      refineState.mode="paragraph"; replaceSource();
    };
    $("refineClear").onclick = function(){input.value=""; refineState.mode="paragraph"; replaceSource();};
    $("refineFile").onchange = async function(e){
      var f = e.target.files && e.target.files[0]; if(!f) return;
      var ticket=++readTicket; e.target.value="";
      reading=true; updateMeta(); notice($("refineNotice"),"正在解析 "+f.name,"");
      try{
        if(f.size > state.settings.global.maxWordMB * 1024 * 1024) throw Error("文件超过 " + state.settings.global.maxWordMB + " MB 限制");
        var buf=null, text;
        if(/\.docx$/i.test(f.name)){
          if(!globalThis.PaperOSDocx) throw Error("DOCX 工具尚未加载");
          buf=await f.arrayBuffer();
          if(ticket!==readTicket) return;
          text=await globalThis.PaperOSDocx.extractDocxText(buf);
        }else if(/\.(txt|md)$/i.test(f.name)) text=await f.text();
        else throw Error("仅支持 .docx、.txt 和 .md 文件");
        if(ticket!==readTicket) return;
        if(!text.trim()) throw Error("没有读到可用正文");
        refineState.sourceDocx=buf; refineState.sourceName=f.name; refineState.mode=buf?"document":"paragraph";
        input.value=text; candidate.value=""; resetReview(); $("refinePatchDocx").hidden=!buf;
        notice($("refineNotice"),"已读取 "+f.name+(buf?"。保版式导出会跳过表格、复杂对象和无法安全对齐的段落。":""),"ok");
      }catch(err){if(ticket===readTicket) notice($("refineNotice"),"读取失败，保留原稿。"+err.message,"error");}
      finally{if(ticket===readTicket){reading=false;updateMeta();}}
    };
    $("refineMode").onchange = function(){ refineState.mode = this.value; };
    $("refineLang").onchange = function(){ refineState.lang = this.value; };

    function renderDiff(){
      refineState.docxInfo=null;
      var box = $("refineDiff");
      if(!refineState.diff.length){ box.innerHTML = '<div class="p3-notice">暂无修改结果</div>'; return; }
      box.innerHTML = refineState.diff.map(function(item, i){
        var left = item.parts.map(function(p){ return p.t === "ins" ? "" : (p.t === "del" ? "<del>" + esc(p.text) + "</del>" : esc(p.text)); }).join("");
        var right = item.parts.map(function(p){ return p.t === "del" ? "" : (p.t === "ins" ? "<ins>" + esc(p.text) + "</ins>" : esc(p.text)); }).join("");
        var status = refineState.decisions[i] || "pending";
        var statusText = status === "accept" ? "已接受" : status === "reject" ? "保留原文" : (item.changed ? "待审阅" : "无改动");
        var r=item.review, safety="";
        if(r && r.hold){
          var precise=r.issues.map(core.describeIntegrity), flags=r.details.slice(precise.length);
          if(precise.length) safety+='<div class="p3-notice error"><b>保护项有变化</b>　'+esc(precise.join("、"))+'</div>';
          if(flags.length) safety+='<div class="p3-notice"><b>请复核原意</b>　'+esc(flags.join("、"))+'</div>';
        }
        return '<div class="p3-diff-item ' + (status === "accept" ? "accepted" : status === "reject" ? "rejected" : "") + '" data-index="' + i + '">' +
          '<div class="p3-diff-cols"><div class="p3-diff-col"><h4>原文 · 第 ' + (i+1) + ' 段</h4>' + (left || '<span style="color:var(--sub)">（空）</span>') + '</div>' +
          '<div class="p3-diff-col"><h4>修改稿 · ' + statusText + '</h4>' + (right || '<span style="color:var(--sub)">（空）</span>') + '</div></div>' + safety +
          (item.changed ? '<div class="p3-diff-actions"><button type="button" data-decision="accept" data-i="' + i + '">' + (r && r.hold ? '已核对，接受此段' : '接受') + '</button><button type="button" data-decision="reject" data-i="' + i + '">保留原文</button><button type="button" data-decision="pending" data-i="' + i + '">恢复待审</button></div>' : '') +
        '</div>';
      }).join("");
      Array.from(box.querySelectorAll("button[data-decision]")).forEach(function(b){ b.onclick = function(){ var i = Number(b.dataset.i); refineState.decisions[i] = b.dataset.decision; renderDiff(); }; });
      updateResultPreview();
      $("refineCompareWrap").hidden = false;
    }
    function assembledResult(){
      return core.composeFromDecisions(refineState.original, refineState.revised, refineState.decisions);
    }
    function updateResultPreview(){
      if(!refineState.original) return;
      $("refineResultWrap").hidden = false;
      $("refineResult").value = assembledResult();
      renderReviewMeta();
    }
    function gateSettings(){
      if(!state.settings.global.gates) state.settings.global.gates = {};
      return state.settings.global.gates;
    }
    function currentGates(){
      return core.evaluateGates({original:refineState.original, revised:assembledResult(), decisions:refineState.decisions, enabled:gateSettings(), sourceType:refineState.sourceDocx?"docx":"text", docxInfo:refineState.docxInfo||null, layoutLinkage:"none"});
    }
    function renderReviewMeta(){
      var gates=currentGates();
      var risks=refineState.diff.filter(function(d){return d.review && d.review.hold;});
      var applied=risks.filter(function(d){return refineState.decisions[d.index]==="accept";}).length;
      var hard=risks.filter(function(d){return d.review.issues.length;}).length;
      var soft=risks.filter(function(d){return d.review.reviewFlags.length;}).length;
      var skipped=gates.checks.filter(function(c){return c.skipped;}).length;
      var msg="改稿有 "+risks.length+" 段需复核。保护项变化 "+hard+" 段，原意疑点 "+soft+" 段，两类可能重叠。";
      if(risks.length) msg+="已逐段接受 "+applied+" 段，其余保留原文。";
      notice($("refineFindings"),risks.length?msg:"本地规则未发现保护项或原意疑点。请对照原稿核实事实。",risks.length?"error":"");
      var html='<strong>当前合成稿　</strong>'+(gates.passed?(gates.checks.length===skipped?'暂无已执行的检查':'已执行项通过'):'存在未通过项')+'，跳过 '+skipped+' 项。'+(applied?'已人工接受 '+applied+' 段带提示的修改。':'')+'<div class="p3-list">';
      gates.checks.forEach(function(c){ var icon=c.skipped?'—':(c.passed?'✓':'✗'); html+='<div class="p3-list-item"><b>'+icon+' '+esc(c.name)+'</b><small>'+esc(c.detail||'')+'</small></div>'; });
      html+='</div>';
      if($("refineGates")) $("refineGates").innerHTML=html;
      var integrity=refineState.original ? core.verifyProtectedIntegrity(refineState.original, assembledResult()) : {ok:true,issues:[]};
      var checkText=integrity.ok?"合成稿中已识别的保护项一致。":"合成稿仍有变化，"+integrity.issues.map(core.describeIntegrity).join("、");
      if(refineState.docxInfo){var word=refineState.docxInfo;checkText+=" 导出 Word 实际修改 "+word.patched+" 段，跳过 "+word.skipped+" 段。";}
      notice($("refineIntegrity"),checkText,integrity.ok?"ok":"error");
      if($("refinePrevWrap")){
        if(refineState.previousAttempt){ $("refinePrevWrap").hidden=false; $("refinePrevText").value=refineState.previousAttempt; }
        else $("refinePrevWrap").hidden=true;
      }
    }
    function performRevise(revised, label, meta){
      meta=meta||{};
      var orig=input.value, selection=core.safeSelection(orig,revised);
      var diff=core.diffParagraphs(orig,revised);
      selection.held.forEach(function(r){diff[r.paragraph-1].review=r;});
      refineState.original=orig; refineState.revised=revised; refineState.diff=diff;
      refineState.fromCompare=!!meta.compare;
      if(!meta.ai){refineState.previousAttempt=null;refineState.aiHistory=[];}
      refineState.evaluation=core.evaluateRewrite(orig,revised,{similarityThreshold:state.settings.global.similarityThreshold||0.88,maxCommonSubstring:state.settings.global.maxCommonSubstring||80});
      refineState.integrity=refineState.evaluation.protectedIntegrity;
      refineState.decisions=diff.map(function(d,i){
        if(!d.changed) return "accept";
        if(d.review && d.review.hold) return "reject";
        var v=(meta.restore||[])[i];
        return v==="accept"||v==="reject"?v:"pending";
      });
      renderDiff();
      var msg=label+"完成。共 "+diff.length+" 段，改动 "+selection.changedCount+" 段，需复核 "+selection.held.length+" 段。";
      if(selection.changedCount) msg+=" 未接受的修改保留原文。";
      if(meta.compare) msg+=" 本地对照未记用量。";
      notice($("refineNotice"),msg,selection.held.length?"":"ok");
      if(!meta.compare && !meta.restore) recordUsage("refine",orig,label,$("refineProject").value,{similarity:refineState.evaluation.similarity,protectedOk:refineState.integrity.ok,held:selection.held.length,attempts:meta.attempts||1,durationMs:meta.durationMs||0});
    }
    $("refineCheck").onclick=function(){
      if(!input.value.trim()||!candidate.value.trim()){notice($("refineNotice"),"请分别填写原文与已有改稿。","error");return;}
      try{performRevise(candidate.value,"本地对照",{compare:true});}
      catch(error){resetReview();notice($("refineNotice"),error.message,"error");}
    };
    async function runAiSingle(text, retryAttempt, requestKey){
      var para = core.splitParagraphs(text), t0=Date.now();
      requestKey=requestKey||makeId("refine-req");
      var resume={requestKey:requestKey, jobId:"", text:text, startedAt:t0, retryAttempt:!!retryAttempt};
      try{ localStorage.setItem("paperos.extra.lastRefineResume", JSON.stringify(resume)); }catch(e){}
      var started = await p3Rpc("p3RefineStart", {requestKey:requestKey, text:text, paragraphs:para, options:{protect:$("refineProtect").checked, english:refineState.lang === "english", style:state.settings.global.style, retryAttempt:!!retryAttempt}});
      var jobId = started.jobId; resume.jobId=jobId;
      try{ localStorage.setItem("paperos.extra.lastRefineResume", JSON.stringify(resume)); }catch(e){}
      for(var i=0;i<160;i++){
        await new Promise(function(r){ setTimeout(r, 2500); });
        var st = await p3Rpc("p3RefinePoll", {jobId:jobId});
        var prog=String(st.preview||"").replace(/\s+/g," ").slice(-90);
        notice($("refineNotice"), (retryAttempt?"自动重试中":"等待 AI 返回") + "… 已等待 " + Math.round((Date.now()-t0)/1000) + "s" + (prog?(" · "+prog):""), "");
        if(st.status === "completed") return {revised:st.revised.join("\n\n"), jobId:jobId, durationMs:Date.now()-t0, requestKey:requestKey};
        if(st.status === "failed"){ var fatal=Error(st.error || "AI 任务失败"); fatal.fatal=true; throw fatal; }
      }
      throw Error("等待 AI 任务超时，可点击“恢复任务”继续查看");
    }

    $("refineLocal").onclick = function(){
      var text = input.value.trim();
      if(text.length < 50){ notice($("refineNotice"), "请至少输入 50 字后再精修。", "error"); return; }
      if(text.length > state.settings.global.freeTextLimit){ notice($("refineNotice"), "文本超过限制。", "error"); return; }
      var res = core.autoRevise(text, {protect: $("refineProtect").checked, english: refineState.lang === "english"});
      if(!res.changed){ notice($("refineNotice"), "未发现可安全调整的模板化表达，已保留全文。", "ok"); }
      performRevise(res.revised, "规则精修");
    };
    function buildRefinePrompt(){
      var paras = core.splitParagraphs(input.value);
      var rules = state.settings.global.style + "；" + (state.settings.global.citationProtection ? "保留文献角标、数字、变量、公式、DOI与URL。" : "");
      return "你是学术论文文字编辑。请精修下面的文本，仅修改表达，不添加事实，不编造文献或数据，不改变段落数量。要求：" + rules + "。只返回JSON数组，每个元素是一段修改后的文字，不要Markdown代码块。待精修段落：" + JSON.stringify(paras);
    }
    $("refineCopyPrompt").onclick = async function(){
      try{ await navigator.clipboard.writeText(buildRefinePrompt()); notice($("refineNotice"), "已复制 AI 精修指令，可粘贴到任意论文任务中执行。", "ok"); }
      catch(e){ notice($("refineNotice"), "复制失败，请检查剪贴板权限。", "error"); }
    };
    $("refineAI").onclick = async function(){
      var text = input.value.trim();
      if(text.length < 50){ notice($("refineNotice"), "请至少输入 50 字后再发起 AI 精修。", "error"); return; }
      if(text.length > state.settings.global.freeTextLimit){ notice($("refineNotice"), "文本超过限制。", "error"); return; }
      $("refineAI").disabled = true;
      var baseKey=makeId("refine-req"), failedFatal=false;
      try{
        notice($("refineNotice"), "正在创建 AI 精修任务…", "");
        var first = await runAiSingle(text, false, baseKey+"-1");
        if(input.value.trim()!==text) throw Error("原文已更换，未应用旧任务结果");
        var ev1 = core.evaluateRewrite(text, first.revised, {similarityThreshold: state.settings.global.similarityThreshold || 0.88, maxCommonSubstring: state.settings.global.maxCommonSubstring || 80});
        refineState.aiHistory = [{attempt:1, evaluation:ev1, revised:first.revised}];
        if(ev1.needsRetry || !ev1.protectedIntegrity.ok){
          refineState.previousAttempt = first.revised;
          notice($("refineNotice"), "首版相似度 " + ev1.similarity + " 或受保护内容存在差异，正在自动重试一次…", "");
          var second = await runAiSingle(text, true, baseKey+"-2");
          if(input.value.trim()!==text) throw Error("原文已更换，未应用旧任务结果");
          var ev2 = core.evaluateRewrite(text, second.revised, {similarityThreshold: state.settings.global.similarityThreshold || 0.88, maxCommonSubstring: state.settings.global.maxCommonSubstring || 80});
          refineState.aiHistory.push({attempt:2, evaluation:ev2, revised:second.revised});
          performRevise(second.revised, "AI 精修（已重试一次）", {attempts:2, durationMs:first.durationMs+second.durationMs});
        } else {
          refineState.previousAttempt = null;
          performRevise(first.revised, "AI 精修", {attempts:1, durationMs:first.durationMs});
        }
        try{ localStorage.removeItem("paperos.extra.lastRefineResume"); }catch(e){}
        $("refineResume").hidden=true; $("refineAI").disabled = false;
      }catch(err){
        failedFatal=!!err.fatal;
        if(!failedFatal && localStorage.getItem("paperos.extra.lastRefineResume")) $("refineResume").hidden=false;
        if(failedFatal){ try{ localStorage.removeItem("paperos.extra.lastRefineResume"); }catch(e){} $("refineResume").hidden=true; }
        notice($("refineNotice"), "AI 精修不可用：" + err.message + "。可再次点击 AI 精修重试，或先使用“规则精修”。", "error"); $("refineAI").disabled = false;
      }
    };
    $("refineResume").onclick = async function(){
      var saved=null; try{ saved=JSON.parse(localStorage.getItem("paperos.extra.lastRefineResume")||"null"); }catch(e){}
      if(!saved||!saved.requestKey){ notice($("refineNotice"), "没有可恢复的 AI 任务。", "error"); return; }
      $("refineResume").disabled=true;
      try{
        if(input.value.trim() && saved.text && input.value.trim()!==saved.text.trim()) throw Error("当前原文与待恢复任务不同，请先保存并清空当前原文");
        if(!input.value.trim()){ input.value=saved.text||""; resetReview(); refineState.sourceDocx=null; $("refinePatchDocx").hidden=true; }
        var resumeSource=input.value;
        var paras=core.splitParagraphs(saved.text||input.value);
        var started=await p3Rpc("p3RefineStart",{requestKey:saved.requestKey,text:saved.text||input.value,paragraphs:paras,options:{protect:$("refineProtect").checked, english:refineState.lang === "english", style:state.settings.global.style, retryAttempt:!!saved.retryAttempt}});
        for(var i=0;i<160;i++){
          var st=await p3Rpc("p3RefinePoll",{jobId:started.jobId});
          if(st.status==="completed"){
            if(input.value!==resumeSource) throw Error("原文已更换，未应用旧任务结果");
            performRevise(st.revised.join("\n\n"),"AI 精修（恢复）",{attempts:saved.retryAttempt?2:1});
            try{ localStorage.removeItem("paperos.extra.lastRefineResume"); }catch(e){}
            $("refineResume").hidden=true; break;
          }
          if(st.status==="failed"){ var fatal=Error(st.error||"AI 任务失败"); fatal.fatal=true; throw fatal; }
          var prog=String(st.preview||"").replace(/\s+/g," ").slice(-90);
          notice($("refineNotice"),"正在恢复上次 AI 任务…"+(prog?(" · "+prog):""),"");
          await new Promise(function(r){ setTimeout(r,2500); });
        }
      }catch(e){
        if(e.fatal){ try{ localStorage.removeItem("paperos.extra.lastRefineResume"); }catch(x){} $("refineResume").hidden=true; }
        notice($("refineNotice"),"恢复失败："+e.message,"error");
      }
      $("refineResume").disabled=false;
    };
    $("refineAcceptAll").onclick = function(){
      var selection=core.safeSelection(refineState.original,refineState.revised);
      refineState.decisions=selection.decisions;
      renderDiff();
      notice($("refineNotice"),"已接受 "+(selection.changedCount-selection.held.length)+" 段修改，"+selection.held.length+" 段有提示，保留原文。",selection.held.length?"":"ok");
    };
    $("refineRejectAll").onclick = function(){ refineState.decisions = refineState.decisions.map(function(){ return "reject"; }); renderDiff(); };
    $("refineApply").onclick = function(){ updateResultPreview(); notice($("refineNotice"), "已根据审阅选择合成当前稿。", "ok"); };
    $("refineCopy").onclick = async function(){
      var text = assembledResult(); if(!text) return;
      try{ await navigator.clipboard.writeText(text); notice($("refineNotice"), "已复制纯净全文。", "ok"); }
      catch(e){ notice($("refineNotice"), "复制失败。", "error"); }
    };
    $("refineExportDocx").onclick = function(){
      try{
        var paras = ["精修对照记录", "生成时间：" + nowText(), "处理范围：" + refineState.mode, "绑定项目：" + ($("refineProject").value || "未绑定")];
        refineState.diff.forEach(function(item, i){
          var d = refineState.decisions[i] || "pending";
          paras.push("第 " + (i+1) + " 段 · " + (!item.changed ? "无修改" : d === "accept" ? "接受修改" : d === "reject" ? "保留原文" : "待审阅（保留原文）"));
          paras.push("原文：" + item.before);
          paras.push("修改稿：" + item.after);
        });
        if(!globalThis.PaperOSDocx) throw Error("Word 导出模块尚未加载");
        var buf = globalThis.PaperOSDocx.buildDocx("精修对照记录", paras);
        downloadBlob("精修对照记录.docx", new Blob([buf], {type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}));
        notice($("refineNotice"), "已导出对照 Word。", "ok");
      }catch(e){ notice($("refineNotice"), "导出失败：" + e.message, "error"); }
    };
    $("refinePatchDocx").onclick = async function(){
      if(!refineState.sourceDocx){ notice($("refineNotice"), "只有导入 .docx 后才能导出保版式修订 Word。", "error"); return; }
      try{
        var paras = core.splitParagraphs(assembledResult());
        var res = await globalThis.PaperOSDocx.patchDocxParagraphs(refineState.sourceDocx, paras);
        var inspected = globalThis.PaperOSDocx.inspectDocx ? await globalThis.PaperOSDocx.inspectDocx(res.buffer, true) : {wellformed:null};
        if(inspected.wellformed===false) throw Error("导出的 Word 结构未通过校验");
        var name = refineState.sourceName.replace(/\.docx$/i, "") + "_修订版.docx";
        downloadBlob(name, new Blob([res.buffer], {type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}));
        refineState.docxInfo={patched:res.patched,skipped:res.skipped,unchanged:res.unchanged,wellformed:inspected.wellformed!==false}; notice($("refineNotice"), "已导出保版式修订 Word：改写 " + res.patched + " 段，未变化 " + (res.unchanged||0) + " 段，保护性跳过 " + res.skipped + " 段（含表格或无法安全对齐的受保护内容）。原文件未被修改。", "ok");
      }catch(e){ notice($("refineNotice"), "保版式导出失败：" + e.message, "error"); }
    };
    $("refinePatchDocx").addEventListener("click", function(){ setTimeout(function(){ renderReviewMeta(); }, 1200); });
    function buildAuditData(){
      var finalText=assembledResult(), paras=core.splitParagraphs(finalText), items=[], comments=[];
      refineState.diff.forEach(function(it,i){
        if(!it.changed) return;
        var decision=refineState.decisions[i]||"pending";
        items.push({id:"T"+(items.length+1),location:"第 "+(i+1)+" 段",before:it.before,after:decision==="accept"?it.after:it.before,reason:"精修对照审阅",status:decision==="accept"?"已应用":decision==="reject"?"保留原文":"待审阅"});
        if(decision!=="reject") comments.push({paragraphIndex:Math.min(i,Math.max(0,paras.length-1)),author:"PaperOS",text:"精修建议：请复核本段表达，保留原意、引文和数字。"});
      });
      var qa=core.checkQuality(finalText);
      qa.issues.forEach(function(x){ items.push({id:"Q"+(items.length+1),location:"质检",before:x.excerpt,after:x.excerpt,reason:x.advice,status:"待复核"}); });
      return {paragraphs:paras,items:items,comments:comments,gates:currentGates(),summary:{totalDirectives:items.length,applied:items.filter(function(i){return i.status==="已应用";}).length,pending:items.filter(function(i){return i.status==="待审阅"||i.status==="待复核";}).length}};
    }
    function auditObj(){
      if(!globalThis.PaperOSAudit){ notice($("refineNotice"), "质检产物模块尚未加载。", "error"); return null; }
      return buildAuditData();
    }
    $("refineAuditDocx").onclick = function(){ var d=auditObj(); if(!d) return; var buf=globalThis.PaperOSAudit.commentsDocx({title:"PaperOS 批注审阅",paragraphs:d.paragraphs,comments:d.comments}); downloadBlob("01_批注审阅版.docx", new Blob([buf],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"})); };
    $("refineResponseDocx").onclick = function(){ var d=auditObj(); if(!d) return; var buf=globalThis.PaperOSAudit.responseDocx({title:"导师批注修改说明表",paragraphs:d.paragraphs,comments:d.comments,items:d.items,gates:d.gates,summary:d.summary,mode:"refine_review",formatLinkage:"none"}); downloadBlob("03_修改说明表.docx", new Blob([buf],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"})); };
    $("refineReportJson").onclick = function(){ var d=auditObj(); if(!d) return; var rpt=globalThis.PaperOSAudit.buildReport({mode:"refine_review",formatLinkage:"none",summary:d.summary,items:d.items,gates:d.gates}); downloadBlob("revision_report.json", JSON.stringify(rpt,null,2), "application/json"); };
    $("refineAuditZip").onclick = function(){ var d=auditObj(); if(!d) return; var buf=globalThis.PaperOSAudit.auditZip({title:"PaperOS 质检包",paragraphs:d.paragraphs,comments:d.comments,items:d.items,gates:d.gates,summary:d.summary,mode:"refine_review",formatLinkage:"none"}); downloadBlob("PaperOS_质检包.zip", new Blob([buf],{type:"application/zip"})); };

    $("refineSaveJob").onclick = function(){
      if(!refineState.original){ notice($("refineNotice"), "没有可保存的精修结果。", "error"); return; }
      var job = {id: makeId("refine"), at:new Date().toISOString(), title: (refineState.original.slice(0,24) || "精修任务") + "…", project:$("refineProject").value || "", original:refineState.original, revised:refineState.revised, decisions:refineState.decisions.slice(), result:assembledResult(), mode:refineState.mode};
      state.refineJobs.unshift(job); if(state.refineJobs.length > 30) state.refineJobs.length = 30; saveState();
      notice($("refineNotice"), "已保存任务，可在“最近任务”中恢复。", "ok");
    };
    $("refineLoadJob").onclick = function(){
      if(!state.refineJobs.length){ notice($("refineNotice"), "暂无保存的精修任务。", "error"); return; }
      var j = state.refineJobs[0];
      if(input.value.trim() && input.value!==j.original && !confirm("载入将替换当前正文，确定继续？")) return;
      $("refineClear").click();
      refineState.mode=$("refineMode").value=j.mode||"paragraph";
      $("refineProject").value=j.project||"";
      input.value = j.original; refineState.original = j.original; refineState.revised = j.revised; refineState.diff = core.diffParagraphs(j.original, j.revised); refineState.decisions = j.decisions && j.decisions.length ? j.decisions.slice() : refineState.diff.map(function(x){ return x.changed ? "pending" : "accept"; }); if(j.project) $("refineProject").value = j.project; updateMeta(); renderDiff(); notice($("refineNotice"), "已载入最近任务。", "ok");
    };
    $("refineSaveProject").onclick = function(){
      var p = $("refineProject").value;
      if(!p){ notice($("refineNotice"), "请先在上方选择要写入的项目。", "error"); return; }
      var content = "【精修记录】" + nowText() + "\n\n" + assembledResult();
      var ok = addProjectNote(p, "精修记录 · " + nowText(), "初稿 / 修订稿", content);
      notice($("refineNotice"), ok ? "已写入项目“" + p + "”的资料笔记。" : "写入失败，请检查项目数据。", ok ? "ok" : "error");
    };
    fillProjectSelect($("refineProject"), true); updateMeta();
    try{ var saved=JSON.parse(localStorage.getItem("paperos.extra.lastRefineResume")||"null"); if(saved&&saved.requestKey) $("refineResume").hidden=false; }catch(e){}
  }

  function buildCreatorPrompt(){
    return "你是论文与文章写作助手。请根据以下要求创作，严格区分真实材料、推断与待补内容，不编造文献、数据或研究经历。输出JSON数组，每项为{title, variant, angle, outline:[...], content:'完整正文'}。\n标题列表：" + JSON.stringify(core.splitParagraphs($("creatorTitles").value)) + "\n通用要求：" + $("creatorReq").value + "\n风格：" + $("creatorStyle").value + "\n每个标题篇数：" + $("creatorVariants").value + "\n目标字数：" + $("creatorLength").value + "\n差异化角度：" + $("creatorAngles").checked + "\n联网检索：" + $("creatorWeb").checked;
  }
  function renderCreatorDrafts(){
    selectedDraft = 0;
    var box = $("creatorDraftList");
    if(!creatorDrafts.length){ box.innerHTML = '<div class="p3-notice">暂无草稿，请先生成。</div>'; $("creatorDraftPreview").value = ""; return; }
    box.innerHTML = creatorDrafts.map(function(d, i){ return '<button type="button" class="p3-list-item' + (i === 0 ? ' active' : '') + '" data-index="' + i + '"><b>' + esc(d.title) + ' · 版本 ' + (d.variant || 1) + '</b><small>' + esc(d.angle || "") + ' · 约 ' + (d.length || "") + ' 字</small></button>'; }).join("");
    Array.from(box.querySelectorAll(".p3-list-item")).forEach(function(el){ el.onclick = function(){ Array.from(box.children).forEach(function(x){ x.classList.remove("active"); }); el.classList.add("active"); selectedDraft = Number(el.dataset.index); $("draftPosition").textContent=(selectedDraft+1)+" / "+creatorDrafts.length; $("creatorDraftPreview").value = creatorDrafts[selectedDraft].content || ""; }; });
    $("draftPosition").textContent="1 / "+creatorDrafts.length;
    $("creatorDraftPreview").value = creatorDrafts[0].content || "";
  }
  function saveCreatorDraftsToJob(note){
    var job = {id: makeId("creator"), at:new Date().toISOString(), project:$("creatorProject").value || "", spec:{titles:core.splitParagraphs($("creatorTitles").value), style:$("creatorStyle").value, length:Number($("creatorLength").value), variants:Number($("creatorVariants").value), requirements:$("creatorReq").value, webSearch:$("creatorWeb").checked}, drafts:clone(creatorDrafts)};
    state.creatorJobs.unshift(job); if(state.creatorJobs.length > 20) state.creatorJobs.length = 20; saveState();
    activeCreatorJobId = job.id; notice($("creatorNotice"), note || "已保存创作任务。", "ok");
  }
  function initCreator(){
    fillProjectSelect($("creatorProject"), true);
    $("creatorDraftPreview").oninput = function(){
      if(creatorDrafts[selectedDraft]) creatorDrafts[selectedDraft].content=this.value;
    };
    function updateCreatorEstimate(){
      var titles=core.splitParagraphs($("creatorTitles").value), length=Number($("creatorLength").value)||0, variants=Number($("creatorVariants").value)||1;
      var chars=titles.length*length*variants, rate=Number(state.settings.global.pointsPerK??10);
      $("creatorEstimate").textContent="预计 "+titles.length+" 个标题 × "+variants+" 篇 × 约 "+length+" 字 · 约 "+chars.toLocaleString()+" 字 · 预计 "+(chars/1000*rate).toFixed(2)+" 点";
    }
    ["creatorTitles","creatorLength","creatorVariants"].forEach(function(id){
      $(id).addEventListener("input",updateCreatorEstimate); $(id).addEventListener("change",updateCreatorEstimate);
    });
    window.addEventListener("paperos-settings",updateCreatorEstimate);
    updateCreatorEstimate();
    try{ var savedCreator=JSON.parse(localStorage.getItem("paperos.extra.lastCreatorResume")||"null"); if(savedCreator&&savedCreator.requestKey) $("creatorResume").hidden=false; }catch(e){}
    $("creatorLocal").onclick = function(){
      var titles = core.splitParagraphs($("creatorTitles").value);
      if(!titles.length){ notice($("creatorNotice"), "请至少填写一个标题。", "error"); return; }
      if(titles.length > 20){ notice($("creatorNotice"), "单次最多 20 个标题。", "error"); return; }
      var res = core.generateCreatorDrafts({titles:titles, style:$("creatorStyle").value, length:Number($("creatorLength").value), variants:Number($("creatorVariants").value), differentAngles:$("creatorAngles").checked});
      creatorDrafts = res.drafts; renderCreatorDrafts(); saveCreatorDraftsToJob("已生成本地结构化草稿（共 " + creatorDrafts.length + " 篇）。");
      recordUsage("creator", titles.join("\n"), "本地创作", $("creatorProject").value);
    };
    $("creatorSaveJob").onclick = function(){ if(!creatorDrafts.length){ notice($("creatorNotice"), "没有可保存的草稿。", "error"); return; } saveCreatorDraftsToJob(); };
    $("creatorSaveDraft").onclick = function(){ if(!creatorDrafts.length) return; creatorDrafts[selectedDraft].content = $("creatorDraftPreview").value; saveCreatorDraftsToJob("已保存当前草稿修改。"); };
    $("creatorToProject").onclick = function(){
      var p = $("creatorProject").value; if(!p){ notice($("creatorNotice"), "请先选择项目。", "error"); return; }
      var text = $("creatorDraftPreview").value; if(!text.trim()){ notice($("creatorNotice"), "当前草稿没有正文。", "error"); return; }
      var ok = addProjectNote(p, "文章创作草稿 · " + nowText(), "初稿 / 修订稿", text);
      notice($("creatorNotice"), ok ? "已写入项目资料。" : "写入失败。", ok ? "ok" : "error");
    };
    $("creatorExportMd").onclick = function(){ var text = $("creatorDraftPreview").value; if(!text) return; downloadBlob("创作草稿.md", text, "text/markdown;charset=utf-8"); };
    $("creatorCopyPrompt").onclick = async function(){ try{ await navigator.clipboard.writeText(buildCreatorPrompt()); notice($("creatorNotice"), "已复制 AI 创作指令。", "ok"); }catch(e){ notice($("creatorNotice"), "复制失败。", "error"); } };
    function creatorSpec(){
      return {titles:core.splitParagraphs($("creatorTitles").value), requirements:$("creatorReq").value, style:$("creatorStyle").value, length:Number($("creatorLength").value), variants:Number($("creatorVariants").value), differentAngles:$("creatorAngles").checked, webSearch:$("creatorWeb").checked, project:$("creatorProject").value||""};
    }
    async function runCreatorTask(spec, requestKey, resumed){
      var t0=Date.now();
      $("creatorAI").disabled=true; $("creatorResume").disabled=true;
      try{ localStorage.setItem("paperos.extra.lastCreatorResume",JSON.stringify({requestKey:requestKey,spec:spec,startedAt:t0})); }catch(e){}
      notice($("creatorNotice"), (resumed?"正在恢复":"正在创建")+" AI 创作任务…", "");
      var jobFailed=false;
      try{
        var started=await p3Rpc("p3CreatorStart", Object.assign({requestKey:requestKey},spec));
        activeCreatorJobId=started.jobId;
        notice($("creatorNotice"), "任务已创建："+started.jobId+"，等待模型返回…", "");
        for(var i=0;i<160;i++){
          await new Promise(function(r){ setTimeout(r, 2500); });
          var st=await p3Rpc("p3CreatorPoll", {jobId:started.jobId});
          if(st.status==="completed"){
            creatorDrafts=st.drafts||[]; renderCreatorDrafts();
            saveCreatorDraftsToJob("AI 创作完成，共 "+creatorDrafts.length+" 篇。");
            recordUsage("creator", creatorDrafts.map(function(d){return d.content||"";}).join("\n"), "AI 创作", spec.project||"", {attempts:1,durationMs:Date.now()-t0,requestKey:requestKey,outputs:creatorDrafts.length});
            try{ localStorage.removeItem("paperos.extra.lastCreatorResume"); }catch(e){}
            $("creatorResume").hidden=true; $("creatorAI").disabled=false; $("creatorResume").disabled=false; return;
          }
          if(st.status==="failed"){ jobFailed=true; throw Error(st.error||"AI 任务失败"); }
          var prog=String(st.preview||"").replace(/\s+/g," ").slice(-90);
          notice($("creatorNotice"), (resumed?"正在恢复 AI 创作任务":"AI 创作中")+"… 已等待 "+Math.round((Date.now()-t0)/1000)+"s"+(prog?(" · "+prog):""), "");
        }
        throw Error("等待超时，可点击“恢复任务”继续查看");
      }catch(err){
        if(!jobFailed && localStorage.getItem("paperos.extra.lastCreatorResume")) $("creatorResume").hidden=false;
        if(jobFailed){ try{ localStorage.removeItem("paperos.extra.lastCreatorResume"); }catch(e){} $("creatorResume").hidden=true; }
        notice($("creatorNotice"), "AI 创作不可用："+err.message+"。可再次点击 AI 创作重试，或先生成本地草稿。", "error");
      }
      $("creatorAI").disabled=false; $("creatorResume").disabled=false;
    }
    $("creatorAI").onclick = function(){
      var spec=creatorSpec(); if(!spec.titles.length){ notice($("creatorNotice"), "请先填写标题。", "error"); return; }
      runCreatorTask(spec, makeId("creator-req"), false);
    };
    $("creatorResume").onclick = function(){
      var saved=null; try{ saved=JSON.parse(localStorage.getItem("paperos.extra.lastCreatorResume")||"null"); }catch(e){}
      if(!saved||!saved.requestKey||!saved.spec){ notice($("creatorNotice"),"没有可恢复的 AI 创作任务。","error"); return; }
      $("creatorTitles").value=(saved.spec.titles||[]).join("\n"); $("creatorReq").value=saved.spec.requirements||"";
      $("creatorStyle").value=saved.spec.style||"学术论文"; $("creatorLength").value=String(saved.spec.length||1200);
      $("creatorVariants").value=String(saved.spec.variants||1); $("creatorAngles").checked=saved.spec.differentAngles!==false;
      $("creatorWeb").checked=!!saved.spec.webSearch; if(saved.spec.project) $("creatorProject").value=saved.spec.project; updateCreatorEstimate();
      runCreatorTask(saved.spec, saved.requestKey, true);
    };
    renderCreatorDrafts();
  }


  function sendToBatch(type, format, title, requirements){
    showPane("write");
    var lines = $("lines"), req = $("req"), kind = $("kind"), fmt = $("format");
    if(!lines || !req || !kind || !fmt){
      notice($("toolsNotice"), "未找到批量写作入口，请刷新 PaperOS。", "error");
      return false;
    }
    lines.value = title + " | " + type + " | " + format;
    if(!Array.from(kind.options).some(function(o){ return o.value === type; })){
      var ko = document.createElement("option"); ko.value = type; ko.textContent = type; kind.appendChild(ko);
    }
    if(!Array.from(fmt.options).some(function(o){ return o.value === format; })){
      var fo = document.createElement("option"); fo.value = format; fo.textContent = format; fmt.appendChild(fo);
    }
    kind.value = type; fmt.value = format; req.value = requirements || "";
    if(typeof preview === "function") preview();
    else lines.dispatchEvent(new Event("input", {bubbles:true}));
    return true;
  }

  function getTemplatesByType(type){
    return state.templates.filter(function(t){ return t.type === type; });
  }
  function templateContent(typeOrId){
    var t = state.templates.find(function(x){ return x.id === typeOrId; });
    if(!t) t = state.templates.find(function(x){ return x.type === typeOrId; });
    return t ? (t.content || "") : "";
  }
  function saveTemplate(name, type, content){
    if(!name || !content) return false;
    var existing = state.templates.find(function(t){ return t.name === name && t.type === type; });
    if(existing){ existing.content = content; existing.updatedAt = new Date().toISOString(); }
    else state.templates.unshift({id: makeId("tpl"), name:name, type:type, content:content, createdAt:new Date().toISOString()});
    saveState(); return true;
  }

  function initTools(){
    var nav = $("toolNav");
    nav.addEventListener("click", function(e){
      var b = e.target.closest("button[data-tool]"); if(!b) return;
      activeTool = b.dataset.tool;
      Array.from(nav.querySelectorAll("button[data-tool]")).forEach(function(x){ x.setAttribute("aria-pressed", String(x.dataset.tool === activeTool)); });
      Array.from(document.querySelectorAll(".p3-tool-panel")).forEach(function(p){ p.hidden = p.id !== "tool-" + activeTool; });
    });

    fillProjectSelect($("tbProject"), true); fillProjectSelect($("prProject"), true);
    $("tbTemplate").value = templateContent("taskbook");
    $("prTitle").oninput = function(){ if(!$("tbTitle").value) $("tbTitle").value = this.value; };
    $("tbTitle").oninput = function(){ if(!$("prTitle").value) $("prTitle").value = this.value; };
    $("pptTitle").oninput = function(){ if(!$("tbTitle").value) $("tbTitle").value = this.value; };
    $("pptLevel").onchange = function(){ var d=core.getPptDefaults("defense", this.value); $("pptSlides").value=d.defaultPages; $("pptDuration").value=d.durationMin; };
    $("creatorTitles").addEventListener("input", function(){ var first = core.splitParagraphs(this.value)[0]; if(first){ if(!$("tbTitle").value) $("tbTitle").value = first; if(!$("prTitle").value) $("prTitle").value = first; if(!$("pptTitle").value) $("pptTitle").value = first; } });

    $("tbGenerate").onclick = function(){
      var res = core.generateTaskbook({title:$("tbTitle").value, discipline:$("tbDiscipline").value, methods:$("tbMethods").value, schedule:$("tbSchedule").value, outcomes:$("tbOutcomes").value, template:$("tbTemplate").value});
      var d=core.getAcademicDefaults($("tbLevel").value); $("tbPreview").value = res.content + "　层次参考：" + $("tbLevel").value + "建议篇幅约 " + d.words + " 字，文献参考：国内 " + d.domesticRefs + " 篇、国外 " + d.foreignRefs + " 篇（以学校要求为准）。"; recordUsage("taskbook", res.content, "生成任务书", $("tbProject").value);
    };
    $("tbSaveTemplate").onclick = function(){ if(saveTemplate("任务书模板 · " + nowText(), "taskbook", $("tbTemplate").value)) notice($("toolsNotice"), "模板已保存。", "ok"); };
    $("tbCopy").onclick = async function(){ try{ await navigator.clipboard.writeText($("tbPreview").value); notice($("toolsNotice"), "已复制任务书。", "ok"); }catch(e){} };
    $("tbSaveNote").onclick = function(){ var p=$("tbProject").value; if(!p || !$("tbPreview").value){ notice($("toolsNotice"), "请选择项目并先生成任务书。", "error"); return; } if(addProjectNote(p, "任务书草稿", "任务书 / 计划书", $("tbPreview").value)) notice($("toolsNotice"), "已写入项目资料。", "ok"); };
    $("tbToBatch").onclick = function(){ if(!$("tbPreview").value) $("tbGenerate").click(); sendToBatch("任务书", "Word", $("tbTitle").value || "任务书", "请严格按以下任务书内容与学校原表结构制作 Word，保留签审与日期留白，不得编造数据：\n" + $("tbPreview").value); };

    $("prGenerate").onclick = function(){
      var res = core.generateProposal({title:$("prTitle").value, background:$("prBackground").value, questions:$("prQuestions").value, literature:$("prLiterature").value, methods:$("prMethods").value, route:$("prRoute").value, innovations:$("prInnovations").value, schedule:$("prSchedule").value, template:templateContent("proposal")});
      var pd=core.getAcademicDefaults($("prLevel").value); $("prPreview").value = res.content + "　层次参考：" + $("prLevel").value + "建议文献参考约 " + pd.domesticRefs + " 篇国内、" + pd.foreignRefs + " 篇国外（以学校要求为准）。"; recordUsage("proposal", res.content, "生成开题报告", $("prProject").value);
    };
    $("prCopy").onclick = async function(){ try{ await navigator.clipboard.writeText($("prPreview").value); notice($("toolsNotice"), "已复制开题报告。", "ok"); }catch(e){} };
    $("prSaveNote").onclick = function(){ var p=$("prProject").value; if(!p || !$("prPreview").value){ notice($("toolsNotice"), "请选择项目并先生成开题报告。", "error"); return; } if(addProjectNote(p, "开题报告草稿", "开题报告", $("prPreview").value)) notice($("toolsNotice"), "已写入项目资料。", "ok"); };
    $("prToBatch").onclick = function(){ if(!$("prPreview").value) $("prGenerate").click(); sendToBatch("开题报告", "Word+PPT", $("prTitle").value || "开题报告", "请按以下开题报告内容与学校模板制作 Word/PPT，文献必须真实核验，不得编造：\n" + $("prPreview").value); };

    var chartSamples = {
      bar: "第一季度,18\n第二季度,26\n第三季度,31\n第四季度,24",
      line: "1月,12\n2月,16\n3月,21\n4月,19\n5月,25",
      scatter: "10,2.1,样本A\n20,4.2,样本B\n30,6.8,样本C\n40,7.5,样本D",
      box: "组A,12,15,17,19,21\n组B,18,20,23,25,29",
      threeLine: "指标\t组A\t组B\n均值\t18.6\t22.4\n标准差\t3.2\t4.1\n样本量\t30\t32"
    };
    $("chartType").onchange = function(){ if(!$("chartData").value.trim()) $("chartData").value = chartSamples[this.value] || ""; };
    $("chartSample").onclick = function(){ $("chartType").value = "bar"; $("chartTitle").value = "各季度指标变化"; $("chartData").value = chartSamples.bar; $("chartCaption").value = "图1 各季度指标变化（示例数据，请替换为真实数据）"; renderChart(); };
    function renderChart(){
      try{
        var type = $("chartType").value;
        var parsed = core.parseChartData($("chartData").value, type);
        parsed.title = $("chartTitle").value || "";
        currentChartSvg = core.renderChartSVG(parsed);
        $("chartPreview").innerHTML = currentChartSvg;
        notice($("chartNotice"), "图表已渲染。请核对数据、单位与题注。", "ok");
      }catch(e){ notice($("chartNotice"), "渲染失败：" + e.message, "error"); }
    }
    $("chartRender").onclick = renderChart;
    $("chartExportSvg").onclick = function(){ if(!currentChartSvg) renderChart(); if(!currentChartSvg) return; downloadBlob("论文图表.svg", currentChartSvg, "image/svg+xml;charset=utf-8"); };
    $("chartExportPng").onclick = function(){
      if(!currentChartSvg) renderChart(); if(!currentChartSvg) return;
      var svg = currentChartSvg, img = new Image();
      img.onload = function(){
        var w = Number((svg.match(/width="(\d+)"/) || [])[1] || 680), h = Number((svg.match(/height="(\d+)"/) || [])[1] || 380);
        var canvas = document.createElement("canvas"); canvas.width = w * 2; canvas.height = h * 2;
        var ctx = canvas.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.scale(2,2); ctx.drawImage(img,0,0);
        canvas.toBlob(function(blob){ if(blob) downloadBlob("论文图表.png", blob, "image/png"); }, "image/png");
      };
      img.onerror = function(){ notice($("chartNotice"), "PNG 导出失败，请改用 SVG。", "error"); };
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    };
    $("chartSaveProject").onclick = function(){
      var p = $("creatorProject").value || $("refineProject").value;
      if(!p){ notice($("chartNotice"), "请在文章创作或精修页绑定项目后再保存。", "error"); return; }
      var content = "【图表配置】" + nowText() + "\n标题：" + $("chartTitle").value + "\n类型：" + $("chartType").value + "\n题注：" + $("chartCaption").value + "\n数据：\n" + $("chartData").value + "\n\nSVG：\n" + currentChartSvg;
      if(addProjectNote(p, "论文图表 · " + ($("chartTitle").value || "未命名"), "数据与图表", content)) notice($("chartNotice"), "已保存图表配置到项目资料。", "ok");
    };

    function layoutOptionsFromForm(){
      return {fontName:$("layoutFont").value,latinFont:$("layoutLatinFont").value,fontSizePt:Number($("layoutFontSize").value)||12,headingSizePt:Number($("layoutHeadingSize").value)||16,lineHeight:Number($("layoutLineHeight").value)||1.5,marginTopCm:Number($("layoutMarginTop").value)||2.54,marginBottomCm:Number($("layoutMarginBottom").value)||2.54,marginLeftCm:Number($("layoutMarginLeft").value)||3.18,marginRightCm:Number($("layoutMarginRight").value)||3.18};
    }
    function applyLayoutOptions(o){
      if(!o) return;
      if(o.fontName && Array.from($("layoutFont").options).some(function(x){return x.value===o.fontName;})) $("layoutFont").value=o.fontName;
      if(o.latinFont && Array.from($("layoutLatinFont").options).some(function(x){return x.value===o.latinFont;})) $("layoutLatinFont").value=o.latinFont;
      if(Number.isFinite(Number(o.fontSizePt))) $("layoutFontSize").value=o.fontSizePt;
      if(Number.isFinite(Number(o.headingSizePt))) $("layoutHeadingSize").value=o.headingSizePt;
      if(Number.isFinite(Number(o.lineHeight))) $("layoutLineHeight").value=o.lineHeight;
      if(Number.isFinite(Number(o.marginTopCm))) $("layoutMarginTop").value=o.marginTopCm;
      if(Number.isFinite(Number(o.marginBottomCm))) $("layoutMarginBottom").value=o.marginBottomCm;
      if(Number.isFinite(Number(o.marginLeftCm))) $("layoutMarginLeft").value=o.marginLeftCm;
      if(Number.isFinite(Number(o.marginRightCm))) $("layoutMarginRight").value=o.marginRightCm;
    }
    function rememberLayout(){ state.settings.global.layoutOptions=layoutOptionsFromForm(); saveState(); }
    function parseTemplateToControls(showNotice){
      if(!globalThis.PaperOSOffice || !globalThis.PaperOSOffice.parseLayoutRules){ notice($("toolsNotice"),"版式解析模块尚未加载。","error"); return {}; }
      var parsed=globalThis.PaperOSOffice.parseLayoutRules($("layoutTemplate").value); applyLayoutOptions(parsed); rememberLayout();
      if(showNotice){ var n=Object.keys(parsed).length; notice($("toolsNotice"), n?("已从模板文字识别 "+n+" 项版式参数，可在上方复核。"):"未识别到字体、字号、行距或页边距参数，请手动设置后导出。", n?"ok":"error"); }
      return parsed;
    }
    $("layoutTemplate").value = templateContent("layout");
    if(state.settings.global.layoutOptions) applyLayoutOptions(state.settings.global.layoutOptions); else parseTemplateToControls(false);
    $("layoutParseTemplate").onclick = function(){ parseTemplateToControls(true); };
    $("layoutSaveTemplate").onclick = function(){ rememberLayout(); saveTemplate("论文排版模板 · " + nowText(), "layout", $("layoutTemplate").value); notice($("toolsNotice"), "排版模板与当前版式参数已保存到设置中心。", "ok"); };
    $("layoutReset").onclick = function(){ $("layoutTemplate").value = templateContent("layout"); parseTemplateToControls(false); notice($("toolsNotice"),"已载入默认排版规则与版式参数。","ok"); };
    $("layoutCheck").onclick = function(){
      var text = $("layoutDraft").value;
      if(!text.trim()){ $("layoutResult").innerHTML = '<div class="p3-notice error">请粘贴待检查文本。</div>'; return; }
      var qa = core.checkQuality(text), issues = qa.issues.slice(), opts=layoutOptionsFromForm();
      var charsPerPage=Math.max(550,Math.round(900*(12/opts.fontSizePt)*(1.5/opts.lineHeight)));
      var pages=core.pageCheck(text,{charsPerPage:charsPerPage});
      pages.issues.forEach(function(pi){ if(!issues.some(function(ii){return ii.type===pi.type;})) issues.push(pi); });
      if(/(^|\n)\s*表\s*\d+/.test(text)) issues.push({severity:"低", type:"表题位置", excerpt:"检测到表题", advice:"确认表题位于表格上方，图题位于图下方"});
      if(/\[\d+\]/.test(text) && !/参考文献/.test(text)) issues.push({severity:"低", type:"参考文献清单", excerpt:"正文包含引用编号，未见参考文献标题", advice:"核对参考文献清单与正文引用一一对应"});
      var rules = String($("layoutTemplate").value || "").split(/\n+/).map(function(x){ return x.trim(); }).filter(Boolean);
      var html = '<div class="p3-card" style="padding:12px"><div class="p3-notice">逐页估算：约 <b>'+pages.estimatedPages+'</b> 页（约 '+charsPerPage+' 字/页，无空格 '+pages.charsNoSpace+' 字）。此类估算受图表、标题、分页符影响，正式提交前请在 Word/WPS 中逐页复核。</div><h3>排版规则清单</h3><ul class="p3-slide" style="border:0;padding:0;background:transparent">' + rules.map(function(r){ return '<li>' + esc(r) + '</li>'; }).join("") + '</ul><h3>' + esc(qa.summary) + '</h3>';
      if(!issues.length) html += '<div class="p3-notice ok">未发现明显的结构、分页或措辞问题，仍需按学校模板逐页复核。</div>';
      else html += issues.map(function(i){ return '<div class="p3-issue ' + esc(i.severity) + '"><b>' + esc(i.type) + ' · ' + esc(i.severity) + '</b>：' + esc(i.excerpt) + '<br><small>' + esc(i.advice) + '</small></div>'; }).join("");
      html += '</div>'; rememberLayout();
      $("layoutResult").innerHTML = html;
      recordUsage("layout", text, "格式与逐页检查", "");
    };
    $("layoutExportDocx").onclick = function(){
      if(!globalThis.PaperOSOffice || !globalThis.PaperOSOffice.buildStyledDocx){ notice($("toolsNotice"),"Word 输出模块尚未加载。","error"); return; }
      var text=$("layoutDraft").value; if(!text.trim()){ notice($("toolsNotice"),"请先粘贴正文或章节内容。","error"); return; }
      var paras=core.splitParagraphs(text), title=paras.shift()||"论文";
      var buf=globalThis.PaperOSOffice.buildStyledDocx({title:title,paragraphs:paras,layout:layoutOptionsFromForm()});
      rememberLayout(); downloadBlob((title.slice(0,30)||"论文").replace(/[\/:*?"<>|]/g,"_")+"_排版稿.docx",new Blob([buf],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}));
      notice($("toolsNotice"),"已按当前字体、字号、行距和页边距导出可编辑 Word。","ok"); recordUsage("layout",text,"导出排版 Word","");
    };
    $("layoutToBatch").onclick = function(){
      var title = core.splitParagraphs($("layoutDraft").value)[0] || $("tbTitle").value || "论文排版任务";
      sendToBatch("毕业论文", "Word", title, "严格按以下学校排版模板与逐页检查规则完成论文排版：\n" + $("layoutTemplate").value + "\n正文材料：\n" + $("layoutDraft").value);
    };

    var lastPpt = null;
    $("pptGenerate").onclick = function(){
      lastPpt = core.generateSlides({title:$("pptTitle").value, points:$("pptPoints").value, chapters:$("pptChapters").value, targetSlides:Number($("pptSlides").value), duration:Number($("pptDuration").value), level:$("pptLevel").value});
      var bp=lastPpt.blueprint||{sections:[]};
      $("pptBlueprint").innerHTML='<b>分层次蓝图：</b>共 '+lastPpt.slides.length+' 页 · '+esc(bp.level||$("pptLevel").value)+' · 建议 '+(bp.durationMin||$("pptDuration").value)+' 分钟 · 每页约 '+(bp.secondsPerSlide||30)+' 秒。'+bp.sections.map(function(x){return ' <span>'+esc(x.name)+' '+x.pages+' 页</span>';}).join(' → ');
      $("pptPreview").innerHTML = lastPpt.slides.map(function(s, i){ return '<div class="p3-slide"><b>第 ' + (i+1) + ' 页 · ' + esc(s.title) + '</b><ul>' + s.bullets.map(function(b){ return '<li>' + esc(b) + '</li>'; }).join("") + '</ul><small>建议 '+esc(s.durationSec||"")+' 秒 · 讲稿：' + esc(s.notes) + '</small></div>'; }).join("");
      recordUsage("ppt", JSON.stringify(lastPpt), "生成答辩提纲", "");
    };
    function pptMarkdown(){
      if(!lastPpt) $("pptGenerate").click(); if(!lastPpt) return "";
      return "# " + lastPpt.title + "\n\n" + lastPpt.slides.map(function(s, i){ return "## 第 " + (i+1) + " 页 " + s.title + "\n" + s.bullets.map(function(b){ return "- " + b; }).join("\n") + "\n\n讲稿：" + s.notes; }).join("\n\n") + "\n\n" + lastPpt.closingQa;
    }
    $("pptExportMd").onclick = function(){ var md = pptMarkdown(); if(md) downloadBlob("答辩PPT提纲.md", md, "text/markdown;charset=utf-8"); };
    $("pptExportPptx").onclick = function(){
      if(!globalThis.PaperOSOffice || !globalThis.PaperOSOffice.buildPptx){ notice($("toolsNotice"),"PPTX 输出模块尚未加载。","error"); return; }
      if(!lastPpt) $("pptGenerate").click(); if(!lastPpt) return;
      var th=core.getPptTheme($("pptTemplate").value);
      var theme={id:th.id,name:th.name,accent:th.accent,secondary:th.secondary,highlight:th.highlight,background:th.background,ink:th.ink};
      var buf=globalThis.PaperOSOffice.buildPptx({title:lastPpt.title,slides:lastPpt.slides.map(function(s){return {title:s.title,bullets:s.bullets||[]};}),theme:theme,subtitle:(lastPpt.blueprint?("共 "+lastPpt.slides.length+" 页 · 建议 "+lastPpt.blueprint.durationMin+" 分钟"):""),blueprint:lastPpt.blueprint||null});
      var name=(lastPpt.title||"答辩PPT").slice(0,30).replace(/[\/:*?"<>|]/g,"_")+".pptx";
      downloadBlob(name,new Blob([buf],{type:"application/vnd.openxmlformats-officedocument.presentationml.presentation"}));
      notice($("toolsNotice"),"已导出 "+lastPpt.slides.length+" 页可编辑 PPTX，主题："+th.name+"。","ok");
      recordUsage("ppt",JSON.stringify(lastPpt),"导出可编辑 PPTX · "+th.name,"");
    };
    $("pptToBatch").onclick = function(){ var md = pptMarkdown(); sendToBatch("毕业答辩PPT", "PPT", $("pptTitle").value || "答辩PPT", "请按以下提纲制作可编辑 PPTX，包含逐页讲稿与问答：\n" + md); };

    var lastQaOriginal = "";
    $("qaCheck").onclick = function(){
      var qa = core.checkQuality($("qaInput").value);
      var diag = core.detectDiagramType($("qaInput").value);
      $("qaResult").innerHTML = '<h3>' + esc(qa.summary) + '</h3>' + (qa.issues.length ? qa.issues.map(function(i){ return '<div class="p3-issue ' + esc(i.severity) + '"><b>' + esc(i.severity) + ' · ' + esc(i.type) + '</b>：' + esc(i.excerpt) + '<br><small>' + esc(i.advice) + '</small></div>'; }).join("") : '<div class="p3-notice ok">本地检查未发现问题，仍建议人工复核。</div>') + (diag ? '<div class="p3-notice">检测到图表/绘图需求：' + esc(diag) + '，建议到“论文图表”模块生成。</div>' : '');
    };
    $("qaFix").onclick = function(){
      lastQaOriginal = $("qaInput").value; var fixed = core.safeFixText(lastQaOriginal); $("qaInput").value = fixed;
      $("qaResult").innerHTML = '<div class="p3-notice ok">已应用安全修复建议：清理模板化表达、重复标点和长句分号。请检查下方文本或转入对照修改逐段确认。</div>';
      recordUsage("quality", fixed, "安全修复", "");
    };
    $("qaToRefine").onclick = function(){
      var text = lastQaOriginal || $("qaInput").value; $("refineClear").click(); $("refineInput").value = text; $("refineInput").dispatchEvent(new Event("input")); showPane("refine");
      $("refineMode").value = "paragraph"; $("refineLang").value = "zh";
      $("refineLocal").click();
    };
    function renderDetList(){
      var list = state.detectionNotes || [];
      $("detList").innerHTML = list.length ? list.slice(0,15).map(function(n){ return '<div class="p3-list-item"><b>' + esc(n.platform) + ' · ' + esc(n.type) + ' · ' + esc(n.score) + '</b><small>' + esc(n.date || n.at) + ' · ' + esc(n.note || "") + '</small></div>'; }).join("") : '<div class="p3-notice">暂无检测记录。</div>';
    }
    $("detSave").onclick = function(){
      var platform = $("detPlatform").value.trim(), score = $("detScore").value.trim();
      if(!platform || !score){ notice($("toolsNotice"), "请填写平台和分数/结论。", "error"); return; }
      state.detectionNotes.unshift({id:makeId("det"), at:new Date().toISOString(), platform:platform, type:$("detType").value, score:score, date:$("detDate").value || new Date().toISOString().slice(0,10), note:$("detNote").value.trim()});
      saveState(); $("detPlatform").value=""; $("detScore").value=""; $("detNote").value=""; renderDetList();
      notice($("toolsNotice"), "已保存本地检测记录；正式报告核验请在“研究项目 → 查重与验收”中登记。", "ok");
    };
    renderDetList();
  }

  function applyModuleVisibility(){
    var mods = state.settings.global.modules;
    var map = {creator:"creator", taskbook:"taskbook", proposal:"proposal", charts:"charts", layout:"layout", ppt:"ppt", quality:"quality"};
    Array.from(document.querySelectorAll("#toolNav button[data-tool]")).forEach(function(b){
      var m = map[b.dataset.tool]; if(m) b.hidden = mods[m] === false;
    });
    var enabledCount = core.MODULE_DEFS.filter(function(m){ return mods[m.id] !== false; }).length;
    if($("creatorModuleBadge")) $("creatorModuleBadge").textContent = "已启用 " + enabledCount + " / " + core.MODULE_DEFS.length + " 个模块";
    if($("refineTab")) $("refineTab").disabled = mods.refine === false;
  }

  function renderSettings(){
    Array.from(document.querySelectorAll("#p3SettingsTabs button[data-stab]")).forEach(function(b){ b.setAttribute("aria-pressed", String(b.dataset.stab === settingsTab)); });
    var body = $("settingsBody");
    if(settingsTab === "global") renderSettingsGlobal(body);
    else if(settingsTab === "modules") renderSettingsModules(body);
    else if(settingsTab === "templates") renderSettingsTemplates(body);
    else if(settingsTab === "overrides") renderSettingsOverrides(body);
    else if(settingsTab === "reverse") renderSettingsReverse(body);
    else renderSettingsUsage(body);
  }
  function renderSettingsGlobal(body){
    var g = state.settings.global;
    body.innerHTML = '<section class="p3-card"><h2>全局默认设置</h2>' +
      '<div class="p3-row"><label>默认模型<input type="text" id="setModel" list="p3ModelList" value="' + esc(g.model) + '"><datalist id="p3ModelList"><option>跟随当前任务</option><option>gemini-4-neon-xhigh</option><option>gemini-4-neon-high</option><option>gpt-6.3-astra</option><option>gpt-6.2-sol</option><option>deepseek-v4-pro</option></datalist></label>' +
      '<label>每千字符点数<input type="number" id="setPoints" min="0" step="0.1" value="' + esc(g.pointsPerK) + '"></label>' +
      '<label>默认语体<input type="text" id="setStyle" value="' + esc(g.style) + '"></label>' +
      '<label>默认审阅方式<select id="setReviewMode"><option value="both" ' + (g.reviewMode === "both" ? "selected" : "") + '>双栏对照</option><option value="clean" ' + (g.reviewMode === "clean" ? "selected" : "") + '>纯净全文</option></select></label></div>' +
      '<div class="p3-row" style="margin-top:8px"><label>文本字符上限<input type="number" id="setCharLimit" min="100" max="200000" value="' + esc(g.freeTextLimit) + '"></label><label>Word 文件上限 MB<input type="number" id="setWordMB" min="1" max="200" value="' + esc(g.maxWordMB) + '"></label>' +
      '<label class="p3-check"><input type="checkbox" id="setCitation" ' + (g.citationProtection ? "checked" : "") + '> 保护引文、角标与 DOI</label><label class="p3-check"><input type="checkbox" id="setNumber" ' + (g.numberProtection ? "checked" : "") + '> 保护数字与公式</label><label class="p3-check"><input type="checkbox" id="setWebSearch" ' + (g.webSearch ? "checked" : "") + '> 默认启用联网检索</label></div>' +
      '<div class="p3-inline-actions"><button type="button" id="setSaveGlobal" class="p3-primary">保存全局设置</button><button type="button" id="setExportAll">导出全部设置与数据</button><label class="p3-upload">导入设置 JSON<input type="file" id="setImportAll" accept=".json"></label><button type="button" id="setResetAll" class="p3-danger">恢复默认设置</button></div>' +
      '<div id="setGlobalNotice" class="p3-notice"></div></section>';
    window.renderReviewSettings?.(body);
    $("setSaveGlobal").onclick = function(){
      for(const id of ["setPoints","setCharLimit","setWordMB"]){
        const field=$(id); field.required=true;
        if(!field.reportValidity()) return;
      }
      g.model=$("setModel").value.trim() || "跟随当前任务"; g.pointsPerK=Number($("setPoints").value) || 0; g.style=$("setStyle").value.trim(); g.reviewMode=$("setReviewMode").value;
      g.citationProtection=$("setCitation").checked; g.numberProtection=$("setNumber").checked; g.webSearch=$("setWebSearch").checked; g.freeTextLimit=Number($("setCharLimit").value) || 20000; g.maxWordMB=Number($("setWordMB").value) || 20;
      saveState(); notice($("setGlobalNotice"), "全局设置已保存。", "ok");
    };
    $("setExportAll").onclick = function(){ downloadBlob("PaperOS-3-backup-" + new Date().toISOString().slice(0,10) + ".json", JSON.stringify(state, null, 2), "application/json"); };
    $("setImportAll").onchange = async function(e){ var f=e.target.files && e.target.files[0]; if(!f) return; try{ var imported=JSON.parse(await f.text()); state=core.mergeDefaults(imported); saveState(); renderSettings(); applyModuleVisibility(); notice($("setGlobalNotice"), "设置与数据已导入。", "ok"); }catch(err){ notice($("setGlobalNotice"), "导入失败：" + err.message, "error"); } e.target.value=""; };
    $("setResetAll").onclick = function(){ if(!confirm("确定恢复默认设置？任务与用量记录将保留，设置与自定义模板会重置。")) return; var keep={refineJobs:state.refineJobs, creatorJobs:state.creatorJobs, usageEvents:state.usageEvents, detectionNotes:state.detectionNotes}; state=core.mergeDefaults({refineJobs:keep.refineJobs,creatorJobs:keep.creatorJobs,usageEvents:keep.usageEvents,detectionNotes:keep.detectionNotes}); saveState(); renderSettings(); applyModuleVisibility(); };
  }
  function renderSettingsModules(body){
    var mods = state.settings.global.modules, defaults = state.settings.global.moduleDefaults;
    body.innerHTML = '<section class="p3-card"><div class="p3-row p3-between"><h2>模块配置</h2><button type="button" id="modSaveAll" class="p3-primary">保存模块配置</button></div><div class="p3-module-grid">' +
      core.MODULE_DEFS.map(function(m){
        var d = defaults[m.id] || {};
        var tpls = getTemplatesByType(m.id);
        var opts = '<option value="">不指定模板</option>' + tpls.map(function(t){ return '<option value="' + esc(t.id) + '" ' + (d.templateId === t.id ? "selected" : "") + '>' + esc(t.name) + '</option>'; }).join("");
        var fmts = m.outputs.concat(["不自动导出"]).map(function(x){ return '<option ' + (d.outputFormat === x ? "selected" : "") + '>' + esc(x) + '</option>'; }).join("");
        return '<div class="p3-module-card"><header><h3>' + esc(m.name) + '</h3><label class="p3-check"><input type="checkbox" data-mod-enabled="' + m.id + '" ' + (mods[m.id] !== false ? "checked" : "") + '> 启用</label></header><p>' + esc(m.desc) + '</p>' +
          '<label>默认模板<select data-mod-template="' + m.id + '">' + opts + '</select></label>' +
          '<label>默认输出格式<select data-mod-output="' + m.id + '">' + fmts + '</select></label>' +
          '<label>补充要求<input type="text" data-mod-note="' + m.id + '" value="' + esc(d.notes || "") + '" placeholder="例如：保留学校原表表框"></label></div>';
      }).join("") + '</div><h3 style="margin-top:14px">质检门禁</h3><div class="p3-module-grid">' + core.GATE_DEFS.map(function(g){ if(!state.settings.global.gates) state.settings.global.gates={}; return '<div class="p3-module-card"><header><h3>'+esc(g.name)+'</h3><label class="p3-check"><input type="checkbox" data-gate="'+g.id+'" '+(state.settings.global.gates[g.id]!==false?'checked':'')+'> 启用</label></header><p>'+esc(g.detail)+'</p></div>'; }).join("") + '</div><div id="modNotice" class="p3-notice"></div></section>';
    $("modSaveAll").onclick = function(){
      core.MODULE_DEFS.forEach(function(m){
        var en = body.querySelector('[data-mod-enabled="' + m.id + '"]'); if(en) mods[m.id] = en.checked;
        defaults[m.id] = defaults[m.id] || {};
        var tp = body.querySelector('[data-mod-template="' + m.id + '"]'); if(tp) defaults[m.id].templateId = tp.value;
        var oo = body.querySelector('[data-mod-output="' + m.id + '"]'); if(oo) defaults[m.id].outputFormat = oo.value;
        var nn = body.querySelector('[data-mod-note="' + m.id + '"]'); if(nn) defaults[m.id].notes = nn.value.trim();
      });
      if(!state.settings.global.gates) state.settings.global.gates={};
      Array.from(body.querySelectorAll('[data-gate]')).forEach(function(cb){ state.settings.global.gates[cb.dataset.gate]=cb.checked; });
      saveState(); applyModuleVisibility(); notice($("modNotice"), "模块与门禁配置已保存，共启用 " + core.MODULE_DEFS.filter(function(m){ return mods[m.id] !== false; }).length + " 个模块。", "ok");
    };
  }
  function renderSettingsTemplates(body){
    body.innerHTML = '<section class="p3-card"><h2>模板库</h2><div id="tplList"></div>' +
      '<div class="p3-row" style="margin-top:10px"><label>模板名称<input type="text" id="tplName" placeholder="例如：XX大学开题模板"></label><label>适用模块<select id="tplType">' + core.MODULE_DEFS.map(function(m){ return '<option value="' + m.id + '">' + esc(m.name) + '</option>'; }).join("") + '</select></label></div>' +
      '<label>模板内容<textarea id="tplContent" rows="5" placeholder="填写学校模板字段、排版规则或写作结构；不要粘贴未获授权的私密材料。"></textarea></label>' +
      '<div class="p3-inline-actions"><button type="button" id="tplSave" class="p3-primary">新增模板</button><button type="button" id="tplExport">导出模板 JSON</button><label class="p3-upload">导入模板 JSON<input type="file" id="tplImport" accept=".json"></label></div><div id="tplNotice" class="p3-notice"></div></section>' +
      '<section class="p3-card" style="margin-top:16px"><h2>提示词预设</h2><div id="presetList"></div><label>预设名称<input type="text" id="psName" placeholder="例如：严谨学术语体"></label><label>预设内容<textarea id="psText" rows="3" placeholder="描述学术表达、核验和格式要求..."></textarea></label><div class="p3-inline-actions"><button type="button" id="psSave" class="p3-primary">新增预设</button></div><div id="psNotice" class="p3-notice"></div></section>';
    function drawTplList(){
      $("tplList").innerHTML = state.templates.map(function(t, i){ return '<div class="p3-template-row"><div><b>' + esc(t.name) + '</b><small>' + esc(t.type) + ' · ' + esc((t.content || "").slice(0,80)) + '</small></div><div class="p3-inline-actions"><button type="button" data-edit-tpl="' + i + '">编辑</button><button type="button" data-del-tpl="' + i + '" class="p3-danger">删除</button></div></div>'; }).join("") || '<div class="p3-notice">暂无模板。</div>';
      Array.from($("tplList").querySelectorAll("[data-edit-tpl]")).forEach(function(b){ b.onclick=function(){ var t=state.templates[Number(b.dataset.editTpl)]; $("tplName").value=t.name; $("tplType").value=t.type; $("tplContent").value=t.content || ""; }; });
      Array.from($("tplList").querySelectorAll("[data-del-tpl]")).forEach(function(b){ b.onclick=function(){ if(!confirm("删除该模板？")) return; state.templates.splice(Number(b.dataset.delTpl),1); saveState(); drawTplList(); }; });
    }
    function drawPresets(){
      $("presetList").innerHTML = state.presets.map(function(p, i){ return '<div class="p3-template-row"><div><b>' + esc(p.name) + '</b><small>' + esc((p.text || "").slice(0,100)) + '</small></div><button type="button" data-del-ps="' + i + '" class="p3-danger">删除</button></div>'; }).join("") || '<div class="p3-notice">暂无预设。</div>';
      Array.from($("presetList").querySelectorAll("[data-del-ps]")).forEach(function(b){ b.onclick=function(){ state.presets.splice(Number(b.dataset.delPs),1); saveState(); drawPresets(); }; });
    }
    drawTplList(); drawPresets();
    $("tplSave").onclick = function(){
      var name=$("tplName").value.trim(), type=$("tplType").value, content=$("tplContent").value.trim();
      if(!name || !content){ notice($("tplNotice"), "请填写模板名称和内容。", "error"); return; }
      if(content.length > 200000){ notice($("tplNotice"), "模板内容过长，请控制在 20 万字符以内。", "error"); return; }
      var ex = state.templates.find(function(t){ return t.name === name; });
      if(ex){ ex.type=type; ex.content=content; ex.updatedAt=new Date().toISOString(); } else state.templates.unshift({id:makeId("tpl"), name:name, type:type, content:content, createdAt:new Date().toISOString()});
      saveState(); drawTplList(); notice($("tplNotice"), "模板已保存。", "ok"); $("tplName").value=""; $("tplContent").value="";
    };
    $("tplExport").onclick=function(){ downloadBlob("PaperOS-templates.json", JSON.stringify(state.templates,null,2), "application/json"); };
    $("tplImport").onchange=async function(e){ var f=e.target.files && e.target.files[0]; if(!f) return; try{ var arr=JSON.parse(await f.text()); if(!Array.isArray(arr)) throw Error("模板文件应为数组"); arr.forEach(function(t){ if(t && t.name && t.type) state.templates.unshift({id:makeId("tpl"), name:String(t.name), type:String(t.type), content:String(t.content || ""), createdAt:new Date().toISOString()}); }); saveState(); drawTplList(); notice($("tplNotice"), "已导入 " + arr.length + " 个模板。", "ok"); }catch(err){ notice($("tplNotice"), "导入失败：" + err.message, "error"); } e.target.value=""; };
    $("psSave").onclick=function(){ var name=$("psName").value.trim(), text=$("psText").value.trim(); if(!name||!text){ notice($("psNotice"), "请填写预设名称和内容。", "error"); return; } state.presets.unshift({id:makeId("ps"), name:name, text:text}); saveState(); drawPresets(); $("psName").value=""; $("psText").value=""; notice($("psNotice"), "预设已保存。", "ok"); };
  }
  function renderSettingsOverrides(body){
    var projects = getProjects();
    body.innerHTML = '<section class="p3-card"><h2>单篇论文项目覆盖</h2><p style="color:var(--sub);font-size:12.5px">项目覆盖优先于全局设置；未设置的项目使用全局默认。</p><label>选择项目<select id="ovProject"></select></label><div id="ovForm"></div></section>';
    var sel = $("ovProject"); sel.innerHTML = projects.length ? "" : '<option value="">暂无项目，请先到“研究项目”创建</option>';
    projects.forEach(function(p){ var o=document.createElement("option"); o.value=p.title; o.textContent=p.title; sel.appendChild(o); });
    function renderOvForm(){
      var title=sel.value, ov=(state.settings.overrides || {})[title] || {};
      $("ovForm").innerHTML = '<div class="p3-row"><label class="p3-check"><input type="checkbox" id="ovEnabled" ' + (ov.enabled ? "checked" : "") + '> 为此项目启用独立设置</label><label>项目模型<input type="text" id="ovModel" value="' + esc(ov.model || "") + '" placeholder="留空沿用全局"></label><label>审阅方式<select id="ovReview"><option value="">沿用全局</option><option value="both" ' + (ov.reviewMode === "both" ? "selected" : "") + '>双栏对照</option><option value="clean" ' + (ov.reviewMode === "clean" ? "selected" : "") + '>纯净全文</option></select></label></div>' +
        '<div class="p3-row"><label>模板<select id="ovTemplate"><option value="">沿用全局</option>' + state.templates.map(function(t){ return '<option value="' + esc(t.id) + '" ' + (ov.templateId === t.id ? "selected" : "") + '>' + esc(t.name) + '</option>'; }).join("") + '</select></label><label>每千字点数<input type="number" id="ovPoints" min="0" step="0.1" value="' + esc(ov.pointsPerK || "") + '" placeholder="沿用全局"></label><label class="p3-check"><input type="checkbox" id="ovCitation" ' + (ov.citationProtection !== false ? "checked" : "") + '> 保护引文与数字</label></div>' +
        '<div class="p3-inline-actions"><button type="button" id="ovSave" class="p3-primary">保存项目覆盖</button><button type="button" id="ovClear">清除项目覆盖</button></div><div id="ovNotice" class="p3-notice"></div>';
      $("ovSave").onclick=function(){ if(!title) return; state.settings.overrides[title]={enabled:$("ovEnabled").checked, model:$("ovModel").value.trim(), reviewMode:$("ovReview").value, templateId:$("ovTemplate").value, pointsPerK:$("ovPoints").value ? Number($("ovPoints").value) : null, citationProtection:$("ovCitation").checked}; saveState(); notice($("ovNotice"), "已保存项目覆盖设置。", "ok"); };
      $("ovClear").onclick=function(){ if(!title) return; delete state.settings.overrides[title]; saveState(); renderOvForm(); notice($("ovNotice"), "已清除项目覆盖，恢复全局设置。", "ok"); };
    }
    sel.onchange = renderOvForm; renderOvForm();
  }
  function renderSettingsUsage(body){
    var events = state.usageEvents || [];
    var totalChars = events.reduce(function(s,e){ return s + (Number(e.chars) || 0); }, 0);
    var totalPoints = events.reduce(function(s,e){ return s + (Number(e.points) || 0); }, 0);
    body.innerHTML = '<section class="p3-card"><h2>本地用量统计</h2><div class="p3-module-grid"><div class="p3-module-card"><header><h3>总字符数</h3></header><p style="font-size:22px;color:var(--ink)">' + totalChars + '</p></div><div class="p3-module-card"><header><h3>预计消耗点数</h3></header><p style="font-size:22px;color:var(--ink)">' + totalPoints.toFixed(2) + '</p></div><div class="p3-module-card"><header><h3>任务记录</h3></header><p style="font-size:22px;color:var(--ink)">' + events.length + '</p></div><div class="p3-module-card"><header><h3>已存精修 / 创作任务</h3></header><p style="font-size:22px;color:var(--ink)">' + state.refineJobs.length + ' / ' + state.creatorJobs.length + '</p></div></div>' +
      '<div class="p3-row p3-between" style="margin-top:14px"><h3>最近用量</h3><button type="button" id="usageExport">导出用量 JSON</button><button type="button" id="usageClear" class="p3-danger">清空用量记录</button></div>' +
      '<table class="p3-table"><thead><tr><th>时间</th><th>模块</th><th>项目</th><th>字符数</th><th>预计点数</th><th>说明</th></tr></thead><tbody>' +
      (events.slice(0,60).map(function(e){ return '<tr><td>' + esc(new Date(e.at).toLocaleString()) + '</td><td>' + esc(e.kind) + '</td><td>' + esc(e.project || "-") + '</td><td>' + esc(e.chars) + '</td><td>' + esc(e.points) + '</td><td>' + esc(e.note || "") + '</td></tr>'; }).join("") || '<tr><td colspan="6">暂无记录</td></tr>') +
      '</tbody></table><p style="color:var(--sub);font-size:12px">用量为本地估算，用于透明展示处理规模，不代表任何第三方平台的实际扣费。</p>' + (function(){ var p=window.PAPEROS_REVERSE_INTEL && window.PAPEROS_REVERSE_INTEL.pricing; if(!p||!p.rates||!p.rates.length) return ""; return "<h3>目标站点公开费率参考（2026-12-17 快照）</h3><table class=\"p3-table\"><thead><tr><th>工具</th><th>点数</th><th>单位</th></tr></thead><tbody>"+p.rates.map(function(r){return "<tr><td>"+esc(r.tool)+"</td><td>"+esc(r.points)+"</td><td>"+esc(r.perCharacters?("每 "+r.perCharacters+" 字符"):"按次/固定")+"</td></tr>";}).join("")+"</tbody></table>"; })() + '</section>';
    $("usageExport").onclick=function(){ downloadBlob("PaperOS-usage-"+new Date().toLocaleDateString("sv-SE")+".json", JSON.stringify(state.usageEvents||[],null,2), "application/json"); };
    $("usageClear").onclick=function(){ if(!confirm("确定清空用量记录？")) return; state.usageEvents=[]; saveState(); renderSettings(); };
  }

  function renderSettingsReverse(body){
    var intel = window.PAPEROS_REVERSE_INTEL || {meta:{},modules:[],apiCatalog:[],backlog:[],pricing:{rates:[]}};
    var statusNames = {migrated:"已实现/已迁移", reference:"仅参考", backlog:"备查"};
    body.innerHTML = '<section class="p3-card"><div class="p3-row p3-between"><h2>逆向资料库</h2><span class="p3-badge">脱敏摘要 · 2026-12-18 · 第五轮</span></div>' +
      '<p style="color:var(--sub);font-size:12.5px">来自 lyu.ai-or.com 的页面、公开接口与前端资源分析，敏感账号信息已移除。资料按已确认、推断和边界分层，用于功能对照、后续扩展与备查。</p>' +
      '<div class="p3-row"><label>搜索模块 / 接口 / 备查项<input type="text" id="revSearch" placeholder="例如：改写、文章创作、检测、token、PPT"></label>' +
      '<label>状态<select id="revStatus"><option value="">全部</option><option value="migrated">已实现/已迁移</option><option value="reference">仅参考</option><option value="backlog">备查</option></select></label></div>' +
      '<div id="revStats" class="p3-notice"></div><div id="revContent"></div></section>';
    function draw(){
      var q = ($("revSearch").value || "").trim().toLowerCase();
      var st = $("revStatus").value;
      var mods = (intel.modules || []).filter(function(m){
        if(st && m.migrationStatus !== st) return false;
        var blob = [m.id,m.name,m.summary,m.route,(m.buttons||[]).join(" "),(m.labels||[]).join(" "),(m.apiRefs||[]).join(" ")].join(" ").toLowerCase();
        return !q || blob.indexOf(q) >= 0;
      });
      var apis = (intel.apiCatalog || []).filter(function(a){
        if(st && st !== "migrated") return false;
        var blob = [a.method,a.url,a.dataClass,(a.moduleIds||[]).join(" ")].join(" ").toLowerCase();
        return !q || blob.indexOf(q) >= 0;
      });
      var backlog = (intel.backlog || []).filter(function(b){
        if(st && st !== "backlog") return false;
        var blob = [b.id,b.name,b.reason,b.route].join(" ").toLowerCase();
        return !q || blob.indexOf(q) >= 0;
      });
      $("revStats").textContent = "模块 " + mods.length + " / " + (intel.modules||[]).length + " · 接口 " + apis.length + " / " + (intel.apiCatalog||[]).length + " · 备查 " + backlog.length + " / " + (intel.backlog||[]).length;
      var r5 = intel.round5, html = "";
      if(r5 && (!st || st==="reference") && (!q || /第五轮|round5|去\s*ai|改写|润色|aigc/.test(q) || JSON.stringify(r5).toLowerCase().includes(q))){
        html += '<h3>第五轮 · 文档预览与改稿核对</h3><p class="p3-notice">'+esc(r5.scope)+'</p><div class="p3-list">';
        (r5.observations||[]).forEach(function(item){ html += '<div class="p3-list-item"><b>'+esc(item.title)+'</b><small>'+esc(item.text)+'</small></div>'; });
        html += '<div class="p3-list-item"><b>待验证的解释</b><small>'+esc(r5.hypothesis)+'</small></div><div class="p3-list-item"><b>在 PaperOS 中使用</b><small>'+esc(r5.application)+'</small></div></div><p class="p3-notice">'+esc(r5.limits)+'</p>';
      }
      html += '<h3>模块与界面要点</h3><div class="p3-module-grid">';
      html += (mods.slice(0,40).map(function(m){
        var refs = (m.apiRefs || []).slice(0,6).map(esc).join("<br>");
        return '<details class="p3-module-card"><summary><b>' + esc(m.name) + '</b> <small>· ' + esc(statusNames[m.migrationStatus] || m.migrationStatus || "") + '</small></summary>' +
          '<p>' + esc(m.summary || "") + '</p><small>' + esc(m.route || "") + '</small>' +
          (m.buttons && m.buttons.length ? '<p><b>控件：</b>' + esc(m.buttons.slice(0,18).join(" / ")) + '</p>' : '') +
          (m.labels && m.labels.length ? '<p><b>字段：</b>' + esc(m.labels.slice(0,12).join(" / ")) + '</p>' : '') +
          (refs ? '<p><b>关联接口：</b><br><code>' + refs + '</code></p>' : '') + '</details>';
      }).join("") || '<div class="p3-notice">没有匹配的模块。</div>');
      html += '</div>';
      if(apis.length){
        html += '<h3 style="margin-top:14px">接口目录（脱敏）</h3><table class="p3-table"><thead><tr><th>方法</th><th>路径</th><th>类型</th><th>置信度</th></tr></thead><tbody>';
        html += apis.slice(0,80).map(function(a){ return '<tr><td>' + esc(a.method) + '</td><td><code>' + esc(a.url) + '</code></td><td>' + esc(a.dataClass || "") + '</td><td>' + esc(a.confidence || "") + '</td></tr>'; }).join("");
        html += '</tbody></table>';
      }
      var rates = (intel.pricing && intel.pricing.rates) || [];
      if(rates.length){
        html += '<h3 style="margin-top:14px">公开费率快照</h3><table class="p3-table"><thead><tr><th>工具</th><th>点数</th><th>字符单位</th></tr></thead><tbody>';
        html += rates.map(function(r){ return '<tr><td>' + esc(r.tool) + '</td><td>' + esc(r.points) + '</td><td>' + esc(r.perCharacters ? ("每 " + r.perCharacters + " 字符") : "按次/固定") + '</td></tr>'; }).join("");
        html += '</tbody></table>';
      }
      if(backlog.length){
        html += '<h3 style="margin-top:14px">备查 / 暂不迁移</h3><div class="p3-list">';
        html += backlog.map(function(b){ return '<div class="p3-list-item"><b>' + esc(b.name) + '</b><small>' + esc(b.reason || "") + '</small></div>'; }).join("");
        html += '</div>';
      }
      var alg = intel.algorithms || {};
      if(Object.keys(alg).length){
        var names = {rewrite:"精修/降重",taskbookProposal:"任务书/开题",ppt:"答辩 PPT",layout:"排版",revisionAndQuality:"质检修复",humanizer:"真人改写",articleCreation:"文章创作"};
        var sums = {
          rewrite: function(a){ return "模式：" + (a.modes||[]).join("/") + "；段落 " + (a.paragraphMinChars||50) + "–" + (a.paragraphMaxChars||20000) + " 字；流程：" + (a.workflow||[]).join(" → "); },
          taskbookProposal: function(a){ return "模板：" + (a.templateModes||[]).join("/") + "；层次默认：" + JSON.stringify(a.educationDefaults||{}) + "；流水线：" + (a.pipeline||[]).join(" → "); },
          ppt: function(a){ return "蓝图：" + (a.blueprintFocus||[]).join("；") + "；分层默认：" + JSON.stringify(a.levelDefaults||{}); },
          layout: function(a){ return "联动：" + JSON.stringify(a.linkageModes||{}) + "；媒体预览参数：" + (a.mediaFormatPreviewParams||[]).join(", "); },
          revisionAndQuality: function(a){ return "模式：" + JSON.stringify(a.modes||{}) + "；报告字段：" + (a.reportSchema && a.reportSchema.checks && a.reportSchema.checks[0] ? Object.keys(a.reportSchema.checks[0]).join(", ") : ""); },
          humanizer: function(a){ return "AI味风险采样估算：" + JSON.stringify(a.clientEstimate||{}) + "；轮询：" + (a.polling||"") + "；推断：" + (a.algorithmInference||""); },
          articleCreation: function(a){ return "流式事件：" + (a.streamEvents||[]).join("/") + "；重试：" + (a.retryOnOverlap||""); }
        };
        html += '<h3 style="margin-top:14px">算法与前端机制</h3><div class="p3-list">';
        Object.keys(names).forEach(function(k){ if(alg[k]) html += '<div class="p3-list-item"><b>' + esc(names[k]) + '</b><small>' + esc(sums[k] ? sums[k](alg[k]) : JSON.stringify(alg[k]).slice(0,500)) + '</small></div>'; });
        html += '</div>';
      }
      var r4 = intel.round4;
      if(r4){
        var confirmed = r4.confirmed || {}, lifecycle = confirmed.taskLifecycle || {}, input = confirmed.input || {};
        html += '<h3 style="margin-top:14px">第四轮可迁移规则</h3><div class="p3-list">' +
          '<div class="p3-list-item"><b>输入预检查</b><small>上限 ' + esc(input.maxChars || 20000) + ' 字符；最小长度常量 ' + esc(input.minLengthConstant || 10) + '；句末风险只提示，不删除内容。</small></div>' +
          '<div class="p3-list-item"><b>任务状态</b><small>PROCESSING=' + esc((lifecycle.statusCodes || {}).PROCESSING) + '，SUCCESS=' + esc((lifecycle.statusCodes || {}).SUCCESS) + '，FAILED=' + esc((lifecycle.statusCodes || {}).FAILED) + '；每 ' + esc(lifecycle.pollIntervalMs || 1000) + ' 毫秒轮询。</small></div>' +
          '<div class="p3-list-item"><b>迁移边界</b><small>服务端提示词、模型权重和完整算法不可见。PaperOS 将质量检查、保护层和重试账本独立维护。</small></div>' +
          '</div>';
      }
      $("revContent").innerHTML = html;
    }
    $("revSearch").oninput = draw; $("revStatus").onchange = draw; draw();
  }

  function initSettings(){
    Array.from(document.querySelectorAll("#p3SettingsTabs button[data-stab]")).forEach(function(b){
      b.onclick = function(){ settingsTab = b.dataset.stab; renderSettings(); };
    });
  }

  function initAll(){
    if(!document.querySelector('link[href="paperos-extra.css"]')){
      var link = document.createElement("link"); link.rel = "stylesheet"; link.href = "paperos-extra.css"; document.head.appendChild(link);
    }
    createPanes();
    $("paperTabs").dataset.version="v"+core.VERSION;
    wireNav();
    initRefine();
    initCreator();
    initTools();
    initSettings();
    applyModuleVisibility();
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", initAll); else initAll();
})();

