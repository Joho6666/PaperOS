// Shared PaperOS Thesis File Classification System
// Unified across Batch Writing, Local Shelf, New Project Intake, Project Knowledge Base, and AI Manifest.
window.paperFiles = (() => {
  const CATEGORIES = [
    { key: '格式模板', hint: '学校排版模板、格式规范、封面页眉样式', core: true },
    { key: '开题报告', hint: '开题报告、开题申请书、开题答辩材料', core: true },
    { key: '任务书 / 计划书', hint: '毕业设计任务书、研究计划书、项目申报书', core: true },
    { key: '参考范文', hint: '相近学位论文、优秀范文、结构对标稿', core: true },
    { key: '参考文献原文', hint: '期刊论文 PDF、中英文参考文献全文', core: true },
    { key: '初稿 / 修订稿', hint: '论文初稿、修改稿、终稿正文', core: false },
    { key: '数据与图表', hint: '原始数据表、Excel/CSV、统计与实验图表', core: false },
    { key: '导师批注', hint: '导师修改意见、审稿批注、指导记录', core: false },
    { key: '答辩材料', hint: '答辩 PPT、逐页讲稿、问答清单', core: false },
    { key: '其他资料', hint: '其他补充参考材料', core: false }
  ];
  const KEYS = CATEGORIES.map(c => c.key);
  const LEGACY_MAP = {
    '任务书与规范': '任务书 / 计划书',
    '参考论文': '参考范文',
    '历次稿件': '初稿 / 修订稿'
  };

  function normalize(cat) {
    if (!cat) return '其他资料';
    const mapped = LEGACY_MAP[cat] || cat;
    return KEYS.includes(mapped) ? mapped : '其他资料';
  }

  function classify(name = '') {
    const raw = String(name || ''), low = raw.toLowerCase();
    if (/\.(bib|ris)$/i.test(low)) return { category: 'Zotero 题录', isBib: true };
    if (/\.json$/i.test(low) && /zotero|csl|ref|bib|文献|题录/i.test(low)) return { category: 'Zotero 题录', isBib: true };
    if (/模板|格式|排版|规范|样式|封面|template/i.test(raw)) return { category: '格式模板', isBib: false };
    if (/开题/i.test(raw)) return { category: '开题报告', isBib: false };
    if (/任务书|计划书|申报书|立项|课题表/i.test(raw)) return { category: '任务书 / 计划书', isBib: false };
    if (/范文|样文|样例|对标|参考论文|学位论文|硕士论文|本科论文|博士论文|exemplar/i.test(raw)) return { category: '参考范文', isBib: false };
    if (/导师|批注|修改意见|审稿|指导记录|反馈/i.test(raw)) return { category: '导师批注', isBib: false };
    if (/答辩|讲稿|路演|汇报/i.test(raw) || /\.(ppt|pptx)$/i.test(low)) return { category: '答辩材料', isBib: false };
    if (/初稿|定稿|修改稿|修订稿|终稿|正文|全文|draft|manuscript/i.test(raw)) return { category: '初稿 / 修订稿', isBib: false };
    if (/\.(xlsx|xls|csv|tsv)$/i.test(low) || /数据|台账|样本|问卷|统计|图表/i.test(raw)) return { category: '数据与图表', isBib: false };
    if (/\.(pdf|doc|docx)$/i.test(low)) return { category: '参考文献原文', isBib: false };
    return { category: '其他资料', isBib: false };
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

  return { CATEGORIES, KEYS, normalize, classify, groupOrder };
})();
