const test = require('node:test');
const assert = require('node:assert/strict');
const { deflateRawSync, crc32 } = require('node:zlib');
const { execFileSync, spawnSync } = require('node:child_process');
const { mkdtempSync, rmSync, writeFileSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { runInNewContext } = require('node:vm');
const api = require('../docx-tools.js');

// Independent fixture uses data descriptors, archive comments and deflated members.
function deflate(parts) {
  const local = [], directory = [];
  let offset = 0;
  for (const [path, data] of parts) {
    const name = Buffer.from(path), packed = deflateRawSync(data);
    const head = Buffer.alloc(30), dir = Buffer.alloc(46), desc = Buffer.alloc(16);
    head.writeUInt32LE(0x04034b50);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(8, 6);
    head.writeUInt16LE(8, 8);
    head.writeUInt16LE(name.length, 26);
    desc.writeUInt32LE(0x08074b50);
    desc.writeUInt32LE(crc32(data), 4);
    desc.writeUInt32LE(packed.length, 8);
    desc.writeUInt32LE(data.length, 12);
    dir.writeUInt32LE(0x02014b50);
    dir.writeUInt16LE(20, 4);
    head.copy(dir, 6, 4, 14);
    desc.copy(dir, 16, 4);
    dir.writeUInt16LE(name.length, 28);
    dir.writeUInt32LE(offset, 42);
    directory.push(dir, name);
    local.push(head, name, packed, desc);
    offset += 46 + name.length + packed.length;
  }
  const end = Buffer.alloc(22), central = Buffer.concat(directory);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(parts.size, 8);
  end.writeUInt16LE(parts.size, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(3, 20);
  return Uint8Array.from(Buffer.concat([...local, central, end, Buffer.from('abc')])).buffer;
}

function stored(buffer) {
  assert.ok(buffer instanceof ArrayBuffer);
  const bytes = Buffer.from(buffer), parts = new Map();
  let pos = 0;
  while (bytes.readUInt32LE(pos) === 0x04034b50) {
    assert.equal(bytes.readUInt16LE(pos + 8), 0);
    const nameEnd = pos + 30 + bytes.readUInt16LE(pos + 26);
    const start = nameEnd + bytes.readUInt16LE(pos + 28);
    const data = bytes.subarray(start, start + bytes.readUInt32LE(pos + 18));
    assert.equal(crc32(data), bytes.readUInt32LE(pos + 14));
    parts.set(bytes.toString('utf8', pos + 30, nameEnd), data);
    pos = start + data.length;
  }
  assert.equal(bytes.readUInt32LE(pos), 0x02014b50);
  return parts;
}
const path = 'word/document.xml';
const citation = '<w:p><w:r><w:t>正文</w:t></w:r><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>[1]</w:t></w:r></w:p>';
function fixture() {
  const parts = stored(api.buildDocx('标题', ['末尾']));
  const xml = parts.get(path).toString().replace('标题', 'A &amp; &#20013;&#x6587;')
    .replace('</w:p>', '</w:p><w:p/><w:p><w:r><w:t> </w:t></w:r></w:p>' + citation);
  parts.set(path, Buffer.from(xml));
  parts.set('word/media/data.bin', Buffer.from([0, 255, 12, 128]));
  return { buffer: deflate(parts), parts, xml };
}

test('build a Word package and round-trip significant whitespace and XML entities', async () => {
  assert.equal(api.crc32(Buffer.from('123456789')), 0xcbf43926);
  const buffer = api.buildDocx('题 <&>', ['  甲  ', '', '"单\' &amp; 😀']);
  const parts = stored(buffer);
  assert.equal(parts.size, 5);
  assert.match(parts.get(path).toString(), /<w:b\/>.*xml:space="preserve">题 &lt;&amp;&gt;/);
  assert.equal(await api.extractDocxText(buffer), '题 <&>\n  甲  \n"单\' &amp; 😀');
});

test('patch only simple paragraphs and preserve other markup, indices and binary members', async () => {
  const { buffer, parts, xml } = fixture();
  assert.equal(await api.extractDocxText(buffer), 'A & 中文\n正文[1]\n末尾');
  const result = await api.patchDocxParagraphs(buffer, ['<修&订>', '忽略', '结束']);
  assert.deepEqual([result.total, result.patched, result.skipped], [3, 2, 1]);
  const out = stored(result.buffer);
  assert.equal(out.get(path).toString(), xml.replace('A &amp; &#20013;&#x6587;', '&lt;修&amp;订&gt;').replace('末尾', '结束'));
  for (const [name, data] of parts) if (name !== path) assert.deepEqual(out.get(name), data);
  const partial = await api.patchDocxParagraphs(buffer, ['短稿']);
  assert.equal(await api.extractDocxText(partial.buffer), '短稿\n正文[1]\n末尾');
});

test('reject invalid ZIP and document CRC', async () => {
  await assert.rejects(api.extractDocxText(new ArrayBuffer(0)), /ZIP/);
  const buffer = api.buildDocx('Test', []);
  stored(buffer).get(path)[0] ^= 1;
  await assert.rejects(api.extractDocxText(buffer), /CRC/);
});

test('browser script exports without Node globals', async () => {
  const globals = { TextEncoder, TextDecoder, Blob, Response, DecompressionStream };
  runInNewContext(readFileSync(require.resolve('../docx-tools.js'), 'utf8'), globals);
  assert.equal(await globals.PaperOSDocx.extractDocxText(fixture().buffer), 'A & 中文\n正文[1]\n末尾');
});

test('external ZIP and XML checks for generated and patched documents', async t => {
  if (['unzip', 'xmllint'].some(cmd => spawnSync(cmd, ['-h']).error)) return t.skip('requires unzip and xmllint');
  const dir = mkdtempSync(join(tmpdir(), 'paperos-docx-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'check.docx');
  for (const buffer of [api.buildDocx('标题', ['正文']), (await api.patchDocxParagraphs(fixture().buffer, ['<&>'])).buffer]) {
    writeFileSync(file, Buffer.from(buffer));
    execFileSync('unzip', ['-t', file]);
    for (const [name, input] of stored(buffer)) if (/\.(xml|rels)$/.test(name)) execFileSync('xmllint', ['--noout', '-'], { input });
  }
});

test('skip paragraphs inside tables', async () => {
  const parts = stored(api.buildDocx('标题', ['正文']));
  const original = parts.get(path).toString();
  const table = '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>表格值</w:t></w:r></w:p></w:tc></w:tr></w:tbl>';
  const xml = original.replace('<w:sectPr/></w:body>', '<w:sectPr/>' + table + '</w:body>');
  parts.set(path, Buffer.from(xml));
  const result = await api.patchDocxParagraphs(deflate(parts), ['标题改', '正文改', '表格改']);
  assert.equal(result.skipped, 1);
  assert.match(Buffer.from(stored(result.buffer).get(path)).toString(), /表格值/);
});

function rawFixture(bodyXml) {
  const parts = stored(api.buildDocx('标题', []));
  const xml = parts.get(path).toString().replace(/<w:body>[\s\S]*<\/w:body>/, '<w:body>' + bodyXml + '<w:sectPr/></w:body>');
  parts.set(path, Buffer.from(xml));
  return { buffer: deflate(parts), parts, xml };
}

test('rewrite multi-run paragraphs while preserving superscript citations, bold runs and numbering', async () => {
  const citationOnly = '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="5"/></w:numPr></w:pPr><w:r><w:t>首先</w:t></w:r><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>[1]</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>重点讨论</w:t></w:r></w:p>';
  const { buffer } = rawFixture(citationOnly);
  const revised = '首先，本文引用[1]并重点分析该问题。';
  const result = await api.patchDocxParagraphs(buffer, [revised]);
  assert.equal(result.patched, 1);
  assert.equal(result.skipped, 0);
  const xml = Buffer.from(stored(result.buffer).get(path)).toString();
  assert.match(xml, /<w:vertAlign w:val="superscript"\/><\/w:rPr><w:t>\[1\]<\/w:t>/);
  assert.match(xml, /<w:numPr>.*<w:numId w:val="5"\/>/);
  assert.match(xml, /<w:b\/><\/w:rPr><w:t>并重点分析该问题。<\/w:t>/);
  assert.equal(await api.extractDocxText(result.buffer), revised);
});

test('skip multi-run paragraph when a protected citation or formula would change', async () => {
  const para = '<w:p><w:r><w:t>依据</w:t></w:r><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>[1]</w:t></w:r><w:r><w:t>得到 Y=1+2。</w:t></w:r></w:p>';
  const { buffer } = rawFixture(para);
  const badCitation = await api.patchDocxParagraphs(buffer, ['依据[2]得到 Y=1+2。']);
  assert.equal(badCitation.skipped, 1);
  assert.equal(await api.extractDocxText(badCitation.buffer), '依据[1]得到 Y=1+2。');
  const badFormula = await api.patchDocxParagraphs(buffer, ['依据[1]得到 Y=1-2。']);
  assert.equal(badFormula.skipped, 1);
  assert.equal(await api.extractDocxText(badFormula.buffer), '依据[1]得到 Y=1+2。');
});

test('distribute rewritten text across ordinary runs to retain mixed formatting', async () => {
  const para = '<w:p><w:r><w:t>普通表达</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>重点表达</w:t></w:r></w:p>';
  const { buffer } = rawFixture(para);
  const revised = '调整后的普通内容与重点内容';
  const result = await api.patchDocxParagraphs(buffer, [revised]);
  assert.equal(result.patched, 1);
  const xml = Buffer.from(stored(result.buffer).get(path)).toString();
  assert.match(xml, /<w:rPr><w:b\/><\/w:rPr>[\s\S]*?<w:t>[^<]+<\/w:t>/);
  assert.equal(await api.extractDocxText(result.buffer), revised);
});

test('protect single-run citations, links, equations and fields', async () => {
  for (const body of [
    '<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>[1]</w:t></w:r>',
    '<w:r><w:t>[12–15]</w:t></w:r>',
    '<w:r><w:t>Y=3+2</w:t></w:r>',
    '<w:hyperlink><w:r><w:t>来源</w:t></w:r></w:hyperlink>',
    '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:t>目录</w:t></w:r>'
  ]) {
    const {buffer,xml}=rawFixture('<w:p>'+body+'</w:p>');
    const result=await api.patchDocxParagraphs(buffer,['错误替换']);
    assert.equal(result.skipped,1,body);
    assert.equal(stored(result.buffer).get(path).toString(),xml);
  }
});
test('skip edits when there is no text run after a protected citation',async()=>{
  const result=await api.patchDocxParagraphs(rawFixture(citation).buffer,['正文[1]新增内容']);
  assert.equal(result.skipped,1);
  assert.equal(await api.extractDocxText(result.buffer),'正文[1]');
});
