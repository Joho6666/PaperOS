// Shared PaperOS Two-Dimensional File Taxonomy
// Dimension 1: Project Scope (strictly isolates 作业/报告 from 毕业论文, 开题申报, 期刊论文, 竞赛汇报)
// Dimension 2: File Purpose Category (格式模板 / 作业与实训报告 / 开题报告 / 交付成品 / 查重AIGC报告 / etc.)
window.paperFiles = (() => {
  const SCOPES = [
    { key: 'thesis', label: '毕业论文 / 学位论文', short: '毕业论文' },
    { key: 'report', label: '作业 / 实训 / 调研报告', short: '作业报告' },
    { key: 'proposal', label: '开题 / 申报书 / 计划书', short: '开题申报' },
    { key: 'journal', label: '期刊 / 会议论文', short: '期刊论文' },
    { key: 'competition', label: '竞赛 / 路演 / 汇报', short: '竞赛汇报' },
    { key: 'general', label: '通用模板与规范', short: '通用' }
  ];
  const SCOPE_KEYS = SCOPES.map(s => s.key);

  const CATEGORIES = [
    { key: '格式模板', hint: '学校排版原表、格式规范、封面页眉样式' },
    { key: '作业 / 实训报告', hint: '课程作业、实训报告、调研/实习/实验报告与实训日志' },
    { key: '开题报告', hint: '开题报告、开题申请书、开题答辩材料' },
    { key: '任务书', hint: '学校任务书' }, { key: '计划书', hint: '研究计划书' }, { key: '参考文献', hint: '书目及题录' },
    { key: '任务书 / 计划书', hint: '毕业设计任务书、研究计划书、项目申报书' },
    { key: '参考范文', hint: '相近学位论文、往届优秀范文、结构对标稿' },
    { key: '参考文献原文', hint: '期刊论文 PDF、中英文参考文献全文' },
    { key: '初稿 / 修订稿', hint: '正文初稿、修改稿、阶段过程稿' },
    { key: '交付成品', hint: '已通过验收的定稿 DOCX/PDF/ZIP 及自动归档成果' },
    { key: '数据与图表', hint: '原始数据表、Excel/CSV、调研数据、统计与矢量图表' },
    { key: '查重 / AIGC 报告', hint: '知网/维普/PaperPass 查重报告、AIGC 报告与核验记录' },
    { key: '导师批注', hint: '导师修改意见、审稿批注、指导与复核记录' },
    { key: '答辩 / 汇报材料', hint: '答辩 PPT、汇报演示、逐页讲稿与问答清单' },
    { key: '其他资料', hint: '其他补充参考材料' }
  ];
  const KEYS = CATEGORIES.map(c => c.key);

  const CORE_BY_SCOPE = {
    thesis: ['格式模板', '任务书', '计划书', '开题报告', '参考文献', '初稿 / 修订稿', '答辩 / 汇报材料', '参考范文', '参考文献原文', '查重 / AIGC 报告', '交付成品'],
    report: ['格式模板', '作业 / 实训报告', '数据与图表', '查重 / AIGC 报告', '交付成品'],
    proposal: ['格式模板', '任务书 / 计划书', '参考范文', '开题报告', '参考文献原文', '交付成品'],
    journal: ['格式模板', '参考文献原文', '数据与图表', '初稿 / 修订稿', '查重 / AIGC 报告', '交付成品'],
    competition: ['格式模板', '数据与图表', '任务书 / 计划书', '答辩 / 汇报材料', '交付成品'],
    general: ['格式模板', '参考范文', '数据与图表', '交付成品']
  };

  const LEGACY_MAP = {
    '任务书与规范': '任务书 / 计划书',
    '参考论文': '参考范文',
    '历次稿件': '初稿 / 修订稿',
    '答辩材料': '答辩 / 汇报材料'
  };

  function normalize(cat) {
    if (!cat) return '其他资料';
    const mapped = LEGACY_MAP[cat] || cat;
    return KEYS.includes(mapped) ? mapped : '其他资料';
  }

  function normalizeScope(scope, fallback = 'general') {
    const s = String(scope || '').trim().toLowerCase();
    if (SCOPE_KEYS.includes(s)) return s;
    const hit = SCOPES.find(x => x.label === scope || x.short === scope);
    return hit ? hit.key : (SCOPE_KEYS.includes(fallback) ? fallback : 'general');
  }

  function scopeLabel(scope) {
    const hit = SCOPES.find(x => x.key === normalizeScope(scope));
    return hit ? hit.short : '通用';
  }

  function scopeFullLabel(scope) {
    const hit = SCOPES.find(x => x.key === normalizeScope(scope));
    return hit ? hit.label : '通用模板与规范';
  }

  function classifyScope(name = '', hint = '') {
    const text = (String(name || '') + ' ' + String(hint || '')).trim();
    if (/实训|作业|课程论文|课程报告|调研报告|实习报告|实验报告|考察报告|社会实践|结课|日志/.test(text) && !/毕业论文|学位论文|硕士|博士/.test(text)) return 'report';
    if (/开题|任务书|申报书|立项/.test(text) && !/竞赛|挑战杯|创业/.test(text)) return 'proposal';
    if (/期刊|会议论文|投稿|SCI|CSSCI|核心期刊/.test(text)) return 'journal';
 if(/毕业答辩|毕业设计答辩|毕业论文答辩|学位答辩|学位论文答辩|毕设答辩/.test(text))return 'thesis';
    if (/竞赛|挑战杯|互联网\+|创新大赛|路演|汇报PPT|答辩PPT/.test(text)) return 'competition';
    if (/毕业论文|毕业设计|学位论文|硕士论文|博士论文|本科论文|毕设/.test(text)) return 'thesis';
    if (/报告/.test(text) && !/查重|检测|开题|毕业/.test(text)) return 'report';
    return 'general';
  }

  function classify(name = '', scopeHint = '') {
    const raw = String(name || ''), low = raw.toLowerCase();
    const scope = scopeHint && SCOPE_KEYS.includes(scopeHint) ? scopeHint : classifyScope(raw, scopeHint);
    if (/\.(bib|ris)$/i.test(low)) return { category: 'Zotero 题录', scope, isBib: true };
    if (/\.json$/i.test(low) && /zotero|csl|ref|bib|文献|题录/i.test(low)) return { category: 'Zotero 题录', scope, isBib: true };
    if (/查重|aigc|paperpass|知网检测|维普检测|检测报告|相似|原创度|核验说明|结构验收|本地比对|外部检测|排版复核/i.test(raw)) return { category: '查重 / AIGC 报告', scope, isBib: false };
    if (/模板|格式|排版|规范|样式|封面|附件\d|template/i.test(raw) && !/修订版|定稿|终稿|交付/.test(raw)) return { category: '格式模板', scope, isBib: false };
    if (/任务书/i.test(raw)&&!/[.]zip$/i.test(raw)) return { category: '任务书', scope, isBib: false };
    if (/计划书/i.test(raw)&&!/[.]zip$/i.test(raw)) return { category: '计划书', scope, isBib: false };
    if (/答辩|讲稿|路演|汇报|\.pptx?$/i.test(raw)&&!/[.]zip$/i.test(raw)) return { category: '答辩 / 汇报材料', scope, isBib: false };
    if (/参考文献|文献清单|题录|\.(bib|ris)$/i.test(raw)&&!/[.]zip$/i.test(raw)) return { category: '参考文献', scope, isBib: false };
    if (/开题/i.test(raw)&&!/[.]zip$/i.test(raw)) return { category: '开题报告', scope, isBib: false };
    if (/交付|定稿|终稿|修订包|成品|归档|\.zip$/i.test(raw)) return { category: '交付成品', scope, isBib: false };
    if (/开题/i.test(raw)) return { category: '开题报告', scope: scope === 'general' ? 'proposal' : scope, isBib: false };
    if (/实训|作业|调研报告|实习报告|实验报告|课程报告|日志/i.test(raw)) return { category: '作业 / 实训报告', scope: scope === 'general' ? 'report' : scope, isBib: false };
    if (/任务书|计划书|申报书|立项|课题表/i.test(raw)) return { category: '任务书 / 计划书', scope, isBib: false };
    if (/范文|样文|样例|对标|对照|参考论文|学位论文|硕士论文|本科论文|博士论文|exemplar/i.test(raw)) return { category: '参考范文', scope, isBib: false };
    if (/导师|批注|修改意见|审稿|指导记录|复核记录|反馈/i.test(raw)) return { category: '导师批注', scope, isBib: false };
    if (/答辩|讲稿|路演|汇报/i.test(raw) || /\.(ppt|pptx)$/i.test(low)) return { category: '答辩 / 汇报材料', scope, isBib: false };
    if (/初稿|修改稿|修订稿|修订版|正文|全文|draft|manuscript/i.test(raw)) return { category: '初稿 / 修订稿', scope, isBib: false };
    if (/\.(xlsx|xls|csv|tsv|svg|png|jpe?g)$/i.test(low) || /数据|台账|预算|样本|问卷|统计|图表|预览/i.test(raw)) return { category: '数据与图表', scope, isBib: false };
    if (/\.(pdf|doc|docx)$/i.test(low)) {
      if (scope === 'report') return { category: '作业 / 实训报告', scope, isBib: false };
      return { category: '参考文献原文', scope, isBib: false };
    }
    return { category: '其他资料', scope, isBib: false };
  }

  function coreCategoriesFor(scope = 'thesis') {
    const keys = CORE_BY_SCOPE[normalizeScope(scope, 'thesis')] || CORE_BY_SCOPE.thesis;
    return keys.map(k => CATEGORIES.find(c => c.key === k)).filter(Boolean);
  }

  function groupOrder(items, getCat) {
    const buckets = new Map();
    for (const k of KEYS) buckets.set(k, []);
    for (const item of items) {
      const k = normalize(getCat(item));
      buckets.get(k).push(item);
    }
    return KEYS.map(k => ({ category: k, items: buckets.get(k) })).filter(g => g.items.length > 0);
  }

  function groupByScope(items, getScope) {
    const buckets = new Map();
    for (const s of SCOPES) buckets.set(s.key, []);
    for (const item of items) {
      const k = normalizeScope(getScope(item), 'general');
      buckets.get(k).push(item);
    }
    return SCOPES.map(s => ({ ...s, items: buckets.get(s.key) })).filter(g => g.items.length > 0);
  }

  return {
    SCOPES, SCOPE_KEYS, CATEGORIES, KEYS,
    normalize, normalizeScope, scopeLabel, scopeFullLabel,
    classifyScope, classify, coreCategoriesFor, groupOrder, groupByScope
  };
})();
