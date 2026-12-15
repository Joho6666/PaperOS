const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const audit = require('../paperos-audit.js');

function unzip(buffer) {
  const b = Buffer.from(buffer), out = new Map();
  let p = 0;
  while (p + 30 <= b.length && b.readUInt32LE(p) === 0x04034b50) {
    const crc = b.readUInt32LE(p + 14), size = b.readUInt32LE(p + 18);
    const nLen = b.readUInt16LE(p + 26), eLen = b.readUInt16LE(p + 28);
    const name = b.toString('utf8', p + 30, p + 30 + nLen);
    const start = p + 30 + nLen + eLen, data = b.subarray(start, start + size);
    let c = ~0; for (const v of data) { c ^= v; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); }
    assert.equal((~c) >>> 0, crc, name + ' CRC');
    out.set(name, data); p = start + size;
  }
  assert.equal(b.readUInt32LE(p), 0x02014b50, 'central directory must follow local entries');
  return out;
}

const opts = {
  title: '质检 <&> 示例',
  paragraphs: ['第一章 绪论', '模型 Y = α + βX + ε 保持不变[1]。', '无需修改的段落。'],
  comments: [{ paragraphIndex: 1, author: 'PaperOS', text: '请复核公式与引文。' }],
  items: [{ id: 'T1', location: '第 2 段', before: '原句', after: '改句', reason: '精修对照审阅', status: '已应用' }],
  gates: { checks: [{ id: 'protected_objects_conserved', name: '公式与受保护对象', passed: true, detail: '保持一致' }] },
  summary: { totalDirectives: 1, applied: 1, pending: 0 },
  mode: 'refine_review', formatLinkage: 'none'
};

const comments = unzip(audit.commentsDocx(opts));
const doc = comments.get('word/document.xml').toString();
const cxml = comments.get('word/comments.xml').toString();
assert.match(doc, /质检 &lt;&amp;&gt; 示例/);
assert.match(doc, /w:commentRangeStart w:id="0"/);
assert.match(doc, /w:commentReference w:id="0"/);
assert.match(cxml, /w:author="PaperOS"/);
assert.match(cxml, /请复核公式与引文。/);
assert.match(comments.get('word/_rels/document.xml.rels').toString(), /comments\.xml/);
const response = unzip(audit.responseDocx(opts));
assert.match(response.get('word/document.xml').toString(), /修改说明/);
assert.match(response.get('word/document.xml').toString(), /公式与受保护对象/);
const report = audit.buildReport(opts);
assert.equal(report.items[0].id, 'T1');
assert.equal(report.gates.checks.length, 1);
const zip = unzip(audit.auditZip(opts));
assert.deepEqual([...zip.keys()].sort(), ['01_批注审阅版.docx', '03_修改说明表.docx', 'revision_report.json']);
assert.equal(JSON.parse(zip.get('revision_report.json').toString()).summary.applied, 1);
for (const [name, data] of [...comments, ...response]) assert(XmlLooksValid(data.toString()), name + ' xml');

function XmlLooksValid(s) {
  const stack = [];
  const re = /<\/?([A-Za-z_][\w:.-]*)(?:\s[^<>]*?)?\/?>/g;
  let m;
  while ((m = re.exec(s))) {
    if (m[0].startsWith('<?')) continue;
    const full = m[0], name = m[1];
    if (full.endsWith('/>')) continue;
    if (full.startsWith('</')) { if (stack.pop() !== name) return false; }
    else stack.push(name);
  }
  return stack.length === 0;
}

if (!['unzip', 'xmllint'].some(cmd => spawnSync(cmd, ['-h']).error)) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperos-audit-'));
  try {
    const dz = path.join(dir, 'audit.zip'); fs.writeFileSync(dz, Buffer.from(audit.auditZip(opts)));
    assert.equal(spawnSync('unzip', ['-t', dz]).status, 0);
    const sample = path.join(dir, 'comments.docx'); fs.writeFileSync(sample, Buffer.from(audit.commentsDocx(opts)));
    assert.equal(spawnSync('unzip', ['-t', sample]).status, 0);
    for (const [name, data] of comments) if (/\.(xml|rels)$/.test(name)) assert.equal(spawnSync('xmllint', ['--noout', '-'], { input: data }).status, 0, name);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
console.log('paperos-audit tests: OK');
