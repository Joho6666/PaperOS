const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const office = require('../paperos-office.js');

function entries(buf) {
  const b = Buffer.from(buf), a = []; let p = 0;
  while (p + 30 <= b.length && b.readUInt32LE(p) === 0x04034b50) {
    const n = b.readUInt16LE(p + 26), x = b.readUInt16LE(p + 28), size = b.readUInt32LE(p + 18);
    a.push({ n: b.toString('utf8', p + 30, p + 30 + n), d: b.subarray(p + 30 + n + x, p + 30 + n + x + size), c: b.readUInt32LE(p + 14) });
    p += 30 + n + x + size;
  }
  return a;
}
function checkPackage(buf, required) {
  assert.ok(buf instanceof ArrayBuffer);
  const list = entries(buf), names = new Set(list.map(x => x.n));
  for (const n of required) assert.ok(names.has(n), 'missing ' + n);
  for (const q of list) {
    let c = ~0; for (const v of q.d) { c ^= v; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); }
    assert.equal((~c) >>> 0, q.c, q.n + ' CRC');
  }
  return new Map(list.map(x => [x.n, x.d.toString()]));
}

const pptx = office.buildPptx({
  title: '论文答辩测试',
  subtitle: '汇报人：测试',
  theme: { id: 'zijing', name: '紫荆丹霞', accent: '#5C2D91', secondary: '#8E6BB8', highlight: '#B4882D', background: '#FFFFFF', ink: '#1E162B' },
  blueprint: { level: '本科', targetSlides: 2, durationMin: 8, secondsPerSlide: 40, sections: [{ name: '主体', pages: 2 }] },
  slides: [{ title: '论文答辩测试', bullets: ['汇报人：测试'] }, { title: '研究结果', bullets: ['指标提升 [1]', '模型 Y = α + βX + ε'] }]
});
const ppt = checkPackage(pptx, ['[Content_Types].xml', '_rels/.rels', 'ppt/presentation.xml', 'ppt/slideMasters/slideMaster1.xml', 'ppt/slideLayouts/slideLayout1.xml', 'ppt/theme/theme1.xml', 'ppt/slides/slide1.xml', 'ppt/slides/slide2.xml', 'ppt/slides/_rels/slide2.xml.rels', 'docProps/core.xml', 'docProps/app.xml']);
assert.match(ppt.get('ppt/presentation.xml'), /sldId id="257"/);
assert.match(ppt.get('ppt/theme/theme1.xml'), /5C2D91/);
assert.match(ppt.get('docProps/core.xml'), /论文答辩测试/);
assert.match(ppt.get('docProps/core.xml'), /theme=zijing/);
assert.match(ppt.get('docProps/core.xml'), /pages=2/);
assert.match(ppt.get('docProps/core.xml'), /duration=8/);
assert.match(ppt.get('docProps/core.xml'), /主体/);
assert.match(ppt.get('ppt/slides/slide2.xml'), /模型 Y = α \+ βX \+ ε/);
assert.match(ppt.get('docProps/app.xml'), /<Slides>2<\/Slides>/);

const parsed = office.parseLayoutRules('中文正文宋体；西文 Times New Roman；行距 1.5 倍；一级标题黑体三号；页边距上下 2.54cm、左右 3.17cm。');
assert.equal(parsed.fontName, '宋体');
assert.equal(parsed.latinFont, 'Times New Roman');
assert.equal(parsed.lineHeight, 1.5);
assert.equal(parsed.headingSizePt, 16);
assert.equal(parsed.marginTopCm, 2.54);
assert.equal(parsed.marginLeftCm, 3.17);
const docx = office.buildStyledDocx({ title: '毕业论文', paragraphs: ['第一章 绪论', '一、研究背景', '正文内容 A。', '图1 示例图'], layout: parsed });
const doc = checkPackage(docx, ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/_rels/document.xml.rels']);
assert.match(doc.get('word/document.xml'), /w:eastAsia="宋体"/);
assert.match(doc.get('word/document.xml'), /w:ascii="Times New Roman"/);
assert.match(doc.get('word/document.xml'), /<w:pStyle w:val="Heading1"\/>/);
assert.match(doc.get('word/document.xml'), /w:top="1440"/);
assert.match(doc.get('word/document.xml'), /w:left="1797"/);
assert.match(doc.get('word/styles.xml'), /w:styleId="Heading3"/);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperos-office-'));
try {
  const dp = path.join(dir, 'check.pptx'), dd = path.join(dir, 'check.docx');
  fs.writeFileSync(dp, Buffer.from(pptx)); fs.writeFileSync(dd, Buffer.from(docx));
  if (!spawnSync('unzip', ['-h']).error) {
    assert.equal(spawnSync('unzip', ['-t', dp]).status, 0);
    assert.equal(spawnSync('unzip', ['-t', dd]).status, 0);
  }
  if (!spawnSync('xmllint', ['-h']).error) {
    for (const [name, xml] of [...ppt, ...doc]) if (/\.(xml|rels)$/.test(name)) assert.equal(spawnSync('xmllint', ['--noout', '-'], { input: xml }).status, 0, name);
  }
  const soffice = ['/Applications/LibreOffice.app/Contents/MacOS/soffice', 'soffice'].find(x => x.includes('/') ? fs.existsSync(x) : !spawnSync(x, ['--version']).error);
  if (soffice) {
    const out = path.join(dir, 'pdf'); fs.mkdirSync(out);
    for (const f of [dp, dd]) {
      const r = spawnSync(soffice, ['--headless', '--convert-to', 'pdf', '--outdir', out, f], { encoding: 'utf8', timeout: 30000 });
      assert.equal(r.status, 0, f + ' LibreOffice conversion failed: ' + (r.stderr || r.stdout));
    }
    assert.ok(fs.existsSync(path.join(out, 'check.pdf')));
  }
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log('paperos-office tests: OK');
