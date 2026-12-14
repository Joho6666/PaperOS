#!/usr/bin/env node
// 签名清洗：分号→句号，破折号→自然衔接。用法: node punct-fix.mjs <in> <out>
import fs from "fs";
const [IN, OUT] = process.argv.slice(2);
if (!IN || !OUT) { console.error("用法: node punct-fix.mjs <in> <out>"); process.exit(1); }
const cfg = (() => {
  if (process.env.DEEPSEEK_API_KEY) return { api_key: process.env.DEEPSEEK_API_KEY, base_url: "https://api.deepseek.com", model: "deepseek-chat" };
  try { return JSON.parse(fs.readFileSync(`${process.cwd()}/config.json`, "utf8")); } catch { console.error("缺少 API 配置"); process.exit(1); }
})();
const prompt = p => `你只做标点层面的微调，不改变用词和句意。下面文字里含有中文分号（；）或破折号（——），真人中文论文几乎不用这两种标点。请重写：
1. 每个"；"处拆成独立句子（用句号），必要时补短衔接词（如"同时""此外"），不得改变事实与用词风格
2. 每个"——"改为自然衔接：解释关系用"，也就是"或"："，转折用"，但"，插入语用"，"，视语境选择，不得保留破折号
3. 其余文字一字不动，不增删观点，总字数变化±10%内。禁止再出现分号和破折号。
只输出改写后的文字。

【文字】
${p}`;
const callDS = async prompt => {
  const res = await fetch(`${cfg.base_url}/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.api_key}` }, body: JSON.stringify({ model: cfg.model || "deepseek-chat", messages: [{ role: "user", content: prompt }], temperature: 0.3 }) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()).choices[0].message.content.trim();
};
const paras = fs.readFileSync(IN, "utf8").split(/\n\n+/);
const out = []; let n = 0;
for (let i = 0; i < paras.length; i++) {
  const s = paras[i].trim();
  if (!s || s.length < 40 || !/[；——]/.test(s) || !/[\u4e00-\u9fff]/.test(s)) { out.push(paras[i]); continue; }
  try {
    const r = await callDS(prompt(s));
    if (/[；]|——/.test(r) || Math.abs(r.length - s.length) / s.length > 0.25) { console.error(`[reject] para ${i}`); out.push(paras[i]); continue; }
    out.push(r); n++; console.log(`[ok] para ${i}`);
  } catch (e) { console.error(`[err] para ${i}: ${e.message}`); out.push(paras[i]); }
  await new Promise(r => setTimeout(r, 400));
}
fs.writeFileSync(OUT, out.join("\n\n"));
console.log(`\n${n} 段清洗 -> ${OUT}`);
