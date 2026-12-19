# PaperOS 插件与配套 Skills API / 环境配置指南

本文档说明 **PaperOS 3.8.4 插件** 及仓库内配套 Skills（[joho-thesis-writing](../skills/joho-thesis-writing/)、[humanizer](../skills/humanizer/)、[paperpass-humanizer](../skills/paperpass-humanizer/)）在实际使用中需要配置的 **API Key、外部服务、配套插件、本机软件与 Python/Node 环境**。

> 所有敏感密钥均应保存在 **Cindy 插件保险库**、本机 `~/.config/` 或环境变量中，**切勿提交到 Git 仓库**。

---

## 一、快速总览（最小可用 vs 完整能力）

| 能力模块 | 是否必须 | 配置位置 | 说明 |
|---|---|---|---|
| **Cindy 主力对话模型** | **必须** | Cindy 客户端设置 | 负责分析、写作、排版与调度 |
| **Python 3.10+ & 依赖包** | **必须** | 本机 Python / `.venv` | 驱动文档生成、文献核对与结构验收脚本 |
| **LibreOffice + 中文字体** | **必须（输出 PDF/改旧 `.doc`）** | 本机软件与字体目录 | `.doc` 转 `.docx`、`.docx` 转 `.pdf` 及逐页渲染预览 |
| **Zotero 云端 API (`zotero_api_key`)** | 可选 | PaperOS 插件设置页 | 仅同步 Zotero 云端库时需要；本机 Zotero 7 或 `.bib/.ris` 导入**免 Key** |
| **Originality.ai API (`originality_api_key`)** | 可选（付费） | PaperOS 插件设置页 | 仅在用户显式勾选并授权「外部查重与 AIGC」时请求 |
| **TikHub API (`tikhub_api_key`)** | 可选（按次计费） | PaperOS 插件设置页 | 仅在 `plan_literature_search` 直连检索小红书/抖音并经确认框同意后请求 |
| **Web Search / Ego Lite / ARS** | 推荐（联网调研） | Cindy 宿主插件市场 | 用于检索公网开题范文、学位论文全文、CrossRef/DOI 与高校官网 |
| **OpenAlex / Crossref (`config.env`)** | 可选（提高配额） | `~/.config/joho-thesis/config.env` 或环境变量 | 供 `joho-thesis-writing/scripts/verify_refs.py` 多库联合查证 |
| **DeepSeek API (`DEEPSEEK_API_KEY`)** | 可选（脚本批量改写） | 环境变量或本地 `config.json` | 仅在命令行运行 `paperpass-humanizer` 的 `rewrite.mjs` / `punct-fix.mjs` 时需要 |

---

## 二、PaperOS 插件本体配置（Cindy 插件设置页）

在 Cindy 中导入 [paperos-3.8.4.cindy](../dist/paperos-3.8.4.cindy) 后，打开插件详情页的 **设置（`settings.html`）**。以下三项密钥均写入 Cindy 加密保险库，网络请求时由宿主按域名自动注入请求头，插件前端代码不读取明文密钥：

### 1. Zotero 文献同步（`zotero_api_key`，可选）
PaperOS 支持三种文献导入路径（对应工具 `zotero_sync`）：
- **方式 A：本机 Zotero 7 直连（免 Key，推荐）**
  - 连接地址：`http://127.0.0.1:23119`（已在 `paperos/ghost.json` 放行）。
  - 配置方法：打开桌面端 **Zotero 7 → 设置 → 高级**，勾选 **「允许本机其他应用程序与 Zotero 通信」**，保持 Zotero 运行即可。
- **方式 B：Zotero 云端 API（需配置 `zotero_api_key`）**
  - 目标主机：`https://api.zotero.org`（自动注入请求头 `Zotero-API-Key: {value}`）。
  - 获取地址：[zotero.org/settings/keys](https://www.zotero.org/settings/keys) 创建带 **只读（Read Only）** 权限的 API Key，填入 PaperOS 设置页「Zotero API Key」。
- **方式 C：直接导入导出的题录文件（免 Key）**
  - 支持直接拖拽或粘贴 `.bib`、`.ris`、CSL-JSON（`.json`）文件。

### 2. 外部查重与 AIGC 检测（`originality_api_key`，可选 / 付费）
- 目标接口：`POST https://api.originality.ai/api/v3/scan`（自动注入请求头 `X-OAI-API-KEY: {value}`，默认 `storeScan=false`）。
- 配置位置：PaperOS 设置页「Originality.ai API Key」。
- 安全约束：
  - 未配置或未在批次内二次勾选授权时，PaperOS **仅执行离线指纹登记 + 本地来源比对**，不会外发任何文档正文；
  - 本接口按 Originality.ai 账户点数计费，且其结果仅作为辅助参考，**不等同于知网、维普或 PaperPass 校内检测结果**；
  - 若需使用 **PaperPass / PaperYY / 知网 / 维普**，请通过浏览器的登录与人工验证通道上传，不要试图自动化绕过验证码。

### 3. 小红书 / 抖音检索（`tikhub_api_key`，可选 / 按次计费）
- 目标接口：`https://api.tikhub.io/api/v1/`（自动注入请求头 `Authorization: Bearer {value}`）。
- 配置位置：PaperOS 设置页「TikHub API Key」。
- 安全约束：
  - 默认路由只生成检索计划，交给 TikHub 搜索插件执行；只有 `route="direct"` 时才由 PaperOS 直接请求；
  - 每次直连请求前都会弹出 Cindy 确认框，显示要发送的关键词，取消即不发送；
  - 关键词限 120 字，含手机号、邮箱、疑似密钥等内容会被直接拒绝。

> `paperos/ghost.json` 中声明的完整网络白名单域名共四项：`api.originality.ai`、`api.zotero.org`、`http://127.0.0.1:23119`、`api.tikhub.io`。

---

## 三、Cindy 宿主配套插件建议

PaperOS 聚焦“项目管理、资料隔离归档、流程编排与脚本质检”，联网检索、打开全文与学术库查证建议在 Cindy 中配套启用以下公开插件：

| 插件 | 用途 | 需配置的密钥 / 说明 |
|---|---|---|
| **Web Search (`cindy-web-search`)** | 搜索中文开题范文、学位论文、政策/统计官网 | 默认自带 Cindy AI 搜索（免配）；可在其插件设置页按需选配 `Brave`、`Tavily` 或 `DeepSeek` Key |
| **Ego 浏览器卡片 (`ego-card`)** | 打开高校机构库 PDF、期刊官网，或在 PaperPass/知网等需登录/人机验证页面交由人工接力 | 无需 API Key，按宿主浏览器运行 |
| **学术科研套件 (`cindy-academic-skills` / ARS)** | `search_crossref` 检索题录、`verify_doi` 核验英文文献 DOI | 无需额外密钥 |
| **Firecrawl (`firecrawl-web`)** | 批量抓取公开文档站或期刊详情页正文 | 需在 `firecrawl-web` 插件或本机 CLI 中配置 Firecrawl API Key（可选） |

---

## 四、本机 Python / Node / 排版环境配置

### 1. Python 环境与依赖
建议使用 Python 3.10 或更高版本创建虚拟环境，同时满足 PaperOS 与 `joho-thesis-writing` 全部脚本需求：

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r paperos/skills/paperos-writing/requirements.txt
python -m pip install -r skills/joho-thesis-writing/scripts/requirements.txt
```

包含的核心包：`python-docx`、`python-pptx`、`openpyxl`、`pypdf`、`PyMuPDF`、`lxml`、`Pillow`。

### 2. LibreOffice 与中文字体（强烈建议）
- **macOS 安装 LibreOffice**：
  ```bash
  brew install --cask libreoffice
  ```
- **用途**：
  1. 将学校发放的旧版 `.doc` 原始表格无损转换为 `.docx` 副本（避免破坏封面与跨页大表框）；
  2. 将定稿 `.docx` 转为 `.pdf` 后用 PyMuPDF 生成整页缩略图，检查跨页断表、孤行标题与缺字。
- **字体要求**：本机或自定义 `fonts.conf` 中需具备黑体（`SimHei` / `Heiti SC`）、宋体（`SimSun` / `Songti SC`）及 `Times New Roman`，确保 LibreOffice 导出中文 PDF 不发生字体回退或方块缺字。

---

## 五、配套 Skills 单独配置说明

仓库 [skills/](../skills/) 目录收录了三套可独立安装或配合 PaperOS 使用的 Skill：

### 1. `joho-thesis-writing`（论文与开题全流程 + 排版质检 + 文献验真）
- 安装方式：复制或软链 [skills/joho-thesis-writing](../skills/joho-thesis-writing/) 到你的 Agent Skills 目录（如 `~/.agents/skills/joho-thesis-writing`）。
- 联网验真配置（用于 `scripts/verify_refs.py` 调用 OpenAlex / Crossref / DOAJ / arXiv）：
  可创建 `~/.config/joho-thesis/config.env`（或设置同名环境变量）：
  ```env
  # OpenAlex 免费 API Key，申请地址 https://openalex.org/settings/api（留空则走匿名模式）
  OPENALEX_API_KEY=your_openalex_api_key

  # Crossref Polite Pool 邮箱（免 Key，填写常用联系邮箱以获得更稳定速率）
  CROSSREF_MAILTO=your_email@example.com
  ```
- 常用本地脚本（全部离线/无收费依赖）：
  - `scripts/verify_proposal.py`：校验开题报告各栏字数、先中后英 `[1]..[N]` 顺排、原生上标、分号/破折号与真人范文基线；
  - `scripts/word_audit.py` / `scripts/link_refs.py`：检查 Word 脚注、动态 `REF` 交叉引用与版本对比；
  - `scripts/location.py`：重心法与 AHP 一致性复算。

### 2. `humanizer`（通用多语言去 AI 味规范）
- 安装方式：复制 [skills/humanizer](../skills/humanizer/) 到 Skills 目录。
- **无需任何 API Key**，由对话模型直接按其 26 类 AI 写作特征清单执行改写与自检。

### 3. `paperpass-humanizer`（中文学术论文五步去 AI / 降 AIGC 流水线）
- 安装方式：复制 [skills/paperpass-humanizer](../skills/paperpass-humanizer/) 到 Skills 目录。
- 仅运行 `scripts/metrics.py` 对照真人样本统计特征时，**无需 API Key**；
- 若通过命令行批量跑 `scripts/rewrite.mjs`（阶段 1 内容层重构 + 阶段 2 视角增强）与 `scripts/punct-fix.mjs`（标点清洗），需 **Node.js 18+** 并配置 DeepSeek API（或兼容 OpenAI `/chat/completions` 接口）：
  - **方式一（推荐，环境变量）**：
    ```bash
    export DEEPSEEK_API_KEY="sk-..."
    ```
  - **方式二（当前工作目录 `config.json`，注意不要提交到 Git）**：
    ```json
    {
      "api_key": "sk-...",
      "base_url": "https://api.deepseek.com",
      "model": "deepseek-chat"
    }
    ```


<a id="orchbee"></a>
## Orchbee 协作核查（可选）

PaperOS 3.4.1 面向 Cindy 0.1.184 及以上版本。安装包声明了按需启动的 Node 工作进程，Cindy 可能要求批准这一能力。每台设备默认关闭协作核查，关闭时不探测、不启动 Orchbee。独立 MCP 和 CLI 不提供这项工具。

1. 如需后台核查，在 macOS 或 Linux 安装 [Orchbee](https://orchbee.com/) 和 Node.js 18 以上版本。已在 Apple 芯片 Mac 上测试。插件从用户的 ~/.local/bin、常用系统目录和进程 PATH 查找程序。仅模型审阅需要另装并登录 Codex CLI。
2. 在 PaperOS 设置中心的全局页勾选 Orchbee，设置立即生效。点「检测环境」查看缺项。选择已保存项目，在更多菜单打开协作核查。可导入 DOCX、TXT、Markdown 或粘贴正文，限 8 万字符。
3. 本机模式检查登记资料、题录缺项和简单单编号引文，不验证文献原文，不改写 Word。模型模式每次另行勾选并提交，正文、项目要求、提纲、变量及题录会交给本机 Codex 账号的模型服务，最多发起三次任务。仅使用获准处理的脱敏材料。
4. 输入副本和报告保存在 ~/.local/share/paperos-reviews/ 下。关闭页面后已启动任务可以继续运行。重新打开对应批次或查询 status 时，结果登记到项目资料库和日志。关闭开关隐藏入口并阻止后续调用，不会终止已启动的任务或删除已有资料。
