# PaperOS 跨 Agent 版

在 Claude Code、Codex、Gemini CLI、DeepSeek Harness、Qoder、WorkBuddy、CodeBuddy、豆包工作、Cursor、OpenCode、VS Code Copilot、Claude Desktop、Cline、Windsurf、Kiro、Trae 等 Agent 工具中使用 PaperOS 论文工作台。

它直接运行与 Cindy 插件相同的 `paperos/main.js`，提供同样的 47 个工具。Cindy 插件的源码保持不变，两边的工具行为一致。

## 接入方式

| 方式 | 适用 | 入口 |
|---|---|---|
| MCP 服务器（stdio） | 所有支持本机 MCP 的 Agent 工具（推荐） | `bin/paperos-mcp.mjs` |
| MCP 服务器（HTTP） | 只接受连接地址的工具，如豆包工作 | `paperos mcp --http` |
| Skill 包 + 命令行 | 能读 `SKILL.md`、能执行命令，但不接 MCP 的工具 | `paperos install-skills` |
| 命令行 | 脚本、CI 或手动调用 | `bin/paperos.mjs call …` |

只需要 Node.js 18 或更高版本，没有其他 npm 依赖。

## 快速开始

```bash
git clone https://github.com/Joho6666/PaperOS
cd PaperOS/harness
node bin/paperos.mjs doctor        # 检查环境
node bin/paperos.mjs setup         # 显示各 Agent 工具的接入命令或配置
```

`setup` 会按本机的实际路径生成命令。常用的几种：

```bash
# Claude Code
claude mcp add paperos --scope user -- node /绝对路径/PaperOS/harness/bin/paperos-mcp.mjs
# Codex
codex mcp add paperos -- node /绝对路径/PaperOS/harness/bin/paperos-mcp.mjs
# Gemini CLI
gemini mcp add --scope user paperos node /绝对路径/PaperOS/harness/bin/paperos-mcp.mjs
```

其余工具用 `node bin/paperos.mjs setup <id>` 查看：

| 工具 | id | 写入位置 |
|---|---|---|
| Qoder（IDE 与 qodercli） | `qoder` | `~/.qoder/settings.json` 的 `mcpServers` |
| WorkBuddy / WorkBuddy AI | `workbuddy` / `workbuddy-ai` | `~/.workbuddy/mcp.json` / `~/.workbuddy-ai/mcp.json` |
| CodeBuddy | `codebuddy` | `~/.codebuddy/.mcp.json` |
| DeepSeek Harness（dsh） | `deepseek` | `~/.dsh/profiles/<配置档>/cordis.patch.yml`，或启动时 `--patch paperos.yml`；以 `@deepseek-ai/dsh-mcp-client` 插件接入 |
| 豆包工作 | `doubao` | 自定义连接器（HTTP），见下文 |
| Cursor、Windsurf、Claude Desktop、Cline、Kiro、Trae | `cursor` 等 | 通用 `mcpServers` JSON |
| VS Code、OpenCode | `vscode`、`opencode` | 各自格式 |

### 豆包工作

豆包工作的自定义连接器只能填 HTTP 地址：

```bash
node bin/paperos.mjs mcp --http          # 监听 http://127.0.0.1:7311/mcp，保持运行
node bin/paperos.mjs token               # 查看访问令牌
node bin/paperos.mjs pack-skills ./zips  # 把 Skill 打成 ZIP
```

在豆包「技能 · 连接器 · 伙伴 → 新建 → 新建自定义连接器」中填写名称 `paperos`、传输类型 HTTP、地址 `http://127.0.0.1:7311/mcp`、请求头 `Authorization = Bearer <令牌>`。技能在「我的技能 → 新建 → 上传技能」逐个上传 ZIP。

HTTP 方式只监听本机，每个请求都必须带令牌。如果豆包的连接器请求是从云端发出的，就访问不到本机地址，这种情况下只能用上传的技能（含写作规范与脚本），用不了 47 个工具。

接入后，MCP 服务器还会把 `paperos-writing`、`paperos-slides`、`paperos-sources`、`paperos-audit` 四套写作与质检规范作为 prompts 和 resources 提供，其中带有可直接运行的 Python 脚本路径。

### 只支持 Skill 的工具

```bash
node bin/paperos.mjs install-skills claude-code   # ~/.claude/skills
node bin/paperos.mjs install-skills codex         # ~/.codex/skills
node bin/paperos.mjs install-skills agents        # ~/.agents/skills
node bin/paperos.mjs install-skills qoder         # ~/.qoder/skills（另有 workbuddy、workbuddy-ai、codebuddy、deepseek）
node bin/paperos.mjs install-skills <任意目录>
```

这会安装一个 `paperos` 总 Skill（内含本机命令行路径）和四套配套 Skill。

## 数据与密钥

| 项 | 默认 | 修改方式 |
|---|---|---|
| 项目、资料库、案例库等数据 | `~/.paperos/` | `PAPEROS_HOME` |
| 文件类工具（如外部送检）的工作目录 | Agent 启动时的当前目录 | `PAPEROS_WORKDIR` |
| Zotero 云端 Key（可选） | 无 | `PAPEROS_ZOTERO_API_KEY` |
| Originality.ai Key（可选，付费） | 无 | `PAPEROS_ORIGINALITY_API_KEY` |
| HTTP 方式的访问令牌 | 自动生成，存于数据目录 `http-token` | `PAPEROS_MCP_TOKEN` |

- 同一台电脑上的多个 Agent 工具共用 `~/.paperos/` 里的数据，在 Claude Code 里建的项目，在 Codex 里也能看到。Cindy 插件的数据另存在 Cindy 中，两边不互通。
- 密钥只会附加到插件声明过的地址（`api.zotero.org`、`api.originality.ai`）。插件只能访问 `ghost.json` 中列出的三个网络地址。
- 本机 Zotero 7 及以上开启「允许本机其他应用程序与 Zotero 通信」后无需 Key。

## 与 Cindy 版的差别

| 功能 | Cindy | 其他 Agent 工具 |
|---|---|---|
| 47 个工具 | ✔ | ✔ 行为相同 |
| 配套 Skill 与 Python 脚本 | ✔ | ✔ |
| 侧栏论文工作台、设置页 | ✔ | ✘ 用工具和命令行代替 |
| 批量画布的并发派发（`production_board` 执行） | ✔ | ✘ 预览可用；改为由当前 Agent 按 `plan_batch` 方案逐项完成 |
| 密钥保管 | Cindy 加密保管区 | 环境变量 |

## 开发

```bash
npm test                 # 47 个工具、MCP 协议（stdio 与 HTTP）、存储持久化、ZIP 打包
npm run sync-plugin      # 把 ../paperos 的运行文件复制到 plugin/（打包发布前自动执行）
```

`lib/host.mjs` 在 Node 中提供插件需要的宿主接口（`cindy.*`、`localStorage`、IndexedDB、`navigator.locks`），`lib/mcp.mjs` 是不依赖第三方库的 MCP 服务器（stdio 与 HTTP），`lib/zip.mjs` 负责打包 Skill，`lib/harnesses.mjs` 维护各 Agent 工具的接入写法。插件升级后无需改动这里，重新运行测试即可。

独立版将项目版本和附件分别保存在 PAPEROS_HOME 下的 revisions 和 attachments 目录。版本使用 JSON 文件，Cindy 插件使用宿主作品库。两边的数据独立保存。
