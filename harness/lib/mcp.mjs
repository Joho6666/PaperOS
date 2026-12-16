// Minimal MCP (Model Context Protocol) stdio server exposing PaperOS tools,
// with the plugin's skills as prompts and resources. No external dependencies.
import readline from 'node:readline';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createHost, listSkills } from './host.mjs';

const SUPPORTED = ['2025-06-18', '2025-03-26', '2024-11-05'];

function skillText(s) {
  return s.text + '\n\n---\n本 Skill 的脚本目录（绝对路径）：' + s.dir + '\n运行其中的 Python 脚本时请使用该目录下的文件。';
}

export function createMcpServer(host, { name = 'paperos', version } = {}) {
  const skills = listSkills(host.pluginDir);
  const m = host.manifest;
  const instructions = [m.description, m.whenToUse, '数据保存在 ' + host.home + '；文件类工具以 ' + host.workdir + ' 为工作目录。'].filter(Boolean).join('\n\n');

  const handlers = {
    initialize: (p) => ({
      protocolVersion: SUPPORTED.includes(p?.protocolVersion) ? p.protocolVersion : SUPPORTED[0],
      capabilities: { tools: { listChanged: false }, prompts: { listChanged: false }, resources: { listChanged: false } },
      serverInfo: { name, title: m.name, version: version || m.version },
      instructions,
    }),
    ping: () => ({}),
    'tools/list': () => ({
      tools: m.tools.map((t) => ({ name: t.name, description: t.description || '', inputSchema: { type: 'object', properties: {}, ...(t.parameters || {}) } })),
    }),
    'tools/call': async (p) => {
      const r = await host.callTool(p?.name, p?.arguments || {});
      const text = r.ok ? JSON.stringify(r.result ?? null, null, 1) : String(r.error);
      return { content: [{ type: 'text', text }], isError: !r.ok };
    },
    'prompts/list': () => ({ prompts: skills.map((s) => ({ name: s.name, description: s.description })) }),
    'prompts/get': (p) => {
      const s = skills.find((x) => x.name === p?.name);
      if (!s) throw Object.assign(new Error('未知 prompt：' + p?.name), { code: -32602 });
      return { description: s.description, messages: [{ role: 'user', content: { type: 'text', text: skillText(s) } }] };
    },
    'resources/list': () => ({
      resources: skills.map((s) => ({ uri: 'paperos://skills/' + s.name, name: s.name, description: s.description, mimeType: 'text/markdown' })),
    }),
    'resources/read': (p) => {
      const s = skills.find((x) => 'paperos://skills/' + x.name === p?.uri);
      if (!s) throw Object.assign(new Error('未知资源：' + p?.uri), { code: -32002 });
      return { contents: [{ uri: p.uri, mimeType: 'text/markdown', text: skillText(s) }] };
    },
  };

  async function handle(msg) {
    if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return msg && 'id' in msg ? { jsonrpc: '2.0', id: msg.id ?? null, error: { code: -32600, message: 'Invalid Request' } } : null;
    }
    const isRequest = 'id' in msg && msg.id !== null;
    const fn = handlers[msg.method];
    if (!isRequest) return null; // notifications (initialized, cancelled, ...)
    if (!fn) return { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'Method not found: ' + msg.method } };
    try {
      return { jsonrpc: '2.0', id: msg.id, result: await fn(msg.params) };
    } catch (e) {
      return { jsonrpc: '2.0', id: msg.id, error: { code: e.code || -32603, message: String(e.message || e) } };
    }
  }
  return { handle };
}

export function serveStdio(opts = {}) {
  const host = createHost(opts);
  const server = createMcpServer(host, opts);
  const out = (o) => { if (o) process.stdout.write(JSON.stringify(o) + '\n'); };
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { return out({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
    const batch = Array.isArray(msg) ? msg : [msg];
    Promise.all(batch.map((x) => server.handle(x))).then((rs) => {
      const res = rs.filter(Boolean);
      if (res.length) out(Array.isArray(msg) ? res : res[0]);
    });
  });
  rl.on('close', () => process.exit(0));
  process.stderr.write(`[paperos-mcp] ${host.manifest.name} ${host.manifest.version} 已启动（${host.tools.length} 个工具，数据目录 ${host.home}）\n`);
  return host;
}

// Access token for the HTTP transport: PAPEROS_MCP_TOKEN, else one generated
// once and kept in the data folder so connector settings stay valid.
export function httpToken(home) {
  if (process.env.PAPEROS_MCP_TOKEN) return process.env.PAPEROS_MCP_TOKEN;
  const file = path.join(home, 'http-token');
  try { const t = fs.readFileSync(file, 'utf8').trim(); if (t.length >= 32) return t; } catch {}
  const t = crypto.randomBytes(24).toString('hex');
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(file, t, { mode: 0o600 });
  return t;
}

// Streamable HTTP transport (stateless, JSON responses) for harnesses whose
// connectors only accept a URL, such as 豆包工作 custom connectors.
export function serveHttp(opts = {}) {
  const host = createHost(opts);
  const server = createMcpServer(host, opts);
  const token = opts.token || httpToken(host.home);
  const bind = opts.bind || '127.0.0.1';
  const port = Number(opts.port ?? 7311);
  const MAX = 10 * 1024 * 1024;
  const expected = Buffer.from('Bearer ' + token);
  const authorized = (req) => {
    const got = Buffer.from(String(req.headers.authorization || ''));
    return got.length === expected.length && crypto.timingSafeEqual(got, expected);
  };
  const send = (res, code, body, headers = {}) => {
    res.writeHead(code, { 'Content-Type': 'application/json', ...headers });
    res.end(body === undefined ? '' : JSON.stringify(body));
  };

  const httpServer = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/health' && req.method === 'GET') return send(res, 200, { ok: true });
    if (url.pathname !== '/mcp') return send(res, 404, { error: 'not found' });
    if (!authorized(req)) return send(res, 401, { error: 'unauthorized' }, { 'WWW-Authenticate': 'Bearer' });
    if (req.method !== 'POST') return send(res, 405, { error: 'method not allowed' }, { Allow: 'POST' });
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX) { send(res, 413, { error: 'payload too large' }); req.destroy(); } else chunks.push(c); });
    req.on('end', async () => {
      if (res.headersSent) return;
      let msg;
      try { msg = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { return send(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
      const batch = Array.isArray(msg) ? msg : [msg];
      const out = (await Promise.all(batch.map((x) => server.handle(x)))).filter(Boolean);
      if (!out.length) return send(res, 202);
      send(res, 200, Array.isArray(msg) ? out : out[0]);
    });
  });
  return new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(port, bind, () => {
      const addr = httpServer.address();
      const endpoint = `http://${bind.includes(':') ? '[' + bind + ']' : bind}:${addr.port}/mcp`;
      process.stderr.write(`[paperos-mcp] HTTP 已启动：${endpoint}\n[paperos-mcp] 请求头 Authorization: Bearer <令牌>（令牌见 ${path.join(host.home, 'http-token')}，或用 PAPEROS_MCP_TOKEN 指定）\n`);
      resolve({ host, server: httpServer, endpoint, token });
    });
  });
}
