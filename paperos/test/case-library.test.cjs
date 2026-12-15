const fs = require('fs');
const path = require('path');
const assert = require('assert');
const crypto = require('crypto');

const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const store = {};
const localStorage = {
  getItem: k => (Object.hasOwn(store, k) ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; }
};
class BroadcastChannel { constructor() {} postMessage() {} addEventListener() {} }
const replies = [];
const cindy = {
  onHostMessage() {},
  send: async m => { replies.push(m); },
  tasks: { capabilities: async () => ({ operations: [] }) }
};

const fn = new Function('localStorage', 'BroadcastChannel', 'cindy', 'crypto', 'setInterval', 'navigator', 'indexedDB', 'fetch',
  src + '\nreturn { runResearch, plan, withProject, manageProduction, read, write, matchExemplarCases, inferTaskCaseProfile };'
);
const api = fn(localStorage, BroadcastChannel, cindy, crypto, () => 0, {}, {}, async () => ({ ok: false }));

async function callTool(tool, args = {}) {
  replies.length = 0;
  await api.runResearch({ tool, args, callId: 'c-' + Math.random() });
  assert.strictEqual(replies.length, 1);
  return replies[0];
}

(async () => {
  // 1. Matrix & 7-pillar workflow
  const mat = await callTool('exemplar_library', { action: 'matrix' });
  assert.strictEqual(mat.ok, true);
  assert.strictEqual(mat.result.coreCapabilities.length, 7);
  assert.strictEqual(mat.result.workflowSteps.length, 7);
  assert.strictEqual(mat.result.taskMatrix.length, 9);

  // 2. S-grade & A-grade integrity gates
  const badS = await callTool('exemplar_library', {
    action: 'add', title: '无依据S级', category: 'proposal', doc_type: '开题答辩PPT',
    grade: 'S', full_text_available: '全文', source_url: 'https://example.edu.cn/a'
  });
  assert.strictEqual(badS.ok, false);
  assert(badS.error.includes('评优或获奖依据'));

  const badA = await callTool('exemplar_library', {
    action: 'add', title: '模板冒充A级', category: 'proposal', doc_type: '开题答辩PPT',
    grade: 'A', full_text_available: '模板', source_url: 'https://example.edu.cn/b'
  });
  assert.strictEqual(badA.ok, false);

  // 3. Seed cases across proposal / thesis / report + private draft & unsanitized private
  assert.strictEqual((await callTool('exemplar_library', {
    action: 'add', title: '基于STM32的温室监控开题答辩实稿', category: 'proposal', doc_type: '开题答辩PPT',
    grade: 'S', full_text_available: '全文', school: '示范高校', major: '电子信息工程', degree: '本科', year: '2025',
    source_url: 'https://example.edu.cn/p1', award_evidence: '2025届校级优秀开题答辩公示',
    structure: '7页将来时计划结构', strengths: '明确未制作样机', scope_limits: '仅借鉴结构'
  })).ok, true);

  assert.strictEqual((await callTool('exemplar_library', {
    action: 'add', title: '基于STM32的智能灌溉毕业答辩实稿', category: 'thesis', doc_type: '毕业答辩PPT',
    grade: 'A', full_text_available: '全文', school: '示范高校', major: '电子信息工程', degree: '本科', year: '2025',
    source_url: 'https://example.edu.cn/f1', structure: '12页毕业成果结构', strengths: '实测曲线完整', scope_limits: '仅限毕业答辩'
  })).ok, true);

  assert.strictEqual((await callTool('exemplar_library', {
    action: 'add', title: '广西会展劳动力调研实训报告', category: 'report', doc_type: '实训报告',
    grade: 'S', full_text_available: '全文', school: '示范商学院', major: '旅游管理', degree: '本科', year: '2025',
    source_url: 'https://example.edu.cn/r1', award_evidence: '2025年优秀实训报告一等奖',
    structure: '任务→调研样本→数据统计→日志', strengths: '数据口径清晰', scope_limits: '仅限实训报告'
  })).ok, true);

  assert.strictEqual((await callTool('exemplar_library', {
    action: 'add', title: '未完成随手初稿', category: 'proposal', doc_type: '开题答辩PPT',
    grade: 'B', full_text_available: '全文', visibility: 'private', review_status: 'draft', sanitized: true,
    owner_project: '基于STM32的智能鞋柜控制系统设计'
  })).ok, true);

  assert.strictEqual((await callTool('exemplar_library', {
    action: 'add', title: '他人未脱敏私稿', category: 'proposal', doc_type: '开题答辩PPT',
    grade: 'A', full_text_available: '全文', visibility: 'private', review_status: 'advisor_approved', sanitized: false,
    owner_project: '他人项目'
  })).ok, true);

  // 4. Verify STM32 proposal vs Guilin report isolation
  assert.strictEqual((await callTool('create_project', {
    title: '基于STM32的智能鞋柜控制系统设计', category: 'proposal', discipline: '电子信息工程', degree: '本科'
  })).ok, true);
  assert.strictEqual((await callTool('create_project', {
    title: '桂林东博会旅游展区劳动力市场调研实训报告', category: 'report', discipline: '旅游管理', degree: '本科'
  })).ok, true);

  const stm = await callTool('exemplar_library', {
    action: 'match', project: '基于STM32的智能鞋柜控制系统设计', doc_type: '开题答辩PPT', format: 'PPT'
  });
  assert.strictEqual(stm.result.matched.length, 1);
  assert.strictEqual(stm.result.matched[0].title, '基于STM32的温室监控开题答辩实稿');
  assert.strictEqual(stm.result.excluded.drafts, 1);
  assert.strictEqual(stm.result.excluded.unsanitizedPrivate, 1);

  const rep = await callTool('exemplar_library', {
    action: 'match', project: '桂林东博会旅游展区劳动力市场调研实训报告', doc_type: '实训报告', format: 'Word'
  });
  assert.strictEqual(rep.result.matched.length, 1);
  assert.strictEqual(rep.result.matched[0].category, 'report');

  // 5. Verify PPT phase & 3 edit modes + zero subtasks
  const pptPlan = api.plan({
    project: '基于STM32的智能鞋柜控制系统设计',
    lines: '基于STM32的智能鞋柜控制系统设计 | 开题答辩PPT | PPT | 7页，去 AI 味'
  });
  assert.deepStrictEqual(pptPlan.jobs[0].ppt_review, { phase: 'proposal', edit: 'polish' });
  assert.strictEqual(pptPlan.jobs[0].slide_count, 7);
  assert.strictEqual(pptPlan.jobs[0].matched_cases.length, 1);
  assert(pptPlan.text.includes('案例驱动七步工作流'));

  // 6. Verify PaperOS3 (3.3.2) runtime tools remain intact
  assert(globalThis.PaperOS3 && globalThis.PaperOS3.hasTool('refine_document'), 'PaperOS 3.3 runtime tools must stay loaded');

  console.log('case-library.test.cjs OK');
})();

for(const [type,category] of [['期刊论文','journal'],['竞赛汇报','competition']]) assert.equal(api.inferTaskCaseProfile({type}).category,category);
assert.equal(api.inferTaskCaseProfile({},'','thesis').category,'thesis');
