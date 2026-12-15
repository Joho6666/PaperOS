#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const core = require('../paperos-core.js');
const docx = require('../docx-tools.js');
const audit = require('../paperos-audit.js');
const office = require('../paperos-office.js');
const base = __dirname;
const dataset = JSON.parse(fs.readFileSync(path.join(base, 'dataset.json'), 'utf8'));
const results = [];
function record(id, name, ok, detail) { results.push({ id, name, passed: !!ok, detail: detail || '' }); }
function bufferOf(file) { const b = fs.readFileSync(file); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }

for (const c of dataset.cases) {
  try {
    if (c.id === 'formula_and_citation_protection') {
      const r = core.autoRevise(c.input, { protect: true });
      const integrity = core.verifyProtectedIntegrity(c.input, r.revised);
      const ok = integrity.ok && c.expect.preserve.every(x => r.revised.includes(x)) && c.expect.reject.every(x => !r.revised.includes(x));
      record(c.id, '公式、引文、数字与模板化表达处理', ok, r.revised);
    } else if (c.id === 'similarity_requires_retry') {
      const e = core.evaluateRewrite(c.input, c.input);
      record(c.id, '完全相同的改写触发重试', e.needsRetry === c.expect.needsRetry, 'similarity=' + e.similarity);
    } else if (c.id === 'protected_formula_change_rejected') {
      const e = core.evaluateRewrite(c.input, c.after);
      record(c.id, '公式符号变化被保护和重试规则拦截', e.protectedIntegrity.ok === false && e.needsRetry, e.retryReasons.join(','));
    } else if (c.id === 'gates_twelve_checks') {
      const g = core.evaluateGates({ original: c.input, revised: c.input, decisions: ['accept'], sourceKey: 'text' });
      record(c.id, '12 项质检门禁完整执行', g.checks.length === 12 && g.passed, 'checks=' + g.checks.length);
    } else if (c.id === 'gate_detects_number_change') {
      const g = core.evaluateGates({ original: c.input, revised: c.after, decisions: ['accept'] });
      record(c.id, '数字变化触发质检门禁', g.failedIds.includes(c.expect.failedGate), g.failedIds.join(','));
    } else if (c.id === 'page_estimate') {
      const text = '第一章 绪论\n' + '甲'.repeat(c.repeat || 1900);
      const p = core.pageCheck(text, { charsPerPage: 900 });
      record(c.id, '页数估算与长段落检查', p.estimatedPages >= c.expect.minPages && p.issues.some(i => i.type === '过长段落'), 'pages=' + p.estimatedPages);
    } else {
      record(c.id, c.id, false, '未实现的评估类型');
    }
  } catch (e) { record(c.id, c.id, false, e.message); }
}

(async () => {
  try {
    const sampleFile = path.join(base, 'fixtures/sample-doc.docx');
    const buffer = bufferOf(sampleFile);
    const text = await docx.extractDocxText(buffer);
    const revised = core.autoRevise(text, { protect: true }).revised;
    const patch = await docx.patchDocxParagraphs(buffer, core.splitParagraphs(revised));
    const after = await docx.extractDocxText(patch.buffer);
    record('sample_docx_roundtrip', '合成多段 DOCX 读取、校验与保版式回写', after.includes('[1]') && after.includes('35.5%') && after.includes('Y = α + βX + ε'), `patched=${patch.patched}, skipped=${patch.skipped}`);
    const paragraphs = core.splitParagraphs(after);
    const comments = [{ paragraphIndex: 1, author: 'PaperOS', text: '合成评估批注' }];
    const items = [{ id: 'T1', location: '第 2 段', before: paragraphs[1] || '', after: paragraphs[1] || '', reason: '合成评估', status: '已应用' }];
    const gates = core.evaluateGates({ original: text, revised: after, decisions: ['accept'] });
    const z = audit.auditZip({ title: '合成评估质检包', paragraphs, comments, items, gates, summary: { totalDirectives: 1, applied: 1, pending: 0 } });
    record('audit_package', '批注版 Word、修改说明表与报告 JSON 打包', z instanceof ArrayBuffer && z.byteLength > 1000, `bytes=${z.byteLength}`);
  } catch (e) { record('sample_docx_roundtrip', '合成 DOCX 评估', false, e.message); }

  try {
    const article = fs.readFileSync(path.join(base, 'fixtures/sample-article.txt'), 'utf8');
    const r = core.autoRevise(article, { protect: true });
    const integrity = core.verifyProtectedIntegrity(article, r.revised);
    record('sample_article_refine', '合成论文段落精修与保护校验', integrity.ok && r.changed, 'changed=' + r.changed);
  } catch (e) { record('sample_article_refine', '合成论文段落精修', false, e.message); }

  try {
    const ppt = office.buildPptx({ title: '合成评估', theme: { id: 'zijing', name: '紫荆丹霞', accent: '#5C2D91' }, slides: [{ title: '合成评估', bullets: ['评估'] }, { title: '结果', bullets: ['指标 35.5%'] }] });
    const doc = office.buildStyledDocx({ title: '合成评估', paragraphs: ['第一章 绪论', '正文'], layout: office.parseLayoutRules('正文宋体小四；行距1.5倍；页边距上下2.54cm、左右3.17cm') });
    record('editable_office_outputs', '可编辑 PPTX 与按规则排版的 Word 结构', ppt instanceof ArrayBuffer && doc instanceof ArrayBuffer && ppt.byteLength > 2000 && doc.byteLength > 1000, `pptx=${ppt.byteLength}, docx=${doc.byteLength}`);
  } catch (e) { record('editable_office_outputs', '可编辑 Office 输出', false, e.message); }

  const privateDir = path.join(base, 'private');
  const privateFiles = fs.existsSync(privateDir) ? fs.readdirSync(privateDir).filter(x => /\.(txt|md|docx)$/i.test(x)) : [];
  const realResults = [];
  for (const name of privateFiles) {
    try {
      const f = path.join(privateDir, name); let text;
      if (/\.docx$/i.test(name)) text = await docx.extractDocxText(bufferOf(f)); else text = fs.readFileSync(f, 'utf8');
      const r = core.autoRevise(text, { protect: true });
      const integrity = core.verifyProtectedIntegrity(text, r.revised);
      const pages = core.pageCheck(r.revised);
      realResults.push({ file: name, chars: text.length, changed: r.changed, integrityOk: integrity.ok, estimatedPages: pages.estimatedPages });
    } catch (e) { realResults.push({ file: name, error: e.message }); }
  }
  if (realResults.length) record('private_samples', '用户提供的真实样例评估', realResults.every(x => !x.error && x.integrityOk), JSON.stringify(realResults));

  const passed = results.filter(x => x.passed).length;
  const report = { generatedAt: new Date().toISOString(), skillVersion: core.VERSION || '3.2.0', total: results.length, passed, failed: results.length - passed, privateSampleCount: privateFiles.length, realResults, results };
  fs.writeFileSync(path.join(base, 'latest-report.json'), JSON.stringify(report, null, 2));
  console.log(`PaperOS evals: ${passed}/${results.length} passed; report=${path.join(base, 'latest-report.json')}`);
  for (const r of results) console.log(`${r.passed ? 'PASS' : 'FAIL'} ${r.id}: ${r.detail}`);
  if (passed !== results.length) process.exitCode = 1;
})();
