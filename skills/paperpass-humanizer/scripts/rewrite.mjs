#!/usr/bin/env node
// paperpass-humanizer 阶段1（内容层重构）+ 阶段2（视角增强）
// 用法: node rewrite.mjs <in.txt> <out.txt> [targets.tsv]
// targets.tsv 每行: 段首前缀<TAB>类型<TAB>hot(1/0)   类型: abstract|def|table|proc|testdata|plan|list|summary|misc
import fs from "fs";

const [IN, OUT, TARGETS_FILE] = process.argv.slice(2);
if (!IN || !OUT) { console.error("用法: node rewrite.mjs <in> <out> [targets.tsv]"); process.exit(1); }

const cfg = (() => {
  if (process.env.DEEPSEEK_API_KEY) return { api_key: process.env.DEEPSEEK_API_KEY, base_url: "https://api.deepseek.com", model: "deepseek-chat" };
  for (const p of [`${process.cwd()}/config.json`, `${IN}/../config.json`]) {
    try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch {}
  }
  console.error("缺少 DEEPSEEK_API_KEY 或 config.json"); process.exit(1);
})();

const TYPE_SPECIFIC = {
  abstract: "摘要是全文权重最高的段落。按「问题、关键决策、结果」的顺序重排：先说系统要解决什么矛盾，再说关键技术决策和为什么，最后给验证结论。",
  def: "技术介绍段。以本系统的实际用法为主线组织信息，定义只作支撑出现，不许以定义开头。",
  table: "数据库表设计段。字段逐项罗列是所有论文都相同的写法，是本段被判机器生成的主因。常规字段一笔带过甚至省略，只对非显然的字段（唯一索引、枚举、外键、默认值）展开设计理由。长度可压到六到七成。",
  proc: "实现流程段。把逐步复述改成围绕两三个关键设计抉择的叙述：当时为什么这么定、换一种会怎样。流程步骤压缩带过。",
  testdata: "测试段。数据与结论全部保留，但在数据之间插入分析判断：哪个数字在预期内、哪个偏离值得说一句、瓶颈指向什么。",
  plan: "工作计划段。避免公文化的逐项交代，写成研究路线的自然叙述。",
  list: "功能列表段。编号枚举改成自然段散文，信息点全部保留但重新分组合并，破掉一条一行的对称感。",
  summary: "总结或展望段。按「主线回顾、关键取舍、遗留问题」组织，至少一处坦率承认不足。",
  misc: "常规段落。信息顺序重排，先结论后论据。",
};
const LEN = { abstract:[0.85,1.3], table:[0.55,1.0], def:[0.7,1.3], proc:[0.7,1.3], testdata:[0.7,1.3], plan:[0.7,1.3], list:[0.7,1.3], summary:[0.7,1.3], misc:[0.7,1.3] };

let TARGETS = [];
if (TARGETS_FILE) {
  for (const line of fs.readFileSync(TARGETS_FILE, "utf8").split("\n")) {
    const [prefix, type = "misc", hot = "0"] = line.trim().split(/\t+/);
    if (prefix) TARGETS.push([prefix, type, hot === "1"]);
  }
}

const stage1Prompt = (p, type) => `这是一篇中文学术论文中的一段，AI检测器判为高度疑似。按以下优先级做内容层面的手术（依次执行，排在前面的手段优先用）：
1. 移位：信息顺序重排，从"是什么"改为"为什么/怎么用"，先给结论或决策再补理由
2. 砍尾：段尾若有总结收束句，删掉
3. 破对称：并列结构改成不对等叙述，重点的展开说，次要的一笔带过
4. 换词：少量替换高频书面词
5. 去模糊：泛泛表述落到本系统的具体机制上
6. 注视角：至多一处，用研究者口吻给出判断或承认某处设计的局限（基于本段已有信息）

铁律：
- 技术术语、组件名、类名、数字、参数一字不改
- 不新增原文没有的事实，不删原文提到的功能点
- 保留少量常规学术表达，不要把每句都口语化——过度均匀的口语腔本身也是机器特征
- 禁止出现：分号、破折号、综上所述、值得注意的是、首先其次、总而言之
- 段落长度变化控制在 ${(LEN[type][0]*100).toFixed(0)}%到${(LEN[type][1]*100).toFixed(0)}%之间

${TYPE_SPECIFIC[type]}

只输出改写后的段落，不要任何说明。

【段落】
${p}`;

const stage2Prompt = (p) => `下面是已经深度改写过的论文段落，AI检测器仍判为90%以上。只做小幅"研究者视角"增强，其余不动：
1. 找一处绝对化表述，改成带前提或取舍意味的说法（不改变事实）
2. 找一处补一句简短的权衡说明或局限承认（只用本段已有信息）
3. 至少两处句子切分边界做出改变（合并或拆开）
其余文字保持原样。长度变化±12%内。术语、数字、组件名不动。禁止分号、破折号、综上所述、值得注意的是、首先其次。
只输出改写后的段落。

【段落】
${p}`;

const BANNED = /[；——]|综上所述|值得注意的是|总而言之|首先.{0,30}其次|實際顯餘擴確後為續们|原句|改写后/;
async function callDS(prompt, temp) {
  const res = await fetch(`${cfg.base_url}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.api_key}` },
    body: JSON.stringify({ model: cfg.model || "deepseek-chat", messages: [{ role: "user", content: prompt }], temperature: temp })
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()).choices[0].message.content.trim();
}
const terms = s => [...s.matchAll(/[A-Za-z][A-Za-z0-9+\-_.]{1,}/g)].map(m => m[0]).concat([...s.matchAll(/\d+(?:\.\d+)?/g)].map(m => m[0]));

const paras = fs.readFileSync(IN, "utf8").split(/\n\n+/);
const hotIdx = new Map();
let ok1 = 0, ok2 = 0;
const sleep = ms => new Promise(r => setTimeout(r, ms));

for (let i = 0; i < paras.length; i++) {
  const s = paras[i].trim();
  const hit = TARGETS.length ? TARGETS.find(t => s.startsWith(t[0])) : (s.length >= 60 && /[\u4e00-\u9fff]/.test(s) ? [s.slice(0, 10), "misc", false] : null);
  if (!hit || s.length < 60) continue;
  const [, type, hot] = hit;
  try {
    const r = await callDS(stage1Prompt(s, type), 0.5);
    const orig = terms(s);
    const termFloor = type === "table" ? 0.5 : 0.9;
    const miss = orig.filter(t => !r.includes(t));
    const ratio = r.length / s.length;
    if (BANNED.test(r) || miss.length / Math.max(orig.length, 1) > 1 - termFloor || ratio < LEN[type][0] || ratio > LEN[type][1]) {
      console.error(`[s1-reject] ${type} "${hit[0].slice(0, 12)}" ratio=${ratio.toFixed(2)}`); continue;
    }
    paras[i] = r; ok1++;
    if (hot) hotIdx.set(i, type);
    console.log(`[s1-ok] ${type} (${s.length}->${r.length})`);
  } catch (e) { console.error(`[s1-err] ${e.message}`); }
  await sleep(350);
}
for (const [i, type] of hotIdx) {
  if (type === "testdata" || type === "list") continue; // 实测此两型视角增强反噬
  const s = paras[i].trim();
  try {
    const r = await callDS(stage2Prompt(s), 0.4);
    const orig = terms(s);
    const miss = orig.filter(t => !r.includes(t));
    const ratio = r.length / s.length;
    if (BANNED.test(r) || miss.length / Math.max(orig.length, 1) > 0.1 || ratio < 0.88 || ratio > 1.12) {
      console.error(`[s2-reject] idx ${i}`); continue;
    }
    paras[i] = r; ok2++;
    console.log(`[s2-ok] idx ${i}`);
  } catch (e) { console.error(`[s2-err] idx ${i}: ${e.message}`); }
  await sleep(350);
}
fs.writeFileSync(OUT, paras.join("\n\n"));
console.log(`\nStage1: ${ok1} 段 | Stage2: ${ok2} 段 -> ${OUT}`);
