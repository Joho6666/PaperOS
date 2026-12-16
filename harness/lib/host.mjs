// Runs the unmodified PaperOS Cindy plugin (main.js + ghost.json) inside Node by
// providing the host APIs it expects. Every agent harness adapter (MCP, CLI)
// goes through createHost().callTool().
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createArchive, createLocalStorage, createLocks, createIndexedDB } from './storage.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

export function findPluginDir() {
  const candidates = [process.env.PAPEROS_PLUGIN_DIR, path.join(here, '..', 'plugin'), path.join(here, '..', '..', 'paperos')];
  for (const c of candidates) if (c && fs.existsSync(path.join(c, 'ghost.json')) && fs.existsSync(path.join(c, 'main.js'))) return path.resolve(c);
  throw new Error('找不到 PaperOS 插件目录（需要 ghost.json 与 main.js）。可用环境变量 PAPEROS_PLUGIN_DIR 指定。');
}

export function dataHome() {
  return path.resolve(process.env.PAPEROS_HOME || path.join(os.homedir(), '.paperos'));
}

// Secret "zotero_api_key" is read from PAPEROS_ZOTERO_API_KEY, then ZOTERO_API_KEY.
export function secretValue(key) {
  const k = key.toUpperCase();
  return process.env['PAPEROS_' + k] || process.env[k] || '';
}

function hostAllowed(manifest, url) {
  const u = new URL(url);
  return (manifest.network?.hosts || []).some((h) => {
    if (/^https?:\/\//.test(h)) { const o = new URL(h); return o.origin === u.origin; }
    return u.protocol === 'https:' && u.hostname === h;
  });
}

function inside(root, rel) {
  const p = path.resolve(root, String(rel || ''));
  const r = path.resolve(root);
  if (p !== r && !p.startsWith(r + path.sep)) throw new Error('路径超出工作目录：' + rel);
  return p;
}

export function createHost(opts = {}) {
  const pluginDir = opts.pluginDir || findPluginDir();
  const home = opts.home || dataHome();
  const workdir = path.resolve(opts.workdir || process.env.PAPEROS_WORKDIR || process.cwd());
  const log = opts.log || ((...a) => process.stderr.write(a.map(String).join(' ') + '\n'));
  const manifest = JSON.parse(fs.readFileSync(path.join(pluginDir, 'ghost.json'), 'utf8'));
  // The standalone host has no Cindy Node worker or opt-in settings page.
  manifest.tools = manifest.tools.filter(t => t.name !== 'orchbee_review');
  fs.mkdirSync(home, { recursive: true });

  const pending = new Map();
  let handler = null;

  const noTasks = async () => {
    throw new Error('当前环境没有 Cindy 子任务接口：批量画布派发与后台 AI 任务仅在 Cindy 中可用。请改为在当前对话中按 plan_batch 方案逐项完成。');
  };

  const cindy = {
    library: createArchive(home),
    onHostMessage(fn) { handler = fn; },
    send(msg) {
      if (msg?.type === 'tool-result' && pending.has(msg.callId)) {
        const p = pending.get(msg.callId); pending.delete(msg.callId); p(msg);
      }
    },
    async fetch({ url, method = 'GET', headers = {}, body, timeoutMs = 30000 }) {
      try {
        if (!hostAllowed(manifest, url)) return { ok: false, error: { message: '插件未声明此网络地址：' + url } };
        const h = { ...headers };
        const host = new URL(url).hostname;
        for (const s of manifest.network?.secrets || []) {
          if (!s.inject || !(s.inject.hosts || []).includes(host)) continue;
          const v = secretValue(s.key);
          if (v) h[s.inject.header] = (s.inject.format || '{value}').replace('{value}', v);
        }
        const r = await fetch(url, { method, headers: h, body, signal: AbortSignal.timeout(timeoutMs) });
        const text = await r.text();
        return { ok: true, status: r.status, headers: Object.fromEntries(r.headers), body: text, truncated: false };
      } catch (e) {
        return { ok: false, error: { message: e?.name === 'TimeoutError' ? '请求超时：' + url : String(e?.message || e) } };
      }
    },
    async fs({ op, path: rel, root = 'workdir', content, encoding }) {
      const base = root === 'workdir' ? workdir : path.join(home, 'files');
      try {
        const p = inside(base, rel);
        if (op === 'read') {
          if (!fs.existsSync(p)) return { ok: false, message: '文件不存在：' + rel };
          return { ok: true, content: fs.readFileSync(p, encoding === 'base64' ? 'base64' : 'utf8') };
        }
        if (op === 'write') {
          fs.mkdirSync(path.dirname(p), { recursive: true });
          fs.writeFileSync(p, encoding === 'base64' ? Buffer.from(String(content), 'base64') : String(content ?? ''));
          return { ok: true };
        }
        if (op === 'list') {
          if (!fs.existsSync(p)) return { ok: true, entries: [] };
          return { ok: true, entries: fs.readdirSync(p, { withFileTypes: true }).map((d) => ({ name: d.name, type: d.isDirectory() ? 'directory' : 'file' })) };
        }
        if (op === 'stat') {
          if (!fs.existsSync(p)) return { ok: false, message: '文件不存在：' + rel };
          const st = fs.statSync(p); return { ok: true, size: st.size, type: st.isDirectory() ? 'directory' : 'file', mtime: st.mtimeMs };
        }
        if (op === 'delete') { fs.rmSync(p, { force: true }); return { ok: true }; }
        return { ok: false, message: '不支持的文件操作：' + op };
      } catch (e) { return { ok: false, message: String(e.message || e) }; }
    },
    tasks: {
      async capabilities() { return { operations: [], messageAttachments: false }; },
      create: noTasks, send: noTasks, getRun: noTasks, readMessages: noTasks, open: noTasks,
    },
  };

  const realFetch = globalThis.fetch;
  const pageFetch = async (input, init) => {
    if (input === '/secrets') {
      const list = (manifest.network?.secrets || []).map((s) => ({ key: s.key, label: s.label, saved: !!secretValue(s.key) }));
      return new Response(JSON.stringify(list), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return realFetch(input, init);
  };

  const timer = (fn) => (...a) => { const t = fn(...a); t?.unref?.(); return t; };
  const sandboxConsole = { log: log, info: log, warn: log, error: log, debug: () => {} };
  const ctx = vm.createContext({
    console: sandboxConsole, cindy,
    localStorage: createLocalStorage(path.join(home, 'localStorage.json')),
    indexedDB: createIndexedDB(path.join(home, 'indexeddb')),
    navigator: { locks: createLocks(), userAgent: 'PaperOS-Harness' },
    BroadcastChannel: class { constructor(n) { this.name = n; this.onmessage = null; } postMessage() {} close() {} addEventListener() {} removeEventListener() {} },
    fetch: pageFetch, Response, Request, Headers, FormData, Blob, File,
    URL, URLSearchParams, TextEncoder, TextDecoder, AbortController, AbortSignal,
    crypto: globalThis.crypto, structuredClone, atob, btoa, queueMicrotask,
    setTimeout: timer(setTimeout), clearTimeout, setInterval: timer(setInterval), clearInterval,
  });
  ctx.globalThis = ctx; ctx.self = ctx;
  vm.runInContext(fs.readFileSync(path.join(pluginDir, 'main.js'), 'utf8'), ctx, { filename: 'paperos/main.js' });
  if (!handler) throw new Error('PaperOS main.js 未注册工具处理器');

  let seq = 0;
  async function callTool(name, args = {}, { timeoutMs = 600000 } = {}) {
    if (!manifest.tools.some((t) => t.name === name)) return { ok: false, error: '未知工具：' + name };
    const callId = 'h' + Date.now().toString(36) + '-' + (++seq);
    const result = new Promise((resolve) => pending.set(callId, resolve));
    const timeout = new Promise((resolve) => { const t = setTimeout(() => resolve({ ok: false, error: '工具执行超时：' + name }), timeoutMs); t.unref(); });
    try {
      await handler({ type: 'tool-call', tool: name, callId, args: args || {} });
    } catch (e) {
      pending.delete(callId);
      return { ok: false, error: String(e?.message || e) };
    }
    const r = await Promise.race([result, timeout]);
    pending.delete(callId);
    if (name === 'project_history' && r.result?.mode) r.result.mode = 'JSON';
    return r.ok ? { ok: true, result: r.result } : { ok: false, error: r.error || r.message || '工具执行失败' };
  }

  return { manifest, pluginDir, home, workdir, tools: manifest.tools, callTool };
}

// Plugin skills (SKILL.md + scripts) shipped inside the plugin folder.
export function listSkills(pluginDir) {
  const dir = path.join(pluginDir, 'skills');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, 'SKILL.md'))).map((d) => {
    const file = path.join(dir, d.name, 'SKILL.md');
    const text = fs.readFileSync(file, 'utf8');
    const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] || '';
    const get = (k) => new RegExp('^' + k + ':\\s*(.*)$', 'm').exec(fm)?.[1]?.trim() || '';
    return { name: get('name') || d.name, description: get('description'), dir: path.join(dir, d.name), file, text };
  });
}
