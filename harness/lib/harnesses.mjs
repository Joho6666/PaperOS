// How to register the PaperOS MCP server in mainstream agent harnesses.
// Each entry yields a ready-to-run command or a config snippet; nothing here
// writes into another application's config by itself.
import os from 'node:os';
import path from 'node:path';

const home = os.homedir();
const win = process.platform === 'win32';
const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');

function claudeDesktopConfig() {
  if (win) return path.join(appData, 'Claude', 'claude_desktop_config.json');
  if (process.platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
  return path.join(home, '.config', 'Claude', 'claude_desktop_config.json');
}

const q = (s) => (/[\s"]/.test(s) ? JSON.stringify(s) : s);
const mcpServers = (cmd, args, env) => JSON.stringify({ mcpServers: { paperos: { command: cmd, args, ...(env ? { env } : {}) } } }, null, 2);

export function harnesses(serverPath) {
  const cmd = process.execPath.includes('node') ? 'node' : process.execPath;
  const args = [serverPath];
  const line = [cmd, ...args].map(q).join(' ');
  const tomlArgs = '[' + args.map((a) => JSON.stringify(a)).join(', ') + ']';
  return [
    { id: 'claude-code', name: 'Claude Code', kind: 'command', text: `claude mcp add paperos --scope user -- ${line}` },
    { id: 'codex', name: 'OpenAI Codex CLI / IDE', kind: 'command', text: `codex mcp add paperos -- ${line}`,
      alt: { file: path.join(home, '.codex', 'config.toml'), text: `[mcp_servers.paperos]\ncommand = "${cmd}"\nargs = ${tomlArgs}\nstartup_timeout_sec = 30` } },
    { id: 'gemini', name: 'Gemini CLI', kind: 'command', text: `gemini mcp add --scope user paperos ${line}`,
      alt: { file: path.join(home, '.gemini', 'settings.json'), text: mcpServers(cmd, args) } },
    { id: 'cursor', name: 'Cursor', kind: 'file', file: path.join(home, '.cursor', 'mcp.json'), text: mcpServers(cmd, args) },
    { id: 'windsurf', name: 'Windsurf', kind: 'file', file: path.join(home, '.codeium', 'windsurf', 'mcp_config.json'), text: mcpServers(cmd, args) },
    { id: 'vscode', name: 'VS Code (GitHub Copilot Agent)', kind: 'file', file: '<工作区>/.vscode/mcp.json',
      text: JSON.stringify({ servers: { paperos: { type: 'stdio', command: cmd, args } } }, null, 2) },
    { id: 'opencode', name: 'OpenCode', kind: 'file', file: path.join(home, '.config', 'opencode', 'opencode.json'),
      text: JSON.stringify({ $schema: 'https://opencode.ai/config.json', mcp: { paperos: { type: 'local', command: [cmd, ...args], enabled: true } } }, null, 2) },
    { id: 'claude-desktop', name: 'Claude Desktop', kind: 'file', file: claudeDesktopConfig(), text: mcpServers(cmd, args) },
    { id: 'cline', name: 'Cline / Roo Code', kind: 'file', file: 'Cline 面板 → MCP Servers → Configure → cline_mcp_settings.json', text: mcpServers(cmd, args) },
    { id: 'kiro', name: 'Kiro', kind: 'file', file: path.join(home, '.kiro', 'settings', 'mcp.json'), text: mcpServers(cmd, args) },
    { id: 'trae', name: 'Trae', kind: 'file', file: 'Trae → 设置 → MCP → 手动添加', text: mcpServers(cmd, args) },
    { id: 'qoder', name: 'Qoder（IDE 与 qodercli）', kind: 'file', file: path.join(home, '.qoder', 'settings.json'), text: typedServers(cmd, args) },
    { id: 'workbuddy', name: 'WorkBuddy', kind: 'file', file: path.join(home, '.workbuddy', 'mcp.json'), text: typedServers(cmd, args) },
    { id: 'workbuddy-ai', name: 'WorkBuddy AI（国际版）', kind: 'file', file: path.join(home, '.workbuddy-ai', 'mcp.json'), text: typedServers(cmd, args) },
    { id: 'codebuddy', name: 'CodeBuddy', kind: 'file', file: path.join(home, '.codebuddy', '.mcp.json'), text: typedServers(cmd, args) },
    { id: 'deepseek', name: 'DeepSeek Harness（dsh）', kind: 'file', file: path.join(home, '.dsh', 'profiles', '<desktop|web|…>', 'cordis.patch.yml'),
      text: dshPatch(cmd, args),
      note: '要用的每个配置档各追加一次；也可以把这段存成 paperos.yml，启动时用 dsh <配置档> --patch paperos.yml 临时加载，不改配置档。配置档需已安装与 dsh 同版本的 MCP 客户端：dsh plugin --profile <配置档> add @deepseek-ai/dsh-mcp-client@<dsh --version>。保存后配置热加载，dsh web/desktop 未生效时重启。工具名形如 mcp__paperos__catalog。Skill 包可用 paperos install-skills deepseek 安装到 ~/.dsh/skills。' },
    { id: 'doubao', name: '豆包工作（自定义连接器）', kind: 'http',
      text: '1. 运行：paperos mcp --http（保持运行）\n2. 豆包 → 技能 · 连接器 · 伙伴 → 新建 → 新建自定义连接器\n   名称：paperos\n   传输类型：HTTP\n   服务地址：http://127.0.0.1:7311/mcp\n   自定义请求头：Authorization = Bearer <运行 paperos token 查看>\n3. 技能：paperos pack-skills <输出目录>，再在「我的技能 → 新建 → 上传技能」逐个上传生成的 ZIP',
      note: '豆包工作的连接器只接受 HTTP 地址。若连接器由豆包云端发起请求，将无法访问本机地址，此时只能使用上传的技能。' },
    { id: 'other', name: '其他支持 MCP 的工具', kind: 'file', file: '对应工具的 MCP 配置（stdio 方式）', text: mcpServers(cmd, args) },
  ];
}

const typedServers = (cmd, args) => JSON.stringify({ mcpServers: { paperos: { type: 'stdio', command: cmd, args } } }, null, 2);

function dshPatch(cmd, args) {
  const y = (s) => "'" + String(s).replaceAll("'", "''") + "'";
  return [
    '- insert:',
    '    - id: mcp-paperos',
    "      name: '@deepseek-ai/dsh-mcp-client'",
    '      config:',
    '        serverName: paperos',
    '        transport: stdio',
    '        command: ' + y(cmd),
    '        args: [' + args.map(y).join(', ') + ']',
    '        toolCallTimeoutMs: 600000',
  ].join('\n');
}

// Common user-level skill folders, for harnesses that read SKILL.md packs.
export function skillDirs() {
  return {
    'claude-code': path.join(home, '.claude', 'skills'),
    codex: path.join(home, '.codex', 'skills'),
    agents: path.join(home, '.agents', 'skills'),
    qoder: path.join(home, '.qoder', 'skills'),
    workbuddy: path.join(home, '.workbuddy', 'skills'),
    'workbuddy-ai': path.join(home, '.workbuddy-ai', 'skills'),
    codebuddy: path.join(home, '.codebuddy', 'skills'),
    deepseek: path.join(home, '.dsh', 'skills'),
  };
}
