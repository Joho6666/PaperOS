#!/usr/bin/env node
// PaperOS command line: call plugin tools, read skills, run the MCP server,
// and print setup steps for agent harnesses.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHost, findPluginDir, dataHome, listSkills, secretValue } from '../lib/host.mjs';
import { serveStdio, serveHttp, httpToken } from '../lib/mcp.mjs';
import { zip, folderEntries } from '../lib/zip.mjs';
import { harnesses, skillDirs } from '../lib/harnesses.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const serverPath = path.join(here, 'paperos-mcp.mjs');
const cliPath = fileURLToPath(import.meta.url);
const [cmd, ...rest] = process.argv.slice(2);
const print = (o) => process.stdout.write((typeof o === 'string' ? o : JSON.stringify(o, null, 2)) + '\n');
const fail = (msg) => { process.stderr.write(msg + '\n'); process.exit(1); };
const flag = (name) => { const i = rest.indexOf('--' + name); return i < 0 ? undefined : (rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[i + 1] : true); };
const mainSkill = () => fs.readFileSync(path.join(here, '..', 'skill', 'SKILL.md'), 'utf8').replaceAll('{{PAPEROS_CLI}}', cliPath.replaceAll('\\', '/'));

function readArgs(s) {
  if (s === undefined) return {};
  let text = s;
  if (s === '-') text = fs.readFileSync(0, 'utf8');
  else if (s.startsWith('@')) text = fs.readFileSync(s.slice(1), 'utf8');
  try { return JSON.parse(text.replace(/^﻿/, '')); } catch (e) { fail('参数不是合法 JSON：' + e.message); }
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const d of fs.readdirSync(src, { withFileTypes: true })) {
    if (d.name === '__pycache__') continue;
    const a = path.join(src, d.name), b = path.join(dst, d.name);
    d.isDirectory() ? copyDir(a, b) : fs.copyFileSync(a, b);
  }
}

const help = `PaperOS 跨 Agent 工具

用法：
  paperos tools                     列出全部工具
  paperos schema <工具>              查看工具参数
  paperos call <工具> [JSON|@文件|-]  调用工具，输出 JSON
  paperos skills                    列出配套 Skill
  paperos skill <名称>               输出 Skill 正文
  paperos mcp                       以 stdio 方式运行 MCP 服务器
  paperos mcp --http [--port 7311] [--bind 127.0.0.1]
                                    以 HTTP 方式运行（豆包工作等只接受地址的工具）
  paperos token                     显示 HTTP 方式的访问令牌
  paperos setup [工具 id]            显示接入各 Agent 工具的方法
  paperos install-skills <目标>      安装 Skill 包；目标为 claude-code、codex、agents、qoder、
                                    workbuddy、workbuddy-ai、codebuddy 或目录路径
  paperos pack-skills <输出目录>      把每个 Skill 打成 ZIP（用于豆包工作等上传安装）
  paperos doctor                    检查运行环境

环境变量：
  PAPEROS_HOME        数据目录（默认 ~/.paperos）
  PAPEROS_WORKDIR     文件类工具的工作目录（默认当前目录）
  PAPEROS_ZOTERO_API_KEY / PAPEROS_ORIGINALITY_API_KEY   可选密钥
  PAPEROS_MCP_TOKEN   HTTP 方式的访问令牌（默认自动生成并保存在数据目录）`;

switch (cmd) {
  case 'tools': {
    const h = createHost();
    for (const t of h.tools) print(`${t.name}\n    ${(t.description || '').replace(/\s+/g, ' ')}`);
    break;
  }
  case 'schema': {
    const h = createHost();
    const t = h.tools.find((x) => x.name === rest[0]);
    if (!t) fail('未知工具：' + rest[0] + '。用 paperos tools 查看全部工具。');
    print({ name: t.name, description: t.description, parameters: t.parameters });
    break;
  }
  case 'call': {
    if (!rest[0]) fail('用法：paperos call <工具> [JSON|@文件|-]');
    const h = createHost();
    const r = await h.callTool(rest[0], readArgs(rest[1]));
    if (r.ok) print(r.result ?? null); else { print({ error: r.error }); process.exitCode = 1; }
    break;
  }
  case 'skills': {
    for (const s of listSkills(findPluginDir())) print(`${s.name}\n    ${s.description}`);
    break;
  }
  case 'skill': {
    const s = listSkills(findPluginDir()).find((x) => x.name === rest[0]);
    if (!s) fail('未知 Skill：' + rest[0]);
    print(s.text + '\n\n---\n脚本目录：' + s.dir);
    break;
  }
  case 'mcp':
    if (flag('http')) await serveHttp({ port: flag('port') === undefined ? 7311 : Number(flag('port')), bind: typeof flag('bind') === 'string' ? flag('bind') : '127.0.0.1' });
    else serveStdio();
    break;
  case 'token':
    print(httpToken(dataHome()));
    break;
  case 'pack-skills': {
    if (!rest[0]) fail('用法：paperos pack-skills <输出目录>');
    const out = path.resolve(rest[0]);
    fs.mkdirSync(out, { recursive: true });
    const made = [];
    const write = (name, entries) => { const f = path.join(out, name + '.zip'); fs.writeFileSync(f, zip(entries)); made.push(f); };
    write('paperos', [{ name: 'SKILL.md', data: Buffer.from(mainSkill()) }]);
    for (const s of listSkills(findPluginDir())) write(s.name, folderEntries(s.dir));
    print('已生成：\n' + made.join('\n'));
    break;
  }
  case 'setup': {
    const list = harnesses(serverPath);
    const pick = rest[0] ? list.filter((x) => x.id === rest[0]) : list;
    if (!pick.length) fail('未知工具 id。可选：' + list.map((x) => x.id).join(', '));
    for (const x of pick) {
      print(`\n## ${x.name}  (${x.id})`);
      if (x.kind === 'command') print('运行：\n  ' + x.text + (x.alt ? `\n或写入 ${x.alt.file}：\n${x.alt.text}` : ''));
      else if (x.kind === 'http') print(x.text);
      else print(`写入 ${x.file}（合并到已有内容中）：\n${x.text}`);
      if (x.note) print('说明：' + x.note);
    }
    print('\n只支持 Skill、不支持 MCP 的工具：paperos install-skills <目标>');
    break;
  }
  case 'install-skills': {
    if (!rest[0]) fail('用法：paperos install-skills <' + Object.keys(skillDirs()).join('|') + '|目录>');
    const target = path.resolve(skillDirs()[rest[0]] || rest[0]);
    const pluginDir = findPluginDir();
    const main = mainSkill();
    fs.mkdirSync(path.join(target, 'paperos'), { recursive: true });
    fs.writeFileSync(path.join(target, 'paperos', 'SKILL.md'), main);
    const names = ['paperos'];
    for (const s of listSkills(pluginDir)) { copyDir(s.dir, path.join(target, s.name)); names.push(s.name); }
    print(`已安装到 ${target}：${names.join('、')}`);
    break;
  }
  case 'doctor': {
    const checks = [];
    const ok = (name, pass, note = '') => checks.push(`${pass ? '✔' : '✘'} ${name}${note ? '：' + note : ''}`);
    const major = Number(process.versions.node.split('.')[0]);
    ok('Node.js ≥ 18', major >= 18, process.versions.node);
    let h;
    try { h = createHost(); ok('加载 PaperOS 插件', true, `${h.manifest.version}，${h.tools.length} 个工具，${h.pluginDir}`); }
    catch (e) { ok('加载 PaperOS 插件', false, e.message); }
    ok('数据目录', true, dataHome());
    if (h) {
      const r = await h.callTool('catalog', {});
      ok('工具调用（catalog）', r.ok, r.ok ? '' : r.error);
      for (const s of h.manifest.network?.secrets || []) ok(s.label, true, secretValue(s.key) ? '已配置' : '未配置（可选）');
    }
    try { const r = await fetch('http://127.0.0.1:23119/connector/ping', { signal: AbortSignal.timeout(2000) }); ok('本机 Zotero', r.ok, '运行中'); }
    catch { ok('本机 Zotero', false, '未运行（可选）'); }
    print(checks.join('\n'));
    break;
  }
  case undefined: case 'help': case '-h': case '--help':
    print(help);
    break;
  default:
    fail('未知命令：' + cmd + '\n\n' + help);
}
