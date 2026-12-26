import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHost } from '../lib/host.mjs';
import { createIndexedDB, createLocalStorage } from '../lib/storage.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
// Expected tool count follows the plugin manifest (orchbee_review is Cindy-only).
const ghost = JSON.parse(fs.readFileSync(path.join(here, '..', '..', 'paperos', 'ghost.json'), 'utf8'));
const TOOL_COUNT = ghost.tools.filter((t) => t.name !== 'orchbee_review').length;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'paperos-h-'));

// Same scenario as paperos/test/entry.test.cjs, but through the Node host.
test('all plugin tools answer through the harness host', async () => {
  const home = tmp(), workdir = tmp();
  const h = createHost({ home, workdir, log: () => {} });
  const project = '合成测试项目', sha256 = 'a'.repeat(64), file_name = '样例.docx';
  const report = { project, report_type: 'similarity', draft_sha256: sha256 };
  const args = {
    create_project: { title: project, discipline: '管理学' }, delete_project: { title: project, confirm: true },
    set_detection_policy: { project, similarity: { platform: 'PaperPass', limit: 20 } },
    plan_batch: { lines: project + ' | 课程论文 | Word' }, external_scan: { batch: 'none', id: '01' },
    apply_research_template: { project, template: '管理学' }, batch_create_projects: { projects: [{ title: '样例二' }] },
    add_source: { project, title: '来源一' }, create_outline: { project, items: [{ title: '绪论' }] },
    add_data_dictionary: { project, variables: [{ name: 'X', definition: '示例' }] },
    register_manuscript: { project, file_name, sha256 },
    import_detection_report: { ...report, provider: '测试', report_url: 'https://example.org/report', report_date: '2026-01-01' },
    integrity_check: { project, text: '样例' }, import_sources: { project, sources: [{ title: '样例来源' }] },
    register_detection_adapter: { name: '测试', report_type: 'similarity', submit_url: 'https://example.org/', auth_mode: 'none', privacy_note: '合成测试' },
    queue_browser_detection: { ...report, platform: 'PaperPass', file_name },
    prepare_browser_detection: { project, task_id: 'missing' }, update_browser_detection: { ...report, task_id: 'missing', revision: 1, action: 'pause' },
    plan_literature_search: { jobs: [{ project, queries: ['库存'] }] }, resolve_research_skill: { discipline: '管理学' }, search_research_majors: { query: '管理学' },
    production_board: { action: 'preview', lines: project + ' | 课程论文 | Word' }, project_workspace: { action: 'list' }, project_knowledge: { project, action: 'list' },
    experience_memory: { project, action: 'list' }, project_history: { action: 'list' },
    exemplar_library: { action: 'list' }, zotero_sync: { action: 'status' }, refine_document: { text: '综上所述，见（张三[1]，2020）。' }, create_articles: { titles: ['示例'] }, manage_templates: { action: 'list' },
  };
  const names = h.tools.map((t) => t.name);
  const order = ['create_project', 'set_detection_policy', 'register_manuscript', 'queue_browser_detection', 'prepare_browser_detection', 'update_browser_detection'];
  const calls = [...order, ...names.filter((n) => !order.includes(n) && n !== 'delete_project'), 'delete_project'];
  assert.equal(calls.length, TOOL_COUNT);
  assert.ok(!names.includes('orchbee_review'));
  for (const tool of calls) {
    const schema = h.tools.find((t) => t.name === tool).parameters;
    const r = await h.callTool(tool, args[tool] || (schema?.properties?.project ? { project } : {}));
    assert.equal(r.ok, true, tool + ': ' + r.error);
    if (tool === 'prepare_browser_detection') args.update_browser_detection.revision = r.result.task.revision;
    if (tool === 'queue_browser_detection') {
      args.prepare_browser_detection.task_id = args.update_browser_detection.task_id = r.result.task.id;
      args.update_browser_detection.revision = r.result.task.revision || 0;
      args.update_browser_detection.reason = 'login';
    }
    if (tool === 'external_scan') assert.match(r.result.error, /无效批次/);
    else assert.ok(!r.result?.error, tool + ': ' + r.result?.error);
    if (tool === 'refine_document') assert.equal(r.result.revised, '因此，见（张三[1]，2020）。');
    if (tool === 'delete_project') assert.equal(r.result.deleted, project);
  }
  assert.deepEqual(await h.callTool('no_such_tool'), { ok: false, error: '未知工具：no_such_tool' });
});

test('project data survives a host restart', async () => {
  const home = tmp();
  const a = createHost({ home, log: () => {} });
  assert.equal((await a.callTool('create_project', { title: '持久化项目' })).ok, true);
  const b = createHost({ home, log: () => {} });
  const r = await b.callTool('project_workspace', { action: 'list' });
  assert.ok(JSON.stringify(r.result).includes('持久化项目'));
});

test('indexedDB shim persists committed writes and discards aborted ones', async () => {
  const dir = tmp();
  const open = (idb) => new Promise((res, rej) => { const q = idb.open('db', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  const tx = (db, fn) => new Promise((res, rej) => { const t = db.transaction('s', 'readwrite'), s = t.objectStore('s'); let out; const g = s.get('k'); g.onsuccess = () => { try { out = fn(g.result, s); } catch (e) { t.abort(); } }; t.oncomplete = () => res(out); t.onabort = () => rej(new Error('aborted')); });
  const db1 = await open(createIndexedDB(dir));
  await tx(db1, (v, s) => { s.put({ n: 1, bytes: new Uint8Array([1, 2]) }, 'k'); });
  await assert.rejects(tx(db1, (v, s) => { s.put({ n: 99 }, 'k'); throw new Error('no'); }));
  const db2 = await open(createIndexedDB(dir));
  const v = await tx(db2, (v) => v);
  assert.equal(v.n, 1);
  assert.deepEqual([...v.bytes], [1, 2]);
});

test('localStorage shim lists keys and sees writes from another process', () => {
  const file = path.join(tmp(), 'ls.json');
  const a = createLocalStorage(file), b = createLocalStorage(file);
  a.setItem('x', '1');
  assert.equal(b.getItem('x'), '1');
  assert.deepEqual(Object.keys(b), ['x']);
  b.removeItem('x');
  assert.equal(a.getItem('x'), null);
});

test('MCP server speaks JSON-RPC over stdio', async () => {
  const child = spawn(process.execPath, [path.join(here, '..', 'bin', 'paperos-mcp.mjs')], { env: { ...process.env, PAPEROS_HOME: tmp() }, stdio: ['pipe', 'pipe', 'pipe'] });
  const replies = new Map();
  let buf = '';
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); replies.get(m.id)?.(m); } });
  let id = 0;
  const rpc = (method, params) => new Promise((res) => { const n = ++id; replies.set(n, res); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n'); });
  try {
    const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } });
    assert.equal(init.result.protocolVersion, '2025-06-18');
    assert.equal(init.result.serverInfo.name, 'paperos');
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    const list = await rpc('tools/list', {});
    assert.equal(list.result.tools.length, TOOL_COUNT);
    for (const t of list.result.tools) assert.equal(t.inputSchema.type, 'object', t.name);
    const call = await rpc('tools/call', { name: 'catalog', arguments: {} });
    assert.equal(call.result.isError, false);
    assert.ok(JSON.parse(call.result.content[0].text));
    const bad = await rpc('tools/call', { name: 'nope', arguments: {} });
    assert.equal(bad.result.isError, true);
    const prompts = await rpc('prompts/list', {});
    assert.ok(prompts.result.prompts.some((p) => p.name === 'paperos-writing'));
    const got = await rpc('prompts/get', { name: 'paperos-writing' });
    assert.match(got.result.messages[0].content.text, /脚本目录/);
    const res = await rpc('resources/read', { uri: 'paperos://skills/paperos-audit' });
    assert.match(res.result.contents[0].text, /paperos-audit/);
    assert.equal((await rpc('bogus/method', {})).error.code, -32601);
  } finally { child.kill(); }
});

test('zotero_sync status works without keys or network', async () => {
  const h = createHost({ home: tmp(), log: () => {} });
  const r = await h.callTool('zotero_sync', { action: 'status' });
  assert.equal(r.ok, true);
});

test('HTTP transport requires the bearer token and serves tools', async () => {
  const { serveHttp } = await import('../lib/mcp.mjs');
  const { server, endpoint, token } = await serveHttp({ home: tmp(), port: 0, token: 'x'.repeat(40), log: () => {} });
  const post = (body, auth = 'Bearer ' + token) => fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(auth ? { Authorization: auth } : {}) }, body: JSON.stringify(body) });
  try {
    assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, null)).status, 401);
    assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, 'Bearer wrong')).status, 401);
    assert.equal((await fetch(endpoint, { headers: { Authorization: 'Bearer ' + token } })).status, 405);
    const init = await (await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '0' } } })).json();
    assert.equal(init.result.protocolVersion, '2025-03-26');
    assert.equal((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
    const list = await (await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).json();
    assert.equal(list.result.tools.length, TOOL_COUNT);
    const call = await (await post({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'create_project', arguments: { title: 'HTTP 项目' } } })).json();
    assert.equal(call.result.isError, false);
  } finally { server.close(); }
});

test('pack-skills writes valid zips with SKILL.md at the root', async () => {
  const { zip } = await import('../lib/zip.mjs');
  const zlib = await import('node:zlib');
  const buf = zip([{ name: 'SKILL.md', data: Buffer.from('---\nname: t\n---\n' + 'x'.repeat(500)) }]);
  assert.equal(buf.readUInt32LE(0), 0x04034b50);
  const nameLen = buf.readUInt16LE(26), size = buf.readUInt32LE(18);
  assert.equal(buf.slice(30, 30 + nameLen).toString(), 'SKILL.md');
  const body = buf.slice(30 + nameLen, 30 + nameLen + size);
  assert.match(zlib.inflateRawSync(body).toString(), /^---\nname: t/);
});

test('archive restores the original bytes after restart', async () => {
  const opts = { home: tmp(), workdir: tmp() }, project = '归档测试';
  const host = createHost(opts);
  await host.callTool('create_project', { title: project });
  const file = path.join(opts.workdir, 'report.docx');
  fs.writeFileSync(file, 'original');
  const saved = await host.callTool('project_knowledge', { project, action: 'register_file', path: 'report.docx' });
  const file_id = saved.result.saved[0].id;
  fs.unlinkSync(file);
  const next = createHost(opts);
  const restored = await next.callTool('project_knowledge', { project, action: 'restore_file', file_id });
  assert.equal(fs.readFileSync(path.join(opts.workdir, restored.result.path), 'utf8'), 'original');
  const history = await next.callTool('project_history', { action: 'list' });
  assert.equal(history.result.mode, 'JSON');
  assert.ok(history.result.rows.length >= 2);
});
