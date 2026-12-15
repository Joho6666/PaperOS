const assert = require("node:assert/strict");
const core = require("../paperos-core.js");

const sample = "综上所述，本研究具有重要意义。首先，随着调查的开展，本文对相关数据进行了分析；研究结果表明指标变化非常重要[1]，总体占比达到35.5%。其次，值得注意的是，该结论与既有研究基本一致[2]；最后，由此可见，后续仍需扩大样本范围。";
const revised = core.autoRevise(sample, {protect:true});
assert.ok(revised.changed, "sample should change");
assert.ok(revised.revised.includes("[1]") && revised.revised.includes("[2]"), "citations preserved");
assert.ok(revised.revised.includes("35.5%"), "number preserved");
assert.ok(!revised.revised.includes("综上所述"), "cliche removed");
assert.ok(!revised.revised.includes("；"), "semicolons normalized");

const usage = core.estimateUsage(sample, 10);
assert.equal(usage.chars, sample.length);
assert.ok(usage.charsNoSpace <= usage.chars);
assert.ok(usage.estPoints > 0);

const items = core.diffParagraphs(sample, sample.replace("非常重要", "明显"));
assert.equal(items.length, 1);
assert.ok(items[0].parts.some(p => p.t === "del"));
assert.ok(items[0].parts.some(p => p.t === "ins"));
assert.equal(core.composeFromDecisions(sample, sample.replace("非常重要", "明显"), ["reject"]), sample);
assert.ok(core.composeFromDecisions(sample, sample.replace("非常重要", "明显"), ["accept"]).includes("重要"));

const tb = core.generateTaskbook({title:"测试题目", discipline:"管理学", methods:"案例分析法"});
assert.ok(tb.content.includes("测试题目") && tb.content.includes("案例分析法"));
const pr = core.generateProposal({title:"测试题目", background:"真实背景"});
assert.ok(pr.content.includes("真实背景") && pr.content.includes("参考文献"));
const slides = core.generateSlides({title:"测试题目", points:"结论一\n结论二", chapters:"绪论\n方法"});
assert.ok(slides.slides.length >= 6);
assert.ok(slides.slides.some(s => s.title === "致谢与问答"));

const qa = core.checkQuality("综上所述，本文非常非常重要；占比35.5%[1]；[2]。【待补充】");
assert.ok(qa.issues.some(i => i.type === "模板化表达"));
assert.ok(qa.issues.some(i => i.type === "待补内容"));
assert.ok(core.safeFixText("综上所述；结果非常重要。").includes("因此"));

const drafts = core.generateCreatorDrafts({titles:"题目A\n题目B", variants:2, length:800, style:"学术论文", differentAngles:true});
assert.equal(drafts.drafts.length, 4);
assert.equal(new Set(drafts.drafts.map(d => d.angle)).size, 4);
assert.ok(drafts.drafts[0].content.includes("不得补造"));

const bar = core.parseChartData("A,10\nB,15", "bar");
assert.equal(bar.data.length, 2);
assert.ok(core.renderChartSVG({type:"bar", title:"T", data:bar.data}).includes("<svg"));
const scatter = core.parseChartData("1,2,A\n3,4,B", "scatter");
assert.equal(scatter.points.length, 2);
assert.ok(core.renderChartSVG({type:"scatter", points:scatter.points}).includes("<circle"));
const box = core.parseChartData("A,1,2,3,4,5\nB,2,3,4,5,6", "box");
assert.equal(box.groups.length, 2);
assert.ok(core.renderChartSVG({type:"box", groups:box.groups}).includes("<rect"));
const table = core.parseChartData("指标\tA\tB\n均值\t10\t20", "threeLine");
assert.equal(table.rows.length, 1);
assert.ok(core.renderChartSVG(table).includes("均值"));

assert.equal(core.getAcademicDefaults("本科").words, 1200);
assert.equal(core.getPptDefaults("defense", "硕士").defaultPages, 15);
const risk = core.estimateHumanizerRisk("这是一段用于测试的中文文本。".repeat(10));
assert.ok(risk.riskSampleChars >= 50 && risk.riskSampleChars <= 2000);
assert.equal(core.detectDiagramType("请绘制技术路线图"), "技术路线图");
assert.ok(core.checkQuality("综上所述，比例35.5%[1]。").issues[0].suggestion);
console.log("paperos-core tests: OK (" + 10 + " groups)");


// 3.2 protection, retry, gates and page checks
const guardedText = '回归模型 Y = α + βX + ε 表明二者相关，样本320份[1]，占比35.5%。';
const guardedItems = core.extractProtectedItems(guardedText);
assert.ok(guardedItems.formulas.includes('Y = α + βX + ε'), 'plain-text formula extracted');
assert.ok(guardedItems.citations.includes('[1]'), 'citation extracted');
assert.ok(guardedItems.numbers.includes('320') && guardedItems.numbers.includes('35.5%'), 'numbers extracted');
assert.ok(guardedItems.greek.includes('α') && guardedItems.greek.includes('β'), 'greek symbols extracted');
assert.ok(core.extractProtectedItems('水分子 H₂O 与 A\tB\tC').subsup.includes('H₂'));
assert.ok(core.extractProtectedItems('A\tB\tC').tables.length === 1);
assert.equal(core.verifyProtectedIntegrity(guardedText, guardedText).ok, true);
assert.equal(core.verifyProtectedIntegrity(guardedText, guardedText.replace('[1]', '[2]')).ok, false);
assert.equal(core.verifyProtectedIntegrity(guardedText, guardedText.replace('Y = α + βX + ε', 'Y = α - βX + ε')).ok, false);

const protectedRevise = core.autoRevise('综上所述，回归模型 Y = α + βX + ε 非常重要，样本占比35.5%[1]。', {protect:true});
assert.ok(protectedRevise.revised.includes('Y = α + βX + ε'));
assert.ok(protectedRevise.revised.includes('35.5%[1]'));
assert.equal(core.verifyProtectedIntegrity('综上所述，回归模型 Y = α + βX + ε 非常重要，样本占比35.5%[1]。', protectedRevise.revised).ok, true);

const identicalEval = core.evaluateRewrite(guardedText, guardedText);
assert.ok(identicalEval.similarity >= 0.99 && identicalEval.needsRetry, 'identical rewrite needs retry');
assert.ok(identicalEval.retryReasons.includes('similarity'));
const formulaEval = core.evaluateRewrite(guardedText, guardedText.replace('Y = α + βX + ε', 'Y = α - βX + ε'));
assert.equal(formulaEval.protectedIntegrity.ok, false);
assert.ok(formulaEval.retryReasons.includes('protectedIntegrity') && formulaEval.needsRetry);
const rewrittenEval = core.evaluateRewrite('首先，需要指出的是，本研究具有重要意义。', '本研究围绕真实问题展开分析，并把证据与推断分开呈现。');
assert.equal(rewrittenEval.protectedIntegrity.ok, true);
assert.ok(rewrittenEval.similarity < 0.88);
assert.ok(core.longestCommonSubstring('abcd', 'xbcz') >= 2);

assert.equal(core.GATE_DEFS.length, 12);
const cleanGates = core.evaluateGates({original:guardedText, revised:guardedText, decisions:['accept'], enabled:{}, sourceType:'text'});
assert.equal(cleanGates.checks.length, 12);
assert.equal(cleanGates.passed, true);
assert.equal(cleanGates.checks.find(g => g.id === 'toc_pages_synced').skipped, true);
const badGates = core.evaluateGates({original:guardedText, revised:guardedText.replace('320', '329').replace('[1]', '[2]'), decisions:['pending'], enabled:{protected_objects_conserved:false}});
assert.ok(badGates.failedIds.includes('directive_closure'));
assert.ok(badGates.failedIds.includes('reference_citation_conserved'));
assert.ok(badGates.failedIds.includes('table_numbers_preserved'));
assert.equal(badGates.checks.find(g => g.id === 'protected_objects_conserved').skipped, true);
const zoneGate = core.evaluateGates({original:'封面：测试\n正文内容', revised:'封面：被改动\n正文内容', decisions:['accept'], enabled:{}});
assert.ok(zoneGate.failedIds.includes('protected_zones_untouched'));

const longText = '第一章 绪论\n' + '甲'.repeat(950) + '\n' + '乙'.repeat(1000);
const page = core.pageCheck(longText, {charsPerPage:900});
assert.ok(page.estimatedPages >= 3);
assert.ok(page.issues.some(i => i.type === '过长段落'));
assert.equal(core.pageCheck('正文\f续页', {charsPerPage:900}).issues.some(i => i.type === '手动分页'), true);
console.log('paperos-core 3.2 tests: OK');
const slides12 = core.generateSlides({title:'分层测试', points:'结论一\n结论二', chapters:'绪论\n方法\n结果', targetSlides:12, duration:8, level:'本科'});
assert.equal(slides12.slides.length, 12);
assert.equal(slides12.blueprint.targetSlides, 12);
assert.equal(slides12.blueprint.level, '本科');
assert.equal(slides12.blueprint.secondsPerSlide, 40);
assert.equal(slides12.slides[0].page, 1);
assert.equal(slides12.slides[11].title, '致谢与问答');
assert.equal(core.generateSlides({title:'六页', targetSlides:6, duration:6}).slides.length, 6);
console.log('paperos-core PPT blueprint tests: OK');

for(const literal of ['（张三[1]，2020）','（Smith，$x$，2020）','⟦P0⟧ 35%', '$$a  b\n非常重要  c$$', '\\[非常重要  x\n  y\\]', '$'+ 'a  '.repeat(80)+'$']){
  const source='综上所述，'+literal+'。';
  assert.equal(core.autoRevise(source).revised,'因此，'+literal+'。');
  const masked=core.protectTokens(source);
  assert.equal(core.restoreTokens(masked.text,masked.tokens),source);
}
assert.equal(core.composeFromDecisions('甲','甲\n乙',['accept','reject']),'甲');
assert.equal(core.composeFromDecisions('甲','甲\n乙',[]),'甲');
assert.equal(core.composeFromDecisions('甲\n乙','甲',['accept','accept']),'甲');
assert.equal(core.verifyProtectedIntegrity('\\[x\\]','\\[y\\]').ok,false);

const layoutSample='  原文\r\n\r\n  $$a  b\n非常重要  c$$\n末段\n';
assert.equal(core.splitParagraphs(layoutSample).length,3);
assert.equal(core.composeFromDecisions(layoutSample,layoutSample.replace('原文','建议'),[]),layoutSample);
assert.equal(core.composeFromDecisions(layoutSample,layoutSample.replace('原文','建议'),['accept']),layoutSample.replace('原文','建议'));

for (const blank of ['', '  ', '\n', '  \n  ']) assert.equal(core.composeFromDecisions(blank, blank, []), blank);
