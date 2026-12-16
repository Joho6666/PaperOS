// PaperOS 3.0 Independent Exemplar Case Library (优秀案例库)
// Supports S/A/B/C grading, 9-task matching matrix, 6-dimension deconstruction, and strict private/category isolation.
window.paperCases = (() => {
  const KEY = 'research';
  const GRADES = [
    { key: 'S', label: 'S级 · 官方评优', desc: '高校官方评优、获奖作品（须附评优依据与全文）' },
    { key: 'A', label: 'A级 · 高校示范', desc: '高校公开示范作品、教师推荐范文' },
    { key: 'B', label: 'B级 · 真实完整', desc: '来源明确、完整可读的真实作品' },
    { key: 'C', label: 'C级 · 普通样例', desc: '普通网络样例、商业模板、部分内容' }
  ];
  const REVIEW_STATUSES = [
    { key: 'draft', label: '普通初稿（不自动推荐）' },
    { key: 'delivered', label: '已交付（待确认通过）' },
    { key: 'passed', label: '已通过' },
    { key: 'advisor_approved', label: '导师认可' }
  ];
  const CATEGORIES = [
    { key: 'thesis', label: '毕业论文' },
    { key: 'report', label: '作业 / 实训 / 调研报告' },
    { key: 'proposal', label: '开题 / 申报' },
    { key: 'journal', label: '期刊论文' },
    { key: 'competition', label: '竞赛汇报' }
  ];
  const TASK_MATRIX = [
    { taskType: '本科开题报告', category: 'proposal', allowedCategories: ['proposal', 'thesis'], matchDocTypes: ['本科开题报告', '开题报告', '毕业论文', '工科毕业设计'], refs: '同专业优秀开题报告、相近毕业论文' },
    { taskType: '毕业论文', category: 'thesis', allowedCategories: ['thesis'], matchDocTypes: ['毕业论文', '学位论文', '工科毕业设计'], refs: '同层次优秀毕业论文全文' },
    { taskType: '开题答辩PPT', category: 'proposal', allowedCategories: ['proposal'], matchDocTypes: ['开题答辩PPT'], refs: '真实开题答辩实稿、学校母版' },
    { taskType: '毕业答辩PPT', category: 'thesis', allowedCategories: ['thesis'], matchDocTypes: ['毕业答辩PPT'], refs: '优秀毕业设计答辩作品' },
    { taskType: '课程作业', category: 'report', allowedCategories: ['report'], matchDocTypes: ['课程作业', '课程论文', '课程报告'], refs: '同课程高分作业、教师示例' },
    { taskType: '实训报告', category: 'report', allowedCategories: ['report'], matchDocTypes: ['实训报告', '实验报告', '实习报告'], refs: '同专业实训报告及评分标准' },
    { taskType: '调研报告', category: 'report', allowedCategories: ['report'], matchDocTypes: ['调研报告', '调查报告', '社会实践报告'], refs: '同类型真实调研成果' },
    { taskType: '外文翻译', category: 'thesis', allowedCategories: ['thesis', 'report'], matchDocTypes: ['外文翻译'], refs: '学校翻译模板及往届优秀译稿' },
    { taskType: '工科毕业设计', category: 'thesis', allowedCategories: ['thesis'], matchDocTypes: ['工科毕业设计', '毕业论文'], refs: '相近实物项目、原理图、程序流程与测试记录' }
  ];
  const WORKFLOW_STEPS = [
    '01 读取任务要求',
    '02 寻找真实优秀案例',
    '03 拆解优秀案例',
    '04 形成制作方案',
    '05 独立撰写与制作',
    '06 对照范文复核',
    '07 验收、交付与案例归档'
  ];
  const CORE_CAPABILITIES = [
    '学校模板严格遵循',
    '真实优秀案例检索与学习',
    '专业研究方法匹配',
    '真实数据获取与核验',
    '真实文献检索与引用验真',
    '去 AI 味与原意保护',
    '通用排版与质量验收'
  ];

  const state = {
    category: 'all',
    docType: 'all',
    grade: 'all',
    visibility: 'all',
    query: '',
    editingId: ''
  };

  function clean(v, n = 400) {
    return String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, n);
  }

  function inferProfile(job = {}, projectCategory = '') {
    const type = String(job.type || job.docType || '').trim();
    const fmt = String(job.format || '').toUpperCase();
    const title = String(job.title || '');
    const req = String(job.requirement || job.instructions || '');
    const all = [type, title, req].join(' ');
    const isPPT = fmt.includes('PPT') || /PPT|幻灯片|演示|答辩课件/i.test(type) || (!type && !/WORD|PDF|EXCEL/.test(fmt) && /开题答辩|毕业答辩|答辩\s*PPT|汇报\s*PPT/i.test(title + ' ' + req));
    const pick = k => TASK_MATRIX.find(x => x.taskType === k);
    if (isPPT && /开题/.test(all)) return pick('开题答辩PPT');
    if (isPPT && /毕业答辩|毕业设计|毕业论文|学位答辩|毕设答辩|硕士答辩|博士答辩/.test(all)) return pick('毕业答辩PPT');
    if (/外文翻译|英文翻译|文献翻译/.test(type + ' ' + title)) return pick('外文翻译');
    if (/开题报告|开题申请|开题申报/.test(type) || (/开题/.test(title) && !isPPT && !/实训|调研|作业/.test(type))) return pick('本科开题报告');
    if (/实训报告|实验报告|实习报告|实训总结/.test(type + ' ' + title) && !/毕业论文|学位论文/.test(type)) return pick('实训报告');
    if (/调研报告|调查报告|社会实践报告|考察报告/.test(type + ' ' + title) && !/毕业论文|学位论文/.test(type)) return pick('调研报告');
    if (/课程作业|结课作业|课程论文|课程报告|读书报告|案例分析|作业/.test(type) && !/毕业论文|学位论文/.test(type)) return pick('课程作业');
    if (projectCategory === 'proposal') return pick('本科开题报告');
    if (projectCategory === 'report') return pick('实训报告');
    if (/工科毕业设计|毕业设计说明书|控制系统|单片机|STM32|FPGA|电路设计|嵌入式|硬件设计|机械设计/i.test(type + ' ' + title) && (/毕业|毕设|设计/.test(type + ' ' + title) || projectCategory === 'thesis')) return pick('工科毕业设计');
    if (/毕业论文|学位论文|硕士论文|博士论文|本科论文/.test(type)) return pick('毕业论文');
    if (projectCategory === 'journal' || /^(期刊论文|会议论文|学术论文)$/.test(type)) return { taskType: '期刊论文', category: 'journal', allowedCategories: ['journal'], matchDocTypes: ['期刊论文', '会议论文', '学术论文'], refs: '目标期刊近三年实发范文与投稿指南' };
    if (projectCategory === 'competition' || /^(竞赛汇报|路演PPT|竞赛答辩PPT)$/.test(type)) return { taskType: '竞赛汇报', category: 'competition', allowedCategories: ['competition'], matchDocTypes: ['竞赛汇报', '路演PPT', '竞赛答辩PPT'], refs: '同赛道获奖公示作品与官方评审细则' };
    return pick(projectCategory === 'thesis' ? '毕业论文' : '课程作业');
  }

  function ensureCase(raw = {}) {
    const c = raw && typeof raw === 'object' ? raw : {};
    const docType = clean(c.docType || c.doc_type, 40) || '毕业论文';
    const validCats = CATEGORIES.map(x => x.key);
    const inferred = inferProfile({ title: c.title || '', type: docType }, c.category || '').category;
    const category = validCats.includes(c.category) ? c.category : inferred;
    const g = clean(c.grade, 4).toUpperCase();
    const grade = ['S', 'A', 'B', 'C'].includes(g) ? g : 'B';
    const vis = c.visibility === 'private' ? 'private' : 'public';
    const st = clean(c.reviewStatus || c.review_status, 30);
    const reviewStatus = ['draft', 'delivered', 'passed', 'advisor_approved'].includes(st) ? st : (vis === 'public' ? 'passed' : 'draft');
    const ft = clean(c.fullTextAvailable || c.full_text_available, 20);
    const fullTextAvailable = ['全文', '节选', '摘要', '模板'].includes(ft) ? ft : '全文';
    const tags = (Array.isArray(c.tags) ? c.tags : String(c.tags || '').split(/[,，、\s]+/)).map(x => clean(x, 30)).filter(Boolean).slice(0, 12);
    const now = new Date().toISOString();
    return {
      id: clean(c.id, 80) || crypto.randomUUID(),
      title: clean(c.title, 200),
      category, docType,
      school: clean(c.school, 120),
      major: clean(c.major, 120),
      degree: clean(c.degree, 40) || '本科',
      year: clean(c.year, 16),
      topic: clean(c.topic, 200),
      method: clean(c.method, 300),
      sourceUrl: clean(c.sourceUrl || c.source_url, 400),
      fullTextAvailable, grade,
      awardEvidence: clean(c.awardEvidence || c.award_evidence, 400),
      structure: clean(c.structure, 800),
      wordStats: clean(c.wordStats || c.word_stats, 240),
      visualStats: clean(c.visualStats || c.visual_stats, 240),
      strengths: clean(c.strengths, 800),
      weaknesses: clean(c.weaknesses, 600),
      scopeLimits: clean(c.scopeLimits || c.scope_limits, 500),
      visibility: vis, reviewStatus,
      sanitized: vis === 'public' ? true : c.sanitized === true,
      ownerProject: clean(c.ownerProject || c.owner_project, 200),
      tags,
      createdAt: c.createdAt || now,
      updatedAt: c.updatedAt || now
    };
  }

  function validateCase(c) {
    if (!c.title) throw Error('请填写案例题名');
    if (c.grade === 'S') {
      if (!c.awardEvidence) throw Error('S级案例必须填写高校官方评优或获奖依据，缺少证明请改选 A/B/C 级');
      if (c.fullTextAvailable !== '全文') throw Error('S级案例须为完整可读全文或完整实稿，仅摘要/节选/模板请降至 B 或 C 级');
    }
    if (c.grade === 'A' && c.fullTextAvailable === '模板') throw Error('A级示范案例须含实质正文或完整实稿，空白模板请归为 C 级');
    if (c.visibility === 'public' && !c.sourceUrl) throw Error('公开案例必须填写可核查的原始来源或网址');
    return c;
  }

  function readDB() {
    const d = JSON.parse(localStorage.getItem(KEY) || '{}');
    for (const k of ['projects', 'sources', 'outlines', 'data', 'formats', 'checks', 'reports', 'browserTasks', 'adapters', 'notes', 'kbFiles', 'cases']) {
      d[k] = Array.isArray(d[k]) ? d[k] : [];
    }
    d.cases = d.cases.map(ensureCase);
    return d;
  }

  function writeDB(d) {
    PaperExperience.sync(d,JSON.parse(localStorage.getItem(KEY)||'{}'));
    localStorage.setItem(KEY, JSON.stringify(d));window.savePaperArchive?.('案例编辑');
    try {
      if (typeof channel !== 'undefined') channel.postMessage({ op: 'research-change' });
    } catch {}
    render();
  }

  function matchCases(cases, query = {}) {
    const list = (Array.isArray(cases) ? cases : []).map(ensureCase);
    const profile = inferProfile({ title: query.title || '', type: query.docType || query.type || '', format: query.format || '', requirement: query.requirement || query.instructions || '' }, query.category || '');
    const excluded = { drafts: 0, unsanitizedPrivate: 0, crossCategory: 0, phaseMismatch: 0, unverifiedDelivered: 0 };
    const tokens = String((query.title || '') + ' ' + (query.major || '') + ' ' + (query.requirement || '')).toLowerCase().match(/[a-z0-9]{2,}|[\u4e00-\u9fa5]{2,4}/g) || [];
    const gradeScore = { S: 40, A: 30, B: 20, C: 8 };
    const scored = [];
    for (const c of list) {
      if (c.visibility === 'private') {
        if (c.reviewStatus === 'draft') { excluded.drafts++; continue; }
        if (c.reviewStatus === 'delivered') { excluded.unverifiedDelivered++; continue; }
        const sameOwner = !!(query.project && c.ownerProject && c.ownerProject === query.project);
        if (!sameOwner && c.sanitized !== true) { excluded.unsanitizedPrivate++; continue; }
      }
      if (!profile.allowedCategories.includes(c.category)) { excluded.crossCategory++; continue; }
      if (profile.taskType === '开题答辩PPT' && c.docType !== '开题答辩PPT') { excluded.phaseMismatch++; continue; }
      if (profile.taskType === '毕业答辩PPT' && c.docType !== '毕业答辩PPT') { excluded.phaseMismatch++; continue; }
      if (profile.category === 'report' && ['本科开题报告', '开题报告', '毕业论文', '工科毕业设计', '开题答辩PPT', '毕业答辩PPT'].includes(c.docType)) { excluded.crossCategory++; continue; }
      let score = gradeScore[c.grade] ?? 10;
      if (c.docType === profile.taskType) score += 25;
      else if (profile.matchDocTypes.includes(c.docType)) score += 12;
      if (query.major && c.major && (c.major.includes(query.major) || query.major.includes(c.major))) score += 16;
      if (query.degree && c.degree && c.degree === query.degree) score += 8;
      if (c.fullTextAvailable === '全文') score += 10;
      if (c.visibility === 'private' && query.project && c.ownerProject === query.project) score += 6;
      const hay = [c.title, c.topic, c.method, c.major, c.school, (c.tags || []).join(' ')].join(' ').toLowerCase();
      let hit = 0;
      for (const tk of new Set(tokens)) if (hay.includes(tk)) hit++;
      score += Math.min(18, hit * 4);
      scored.push({ ...c, _score: score });
    }
    scored.sort((x, y) => y._score - x._score || (gradeScore[y.grade] - gradeScore[x.grade]));
    return { profile, matched: scored.slice(0, query.limit || 5), excluded };
  }

  function matchForProject(p) {
    if (!p || p.id === 'new') return { profile: inferProfile({}, 'thesis'), matched: [], excluded: {} };
    const d = readDB();
    return matchCases(d.cases, {
      title: p.title,
      category: p.category,
      major: p.discipline,
      degree: p.degree,
      requirement: p.instructions,
      project: p.title,
      limit: 4
    });
  }

  function promoteProject(p, opts = {}) {
    if (!p || !p.title) throw Error('请先选择已保存的项目');
    const status = clean(opts.reviewStatus, 30);
    if (!['delivered', 'passed', 'advisor_approved'].includes(status)) {
      throw Error('普通初稿不可沉淀为历史案例，请确认状态为「已交付」「已通过」或「导师认可」');
    }
    const sanitized = opts.sanitized === true;
    const grade = clean(opts.grade, 4).toUpperCase() || (status === 'advisor_approved' ? 'A' : 'B');
    const profile = inferProfile({ title: p.title, type: opts.docType || '', requirement: p.instructions || '' }, p.category);
    const rec = validateCase(ensureCase({
      id: crypto.randomUUID(),
      title: clean(opts.title, 200) || p.title,
      category: p.category,
      docType: clean(opts.docType, 40) || profile.taskType,
      school: clean(opts.school, 120) || '自有历史作品',
      major: clean(opts.major, 120) || p.discipline || '通用',
      degree: clean(opts.degree, 40) || p.degree || '本科',
      year: clean(opts.year, 16) || String(new Date().getFullYear()),
      topic: clean(opts.topic, 200) || p.title,
      method: clean(opts.method, 300) || p.methods || '',
      sourceUrl: clean(opts.sourceUrl, 300) || ('项目归档：' + p.title),
      fullTextAvailable: '全文',
      grade,
      awardEvidence: clean(opts.awardEvidence, 400),
      structure: clean(opts.structure, 800),
      wordStats: clean(opts.wordStats, 240) || (p.words ? ('目标/成稿约 ' + p.words + ' 字') : ''),
      visualStats: clean(opts.visualStats, 240),
      strengths: clean(opts.strengths, 800),
      weaknesses: clean(opts.weaknesses, 600),
      scopeLimits: clean(opts.scopeLimits, 500) || (sanitized ? '已脱敏，可供同分类项目借鉴结构与写法' : '未脱敏，仅限原项目内部回顾，禁止跨项目复用'),
      visibility: 'private',
      reviewStatus: status,
      sanitized,
      ownerProject: p.title,
      tags: [CATEGORIES.find(x => x.key === p.category)?.label || '', REVIEW_STATUSES.find(x => x.key === status)?.label || '']
    }));
    const d = readDB();
    d.cases.unshift(rec);
    writeDB(d);
    return rec;
  }

  function mk(parent, tag, text, cls) {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    parent.append(n);
    return n;
  }

  function $(id) { return document.getElementById(id); }

  function catLabel(key) {
    return CATEGORIES.find(x => x.key === key)?.label || key;
  }

  function statusLabel(key) {
    return REVIEW_STATUSES.find(x => x.key === key)?.label || key;
  }

  function renderMatrix() {
    const box = $('casesMatrixBody');
    if (!box) return;
    box.replaceChildren();
    const pills = mk(box, 'div', '', 'case-pillars');
    for (const cap of CORE_CAPABILITIES) mk(pills, 'span', cap, 'case-pillar-chip');
    const tbl = mk(box, 'table', '', 'case-matrix-tbl');
    const thead = mk(tbl, 'thead', '');
    const hr = mk(thead, 'tr', '');
    for (const h of ['制作任务', '所属隔离分区', '优先参考材料']) mk(hr, 'th', h);
    const tbody = mk(tbl, 'tbody', '');
    for (const row of TASK_MATRIX) {
      const tr = mk(tbody, 'tr', '');
      mk(tr, 'td', row.taskType);
      mk(tr, 'td', catLabel(row.category));
      mk(tr, 'td', row.refs);
    }
  }

  function openForm(existing = null) {
    const wrap = $('caseFormWrap');
    if (!wrap) return;
    wrap.hidden = false;
    state.editingId = existing ? existing.id : '';
    $('caseFormTitle').textContent = existing ? '编辑案例拆解' : '录入真实优秀案例';
    $('cfTitle').value = existing?.title || '';
    const defaults = {thesis:'毕业论文',report:'课程作业',proposal:'本科开题报告',journal:'期刊论文',competition:'竞赛汇报'};
    const type = existing?.docType || (state.docType==='all' ? defaults[state.category] || '毕业论文' : state.docType);
    if (![...$('cfDocType').options].some(o=>o.value===type)) $('cfDocType').add(new Option(type,type));
    $('cfDocType').value = type;
    $('cfCategory').value = existing?.category || inferProfile({type}).category;
    $('cfCategory').onchange = () => { $('cfDocType').value=defaults[$('cfCategory').value]; };
    $('cfDocType').onchange = () => { $('cfCategory').value=inferProfile({type:$('cfDocType').value}).category; };
    $('cfGrade').value = existing?.grade || 'A';
    $('cfFullText').value = existing?.fullTextAvailable || '全文';
    $('cfSchool').value = existing?.school || '';
    $('cfMajor').value = existing?.major || '';
    $('cfDegree').value = existing?.degree || '本科';
    $('cfYear').value = existing?.year || String(new Date().getFullYear());
    $('cfTopic').value = existing?.topic || '';
    $('cfMethod').value = existing?.method || '';
    $('cfSourceUrl').value = existing?.sourceUrl || '';
    $('cfAward').value = existing?.awardEvidence || '';
    $('cfStructure').value = existing?.structure || '';
    $('cfWordStats').value = existing?.wordStats || '';
    $('cfVisualStats').value = existing?.visualStats || '';
    $('cfStrengths').value = existing?.strengths || '';
    $('cfWeaknesses').value = existing?.weaknesses || '';
    $('cfLimits').value = existing?.scopeLimits || '';
    $('cfVisibility').value = existing?.visibility || 'public';
    $('cfReviewStatus').value = existing?.visibility==='private' ? existing.reviewStatus : 'draft';
    $('cfSanitized').checked = existing?.visibility==='private' && existing.sanitized === true;
    $('cfOwnerProject').value = existing?.ownerProject || '';
    $('cfErr').textContent = '';
    syncFormVisibility();
    wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function syncFormVisibility() {
    const isPriv = $('cfVisibility')?.value === 'private';
    const privRow = $('cfPrivateRow');
    if (privRow) privRow.hidden = !isPriv;
    const isS = $('cfGrade')?.value === 'S';
    const awardInput = $('cfAward');
    if (awardInput) awardInput.placeholder = isS ? '必填：官方评优/获奖公示链接、奖项名称及届次' : '选填：若为院校示范或教师推荐可注明来源';
  }

  function clearFilters(){
    for(const [field,id] of Object.entries({category:'casesCatFilter',docType:'casesDocFilter',grade:'casesGradeFilter',visibility:'casesVisFilter',query:'casesSearch'})){
      $(id).value=state[field]=field==='query'?'':'all';
    }
  }

  function render() {
    const listBox = $('casesList');
    if (!listBox) return;
    const d = readDB();
    const all = d.cases;
    const pubCount = all.filter(c => c.visibility === 'public').length;
    const privCount = all.filter(c => c.visibility === 'private').length;
    const topCount = all.filter(c => c.grade === 'S' || c.grade === 'A').length;
    if ($('casesStats')) {
      $('casesStats').textContent = '共 ' + all.length + ' 份案例 · 公开 ' + pubCount + ' 份 · 我的历史 ' + privCount + ' 份 · S/A 级 ' + topCount + ' 份';
    }

    const q = state.query.trim().toLowerCase();
    let items = all.slice();
    if (state.category !== 'all') items = items.filter(c => c.category === state.category);
    if (state.docType !== 'all') items = items.filter(c => c.docType === state.docType);
    if (state.grade !== 'all') items = items.filter(c => c.grade === state.grade);
    if (state.visibility !== 'all') items = items.filter(c => c.visibility === state.visibility);
    if (q) items = items.filter(c => [c.title, c.school, c.major, c.topic, c.method, c.docType, c.strengths, c.structure, c.awardEvidence].join(' ').toLowerCase().includes(q));
    const rank = { S: 0, A: 1, B: 2, C: 3 };
    items.sort((a, b) => (rank[a.grade] ?? 9) - (rank[b.grade] ?? 9) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

    listBox.replaceChildren();
    if (!items.length) {
      const empty = mk(listBox, 'div', '', 'case-empty');
      mk(empty,'div','', 'folio-art').setAttribute('aria-hidden','true');
      mk(empty, 'strong', all.length ? '没有符合条件的案例' : '从第一份范文开始');
      mk(empty, 'p', all.length ? '可切换项目分类、文种或清空关键词查看全部案例。' : '录入范文的来源、章节结构和可借鉴的写法。创建项目后，可按专业和文种查找相关案例。');
      const action=mk(empty,'button',all.length?'清除筛选':'录入第一份案例','case-action');
      action.onclick=()=>{if(all.length){clearFilters();render();}else openForm();};
      return;
    }

    for (const c of items) {
      const card = mk(listBox, 'article', '', 'case-card');
      const head = mk(card, 'div', '', 'case-card-head');
      const badges = mk(head, 'div', '', 'case-badges');
      mk(badges, 'span', c.grade + '级', 'case-grade grade-' + c.grade.toLowerCase());
      mk(badges, 'span', c.docType, 'case-pill');
      mk(badges, 'span', catLabel(c.category), 'case-pill scope');
      mk(badges, 'span', c.fullTextAvailable, 'case-pill');
      if (c.visibility === 'private') {
        const privText = '自有历史 · ' + statusLabel(c.reviewStatus) + (c.sanitized ? ' · 已脱敏' : ' · 仅原项目隔离');
        mk(badges, 'span', privText, 'case-pill ' + (c.reviewStatus === 'draft' || !c.sanitized ? 'warn' : 'priv'));
      } else {
        mk(badges, 'span', '公开范文', 'case-pill pub');
      }
      const acts = mk(head, 'div', '', 'case-card-acts');
      const editBtn = mk(acts, 'button', '编辑', 'case-link-btn');
      editBtn.type = 'button';
      editBtn.onclick = () => openForm(c);
      const delBtn = mk(acts, 'button', '删除', 'case-link-btn danger');
      delBtn.type = 'button';
      delBtn.onclick = () => {
        if (!confirm('确认删除案例「' + c.title + '」？')) return;
        const fresh = readDB();
        fresh.cases = fresh.cases.filter(x => x.id !== c.id);
        writeDB(fresh);
      };

      mk(card, 'h3', c.title, 'case-title');
      const metaParts = [c.school, c.major, c.degree, c.year ? (c.year + '年') : '', c.method ? ('方法：' + c.method) : ''].filter(Boolean);
      if (metaParts.length) mk(card, 'div', metaParts.join(' · '), 'case-meta');
      if (c.awardEvidence) mk(card, 'div', '评优/推荐依据：' + c.awardEvidence, 'case-award');
      if (c.sourceUrl) mk(card, 'div', '来源：' + c.sourceUrl, 'case-source');

      const grid = mk(card, 'div', '', 'case-deconstruct');
      const rows = [
        ['章节/页面结构', c.structure],
        ['字数/页数分布', c.wordStats],
        ['图表数量与类型', c.visualStats],
        ['值得借鉴的写法', c.strengths],
        ['存在的问题', c.weaknesses],
        ['适用场景与限制', c.scopeLimits]
      ].filter(([, v]) => v);
      for (const [k, v] of rows) {
        const cell = mk(grid, 'div', '', 'case-kv');
        mk(cell, 'b', k);
        mk(cell, 'span', v);
      }
    }
  }

  function init() {
    if (!$('casesPane')) return;
    const ribbon = $('casesWorkflowRibbon');
    if (ribbon) {
      ribbon.replaceChildren();
      for (const step of WORKFLOW_STEPS){
        const chip=mk(ribbon,'span','','case-step-chip');
        mk(chip,'b',step.slice(0,2)); mk(chip,'span',step.slice(3));
      }
    }
    const docFilter = $('casesDocFilter');
    if (docFilter) {
      for (const type of [...TASK_MATRIX.map(row=>row.taskType),'期刊论文','竞赛汇报']) docFilter.add(new Option(type,type));
    }
    const cfDocType = $('cfDocType');
    if (cfDocType) {
      for (const row of TASK_MATRIX) cfDocType.add(new Option(row.taskType, row.taskType));
      cfDocType.add(new Option('期刊论文', '期刊论文'));
      cfDocType.add(new Option('竞赛汇报', '竞赛汇报'));
    }
    renderMatrix();

    $('casesCatFilter')?.addEventListener('change', e => { state.category = e.target.value; render(); });
    $('casesDocFilter')?.addEventListener('change', e => { state.docType = e.target.value; render(); });
    $('casesGradeFilter')?.addEventListener('change', e => { state.grade = e.target.value; render(); });
    $('casesVisFilter')?.addEventListener('change', e => { state.visibility = e.target.value; render(); });
    $('casesSearch')?.addEventListener('input', e => { state.query = e.target.value; render(); });
    $('addCaseBtn')?.addEventListener('click', () => openForm(null));
    $('cancelCaseBtn')?.addEventListener('click', () => { $('caseFormWrap').hidden = true; state.editingId = ''; });
    $('cfVisibility')?.addEventListener('change', syncFormVisibility);
    $('cfGrade')?.addEventListener('change', syncFormVisibility);

    $('caseForm')?.addEventListener('submit', e => {
      e.preventDefault();
      try {
        const rec = validateCase(ensureCase({
          ...readDB().cases.find(c=>c.id===state.editingId),
          id: state.editingId || crypto.randomUUID(),
          title: $('cfTitle').value,
          category: $('cfCategory').value,
          docType: $('cfDocType').value,
          grade: $('cfGrade').value,
          fullTextAvailable: $('cfFullText').value,
          school: $('cfSchool').value,
          major: $('cfMajor').value,
          degree: $('cfDegree').value,
          year: $('cfYear').value,
          topic: $('cfTopic').value,
          method: $('cfMethod').value,
          sourceUrl: $('cfSourceUrl').value,
          awardEvidence: $('cfAward').value,
          structure: $('cfStructure').value,
          wordStats: $('cfWordStats').value,
          visualStats: $('cfVisualStats').value,
          strengths: $('cfStrengths').value,
          weaknesses: $('cfWeaknesses').value,
          scopeLimits: $('cfLimits').value,
          visibility: $('cfVisibility').value,
          reviewStatus: $('cfVisibility').value === 'private' ? $('cfReviewStatus').value : 'passed',
          sanitized: $('cfVisibility').value === 'private' ? $('cfSanitized').checked : true,
          ownerProject: $('cfVisibility').value === 'private' ? $('cfOwnerProject').value : ''
        }));
        const d = readDB();
        if (state.editingId) {
          const idx = d.cases.findIndex(x => x.id === state.editingId);
          if (idx >= 0) d.cases[idx] = { ...d.cases[idx], ...rec, updatedAt: new Date().toISOString() };
          else throw Error('该案例已删除，请关闭后重新录入。');
        } else {
          d.cases.unshift(rec);
        }
        writeDB(d);
        $('caseFormWrap').hidden = true;
        state.editingId = '';
        $('cfErr').textContent = '';
      } catch (err) {
        $('cfErr').textContent = err.message;
      }
    });

    window.addEventListener('storage', e => { if (e.key === KEY) render(); });
    if (typeof channel !== 'undefined') {
      channel.addEventListener('message', e => { if (e.data?.op === 'research-change') render(); });
    }
    render();
  }

  function openWithFilter(category = 'all') {
    clearFilters();
    state.category = category || 'all';
    if ($('casesCatFilter')) $('casesCatFilter').value = state.category;
    render();
    $('casesTab')?.click();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return {
    GRADES, REVIEW_STATUSES, CATEGORIES, TASK_MATRIX, WORKFLOW_STEPS, CORE_CAPABILITIES,
    ensureCase, validateCase, inferProfile, matchCases, matchForProject, promoteProject, openWithFilter, render
  };
})();
