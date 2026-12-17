(function (root, factory) {
  const api = factory();
  const commonJS = typeof module === 'object' && module.exports;
  if (commonJS) module.exports = api;
  if (!commonJS || typeof window !== 'undefined') root.PaperOSDocx = api;
})(globalThis, function () {
  'use strict';
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const documentPath = 'word/document.xml';
  const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
    return n;
  });
  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const b of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ b) & 255];
    return (crc ^ 0xffffffff) >>> 0;
  }

  // Central sizes also cover archives that put sizes in a trailing data descriptor.
  function directory(input) {
    const bytes = ArrayBuffer.isView(input)
      ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength) : new Uint8Array(input);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const u16 = i => view.getUint16(i, true);
    const u32 = i => view.getUint32(i, true);
    const invalid = () => { throw new Error('无效的 DOCX ZIP 文件'); };
    let end = bytes.length - 22;
    const floor = Math.max(0, end - 65535);
    while (end >= floor && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--;
    if (end < floor) invalid();
    const count = u16(end + 10);
    let pos = u32(end + 16);
    if (u32(end + 4) || u16(end + 8) !== count || count === 65535 || pos + u32(end + 12) > end) {
      throw new Error('不支持分卷、ZIP64 或损坏的 DOCX 文件');
    }
    const entries = [];
    for (let i = 0; i < count; i++) {
      if (pos + 46 > end || u32(pos) !== 0x02014b50) invalid();
      const flags = u16(pos + 8), method = u16(pos + 10);
      const crc = u32(pos + 16), packed = u32(pos + 20), size = u32(pos + 24);
      const length = u16(pos + 28), local = u32(pos + 42);
      const name = bytes.subarray(pos + 46, pos + 46 + length);
      pos += 46 + length + u16(pos + 30) + u16(pos + 32);
      if (pos > end || local + 30 > end || u32(local) !== 0x04034b50 || u16(local + 8) !== method) invalid();
      if ((flags | u16(local + 6)) & 1) throw new Error('不支持加密的 DOCX 文件');
      const start = local + 30 + u16(local + 26) + u16(local + 28);
      if (start + packed > u32(end + 16)) invalid();
      entries.push({ name, flags, method, crc, size, data: bytes.subarray(start, start + packed) });
    }
    const target = encoder.encode(documentPath);
    const matches = entries.filter(({name}) => name.length === target.length && target.every((b, i) => name[i] === b));
    if (matches.length !== 1) throw new Error('DOCX 缺少唯一的 word/document.xml');
    return { entries, document: matches[0] };
  }

  async function unpack(entry) {
    let data = entry.data;
    if (entry.method === 8) {
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      data = new Uint8Array(await new Response(stream).arrayBuffer());
    } else if (entry.method !== 0) throw new Error('不支持的 ZIP 压缩方式 ' + entry.method);
    if (data.length !== entry.size || crc32(data) !== entry.crc) throw new Error('DOCX 数据长度或 CRC 校验失败');
    return data;
  }

  function store(entries) {
    const size = entries.reduce((n, e) => n + 76 + 2 * e.name.length + e.data.length, 22);
    if (size >= 0xffffffff || entries.length >= 65535) throw new Error('DOCX 超出普通 ZIP 容量');
    const bytes = new Uint8Array(size);
    const view = new DataView(bytes.buffer);
    let pos = 0;
    const put16 = n => { view.setUint16(pos, n, true); pos += 2; };
    const put32 = n => { view.setUint32(pos, n, true); pos += 4; };
    const put = data => { bytes.set(data, pos); pos += data.length; };
    function header(entry, central) {
      put32(central ? 0x02014b50 : 0x04034b50);
      if (central) put16(20);
      put16(20); put16(entry.flags & 0x800); put16(0);
      put16(0); put16(33); // 1980-01-01, midnight
      put32(entry.crc); put32(entry.data.length); put32(entry.data.length);
      put16(entry.name.length); put16(0);
      if (central) {
        put16(0); put16(0); put16(0); put32(0); put32(entry.offset);
      }
      put(entry.name);
    }
    for (const entry of entries) {
      entry.offset = pos;
      entry.crc = crc32(entry.data);
      header(entry, false);
      put(entry.data);
    }
    const start = pos;
    for (const entry of entries) header(entry, true);
    const length = pos - start;
    put32(0x06054b50); put16(0); put16(0);
    put16(entries.length); put16(entries.length);
    put32(length); put32(start); put16(0);
    return bytes.buffer;
  }

  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  function decodeXml(text) {
    return text.replace(/&(amp|lt|gt|quot|apos|#x[\da-fA-F]+|#\d+);/g, (_, key) => {
      if (key[0] !== '#') return entities[key];
      return String.fromCodePoint(key[1] === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1)));
    });
  }
  function escapeXml(text) {
    return String(text).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '\uFFFD')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  // Track paragraph and run offsets so markup outside edited text survives byte-for-byte.
  function paragraphs(xml) {
    const result = [];
    const pRe = /<w:p(?=[\s/>])[^>]*>([\s\S]*?)<\/w:p\s*>/g;
    for (const pm of xml.matchAll(pRe)) {
      const body = pm[1], bodyStart = pm.index + pm[0].indexOf('>') + 1;
      const before = xml.slice(0, pm.index);
      const tableDepth = (before.match(/<w:tbl(?=[\s>])/g) || []).length - (before.match(/<\/w:tbl\s*>/g) || []).length;
      const runs = [], nodes = [];
      const runRe = /<w:r(?=[\s/>])[^>]*>[\s\S]*?<\/w:r\s*>/g;
      for (const rm of body.matchAll(runRe)) {
        const raw = rm[0], start = bodyStart + rm.index, end = start + raw.length;
        const textNodes = [];
        const tRe = /<w:t(?=[\s/>])[^>]*>([\s\S]*?)<\/w:t\s*>/g;
        let text = '';
        for (const tm of raw.matchAll(tRe)) {
          const ts = start + tm.index + tm[0].indexOf('>') + 1;
          textNodes.push({ start: ts, end: ts + tm[1].length });
          text += decodeXml(tm[1]);
          nodes.push({ start: ts, end: ts + tm[1].length, run: null });
        }
        const protectedRun = /w:vertAlign|w:drawing|w:pict|w:object|w:fldChar|w:instrText|oMath|footnoteReference|endnoteReference|commentReference|<w:tab\b|<w:br\b|<w:hyperlink\b/i.test(raw) ||
          /^\s*\[\d+(?:\s*[-–,，、]\s*\d+)*\]\s*$/.test(text) ||
          /[A-Za-zα-ωΑ-Ω][A-Za-z0-9_α-ωΑ-Ω]*(?:\s*[=<>+−\-×÷/]\s*[A-Za-z0-9_.α-ωΑ-Ω]+)+/.test(text);
        const run = { start, end, raw, textNodes, text, protected: protectedRun };
        runs.push(run);
        for (const node of nodes) if (!node.run && node.start >= start && node.end <= end) node.run = run;
      }
      const text = nodes.map(n => decodeXml(xml.slice(n.start, n.end))).join('');
      if (text.trim()) result.push({ nodes, runs, text, start: pm.index, end: pm.index + pm[0].length, inTable: tableDepth > 0,
        complex: /<w:(?:hyperlink|fldSimple|fldChar|instrText|drawing|object|pict|ins|del|br|tab)\b|<m:oMath/.test(body) });
    }
    return result;
  }

  async function inspectDocx(arrayBuffer, checkXml = false) {
    const { entries, document } = directory(arrayBuffer);
    const xml = decoder.decode(await unpack(document));
    const list = paragraphs(xml).map(p => p.text);
    let wellformed = null;
    if (checkXml && typeof DOMParser !== 'undefined') {
      const parser = new DOMParser();
      for (const entry of entries) {
        if (!/\.(xml|rels)$/i.test(decoder.decode(entry.name))) continue;
        const part = entry === document ? xml : decoder.decode(await unpack(entry));
        const doc = parser.parseFromString(part, 'application/xml');
        if (doc.getElementsByTagName('parsererror').length || (entry === document && doc.documentElement.localName !== 'document')) {
          throw new Error('Word 中存在无法解析的 XML，已取消导出');
        }
      }
      wellformed = true;
    }
    return { paragraphs: list, wellformed };
  }

  async function extractDocxText(arrayBuffer) {
    return (await inspectDocx(arrayBuffer)).paragraphs.join('\n');
  }

  function replaceRunText(raw, text) {
    const tRe = /<w:t(?=[\s/>])[^>]*>([\s\S]*?)<\/w:t\s*>/g;
    let first = true;
    return raw.replace(tRe, (whole, value) => {
      const out = first ? escapeXml(text) : '';
      first = false;
      return whole.slice(0, whole.indexOf('>') + 1) + out + whole.slice(whole.lastIndexOf('<'));
    });
  }

  async function patchDocxParagraphs(arrayBuffer, revisedParagraphs) {
    if (!Array.isArray(revisedParagraphs)) throw new TypeError('修订段落必须是数组');
    const { entries, document } = directory(arrayBuffer);
    for (const entry of entries) entry.data = await unpack(entry);
    const xml = decoder.decode(document.data);
    const list = paragraphs(xml), edits = [];
    let skipped = 0, unchanged = 0;
    list.forEach((paragraph, i) => {
      const revised = revisedParagraphs[i];
      if (revised === paragraph.text) { unchanged++; return; }
      if (paragraph.inTable || paragraph.complex || revised == null) { skipped++; return; }
      if (paragraph.nodes.length === 1) {
        if (paragraph.nodes[0].run.protected) { skipped++; return; }
        edits.push({ ...paragraph.nodes[0], text: escapeXml(revised), pid: i });
        return;
      }
      const protectedRuns = paragraph.runs.filter(run => run.protected && run.text);
      let cursor = 0, markers = [];
      let compatible = true;
      for (const run of protectedRuns) {
        const at = String(revised).indexOf(run.text, cursor);
        // 同一受保护文本出现多次时无法唯一判断应落到哪个 run，保守跳过整段。
        if (at < cursor || String(revised).indexOf(run.text, at + run.text.length) !== -1) { compatible = false; break; }
        markers.push({ run, start: at, end: at + run.text.length });
        cursor = at + run.text.length;
      }
      if (!compatible) { skipped++; return; }
      const plainRuns = paragraph.runs.filter(run => !run.protected && run.textNodes.length);
      if (!plainRuns.length) { skipped++; return; }
      const assignments = new Map();
      function assignSegment(runs, text) {
        const usable = runs.filter(run => run.textNodes.length);
        if (!usable.length) { if (text.length) compatible = false; return; }
        if (usable.length === 1) { assignments.set(usable[0], text); return; }
        const chars = Array.from(String(text)), weights = usable.map(run => Math.max(1, Array.from(run.text).length));
        const total = weights.reduce((a, b) => a + b, 0);
        let used = 0, cumulative = 0;
        usable.forEach((run, index) => {
          cumulative += weights[index];
          const end = index === usable.length - 1 ? chars.length : Math.round(chars.length * cumulative / total);
          assignments.set(run, chars.slice(used, end).join(''));
          used = end;
        });
      }
      let segmentStart = 0, plainIndex = 0;
      for (const marker of markers) {
        const segmentRuns = [];
        while (plainIndex < plainRuns.length && plainRuns[plainIndex].start < marker.run.start) segmentRuns.push(plainRuns[plainIndex++]);
        assignSegment(segmentRuns, String(revised).slice(segmentStart, marker.start));
        segmentStart = marker.end;
      }
      assignSegment(plainRuns.slice(plainIndex), String(revised).slice(segmentStart));
      if (!compatible) { skipped++; return; }
      for (const run of plainRuns) {
        const value = assignments.get(run) || '';
        const node = run.textNodes[0];
        edits.push({ start: node.start, end: node.end, text: escapeXml(value), pid: i });
        for (const extra of run.textNodes.slice(1)) edits.push({ start: extra.start, end: extra.end, text: '', pid: i });
      }
    });
    const chunks = [], ordered = edits.sort((a, b) => a.start - b.start);
    let cursor = 0;
    for (const edit of ordered) { chunks.push(xml.slice(cursor, edit.start), edit.text); cursor = edit.end; }
    chunks.push(xml.slice(cursor));
    document.data = encoder.encode(chunks.join(''));
    const patchedIndices = Array.from(new Set(ordered.map(e => e.pid)));
    return { buffer: store(entries), patched: patchedIndices.length, patchedIndices, unchanged, skipped, total: list.length };
  }

  function buildDocx(title, paragraphs) {
    const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
    const pkg = 'http://schemas.openxmlformats.org/package/2006/';
    const mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
    function part(name, xml) {
      return { name: encoder.encode(name), data: encoder.encode(declaration + xml), flags: 0x800 };
    }
    function relationship(type, target) {
      return '<Relationships xmlns="' + pkg + 'relationships"><Relationship Id="rId1" Type="' + rel + type + '" Target="' + target + '"/></Relationships>';
    }
    function paragraph(text, bold) {
      return '<w:p><w:r>' + (bold ? '<w:rPr><w:b/></w:rPr>' : '') +
        '<w:t xml:space="preserve">' + escapeXml(text) + '</w:t></w:r></w:p>';
    }
    return store([
      part('[Content_Types].xml', '<Types xmlns="' + pkg + 'content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="' + mime + 'document.main+xml"/>' +
        '<Override PartName="/word/styles.xml" ContentType="' + mime + 'styles+xml"/></Types>'),
      part('_rels/.rels', relationship('officeDocument', documentPath)),
      part('word/_rels/document.xml.rels', relationship('styles', 'styles.xml')),
      part(documentPath, '<w:document xmlns:w="' + word + '"><w:body>' + paragraph(title, true) +
        paragraphs.map(p => paragraph(p, false)).join('') + '<w:sectPr/></w:body></w:document>'),
      part('word/styles.xml', '<w:styles xmlns:w="' + word + '">' +
        '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>')
    ]);
  }
  return { inspectDocx, extractDocxText, patchDocxParagraphs, buildDocx, crc32 };
});
