# PaperOS 论文与报告工作台

PaperOS 是 [Cindy](https://github.com/makecindy/cindy) 的中文学术与报告写作插件，配合仓库内的 `joho-thesis-writing`、`humanizer` 与 `paperpass-humanizer` Skills 使用，实现**严守学校原表模板、真范文对标、数据与文献验真、深度去 AI 味与排版自动验收**。

**[下载 PaperOS 3.9.0 安装包](https://github.com/Joho6666/PaperOS/raw/refs/heads/main/dist/paperos-3.9.0.cindy)** · [插件源码](paperos/) · [配套 Skills](skills/) · **[API 与环境配置指南](docs/CONFIGURATION.md)** · [WPS MCP 选型与接入方案](docs/wps-mcp-paperos-integration-plan.md) · [3.3.0 实现说明](docs/paperos-3.3.md) · [测试](tests/)

**[论文研究工作台 1.8.0](research/)** 是单独安装的配套插件。可按专业名称或代码查找研究方法、证据清单和底稿。[下载安装包](https://github.com/Joho6666/PaperOS/raw/refs/heads/main/dist/joho-research-1.8.0.cindy) · [下载 883 个本科专业对照表](https://github.com/Joho6666/PaperOS/raw/refs/heads/main/research/majors-2026.xlsx)

**[跨 Agent 版](harness/)**：同一套 48 个工具也能在 Claude Code、Codex、Gemini CLI、DeepSeek Harness、Qoder、WorkBuddy、CodeBuddy、豆包工作、Cursor、OpenCode、VS Code Copilot 等工具中使用，支持 MCP 服务器（本机与 HTTP）、Skill 包和命令行，只需要 Node.js 18 以上。

![自由画布中的写作和演示分支](docs/canvas.png)

## 3.9.0 实战经验反哺升级

基于多轮真实本科论文、开题报告、外文翻译与实训报告交付经验，系统性升级质量门禁、原生图表、批注复核与经验记忆：

- **按文种分流的质检门禁（`paperos-audit/batch.py`、`proposal.py`）**：自动或显式按 `proposal` / `thesis` / `translation` / `report` 分流检查；过滤 `[0, 1]` 等数学闭区间误报，放行外文译文与原文合订双书目；新增覆盖正文、表格与 `wps:txbx` 图形文本框的串题词/禁用词扫描、完整论文目录-正文完整性门禁，以及独立单元格内 `wpg:wgp` / `wps:wsp` 原生矢量图审计。
- **WPS/Word 原生 DrawingML 流程图工具（`paperos-writing/native_drawing.py`）**：通过声明式 JSON（示例见 `roadmap_example.json`）一键生成 `wpg:wgp` + `wps:wsp` 原生可编辑技术路线图（0 嵌入位图、支持双击改字与学术灰黑配色），并提供 `audit` 子命令校验 ID 唯一性与位图清零。
- **原稿批注拆解与导师复核流（`paperos-audit/docx_review.py`）**：自动解包 Word 原稿的 `comments.xml` / `commentsExtended.xml` 批注、修订痕迹（`w:ins` / `w:del`）、彩色/高亮提示、占位符与疑似无出处数字，一键生成标准五板块《导师视角复核记录.md》骨架。
- **经验记忆去噪、去重与结项回流（`paperos/experience.js`）**：过滤日常进度与自检 PASS 总结句，单句命中多主题合并为单条记录（兼容旧版拆分存量聚合并同步删除），交付归档时在尚无经验的项目上返回 `experience_hint` 引导提炼 2–3 条干净经验。
- **随包 4 Skills 实战规则同步与基线合入**：同步完整五章论文门禁、自制图表图下注 vs 外部资料圆圈脚注分界、无出处数据核查与 WPS 实机核验规范，同时收口 `route_paper_task` 智能任务路由与 Windows 兼容修复（PR #2）。

## 3.8.4 精修对照与第五轮复核

打开「精修对照」后可以直接粘贴已有改稿，在本地逐段检查引文次数与位置、公式、数字、变量、单位、表格、Markdown 范围、直接引语和部分事实变化。带提示的段落默认保留原文，接受时需要逐段确认。导入 DOCX 后，保版式修订会保留可安全对齐的普通文本 run，跳过表格、复杂对象和无法唯一对齐的段落，并记录实际修改、未变化和跳过数量。导出报告会同时列出批注、修改说明和质检门禁。

「设置中心 → 逆向资料」新增第五轮脱敏摘要，记录 88 份合成文档预览、朱雀样稿和一次 Markdown 交付。实验报告保存在 agent-tools/lyu-ai-reduce-analysis/round5/，包括 report.md、summary.json、preview-summary.csv 和 evidence-bundle.zip。它们只记录可观察行为，不包含目标站点的会话、私有提示词或模型权重。

## 3.8.3 项目资料归档

打开「研究项目 → 资料库」可按用途查看任务书、计划书、开题报告、文献、各版正文和答辩材料。交付时通过 project_knowledge 的 register_file 保存副本，按项目和文件内容去重。续写时用 restore_file 取回已保存的版本。仅登记路径的文件需要补存。

「设置中心 → 逆向资料」内置 lyu.ai-or.com 第四轮公开页面分析摘要，记录输入预检查、工作模式树、任务状态、文档解析和 AIGC 结果的可见行为，并把已确认事实、推断和迁移边界分开保存。它用于设计 PaperOS 的独立实现，不代表目标站点的隐藏提示词、模型权重或完整算法。

## 可选的 Orchbee 协作核查

默认关闭。正常使用 PaperOS 无需安装 Orchbee、Node.js 或 Codex。需要后台核查时，在 PaperOS 的「设置中心 → 全局默认设置」中开启 Orchbee，再到项目的「更多 → Orchbee 协作核查」。[安装条件、数据范围与关闭方法](docs/CONFIGURATION.md#orchbee)。

## 仓库目录结构

- `paperos/`：**PaperOS 3.9.0** 插件源码（融合智能任务路由、按文种分流质检门禁、WPS/Word 原生 DrawingML 流程图与原稿批注复核流、去噪经验记忆、独立「优秀案例库」与 `exemplar_library` 工具、九类任务精准匹配与 S/A/B/C 分级、答辩 PPT 阶段与三模式原稿保护、受保护内容精修对照与已有改稿本地核对、Word 多 run 改写、12 项质检门禁、原生批注与审计包、可编辑 PPTX/Word 输出及本地评估集）。
- `skills/`：同步提供的三套核心 Skills（可直接放入 `~/.agents/skills/` 使用）：
  - [skills/joho-thesis-writing](skills/joho-thesis-writing/)：中文毕业论文、开题报告与外文翻译全流程规则、多库文献验真脚本（`verify_refs.py`）、开题自动质检（`verify_proposal.py`）与 Word 交叉引用/脚注检查（`word_audit.py`、`link_refs.py`）。
  - [skills/paperpass-humanizer](skills/paperpass-humanizer/)：中文学术文本五步去 AI 味 / 降 AIGC 流水线与文体统计基线工具（`metrics.py`、`rewrite.mjs`、`punct-fix.mjs`）。
  - [skills/humanizer](skills/humanizer/)：通用去 AI 味写作规则集与结构自检包。
- `docs/CONFIGURATION.md`：**完整配置指南**，涵盖插件保险库密钥（`zotero_api_key`、`originality_api_key`）、本机 Zotero 7 免密直连、OpenAlex/Crossref/DeepSeek 环境变量、Cindy 配套插件及 LibreOffice/字体环境。
- `docs/wps-mcp-paperos-research.md` & `docs/wps-mcp-paperos-integration-plan.md`：PaperOS 接入 WPS MCP 与科研绘图 Skill 的选型调研及工作流实施方案。
- `research/`：论文研究工作台 1.8.0 与 883 个本科专业指南。
- `dist/`：已打包好的 `.cindy` 插件安装包。
- `harness/`：跨 Agent 版，提供 MCP 服务器、命令行与 Skill 包，直接运行 `paperos/` 中的插件代码。

## PaperOS 3.3.1 修复

- 精修时保留嵌套引文、跨行公式、原文缩进和空行。全部接受时，受保护内容发生变化的段落仍保留原文。
- AI 精修只读取对应任务的最终回复，并核对段落数量。Word 对照稿区分待审阅、已接受和保留原文。
- 修正跨项目用量统计和窄窗口下的导航、面板显示问题。

## PaperOS 3.3.0 更新（案例驱动学术工作台）

- **独立优秀案例库与 `exemplar_library` 工具**：顶栏新增「优秀案例库」主标签，支持 S/A/B/C 四级质量校验（S 级强制核验高校官方评优依据与完整全文）、六维结构化拆解（章节结构、字数分布、图表数量、可借鉴写法、存在问题与使用限制），并将案例检索与拆解嵌入七步前置流程。
- **九类任务精准匹配与严格隔离**：覆盖本科开题报告、毕业论文、开题答辩 PPT、毕业答辩 PPT、课程作业、实训报告、调研报告、外文翻译、工科毕业设计；严格隔离作业/实训报告与毕业论文/开题答辩，普通初稿与未脱敏私人历史作品永不跨项目推荐。
- **研究项目内联动**：项目页新增「匹配优秀案例」视图与「沉淀为历史案例」入口，配套 `paperos/skills/paperos-sources/cases.py` 逐题校验并生成 `案例对标.json` / `案例对标.md`。
- **答辩 PPT 阶段与原稿三模式保护**：严格区分开题（将来时计划，禁止虚构样机/波形/结论）、毕业答辩与普通汇报，以及 `layout`（纯美化）/ `polish`（去 AI 味不改结构数字）/ `author`（重写），配套 `slides_review.py` 原稿基线检查。详见 [docs/paperos-3.3.md](docs/paperos-3.3.md)。

## PaperOS 3.2.0 更新

- 公式、引文角标、数字、变量、上下标与表格行采用改写前后一致性校验，有风险的段落默认保留原文。
- Word 多 run 改写保留上标引文、公式、域、图片、段落编号与混合格式，表格段落自动跳过。
- AI 精修检查相似度、重复片段与受保护内容，未通过时最多自动重试一次，并保留首版供复核。
- 精修界面加入 12 项可配置质检门禁，支持原生批注 Word、修改说明表、报告 JSON 与质检 ZIP。
- 任务支持请求幂等、刷新恢复、进度预览、预计点数与用量账本导出。
- 答辩 PPT 按目标页数生成分层蓝图并导出主题化可编辑 PPTX，排版模块可识别模板文字并导出可编辑 Word。
- 新增 `paperos/evals/` 合成评估集与真实样例私有目录，当前自动评估 10/10 通过。

## 快速使用

需要 Cindy 0.1.184 或更高版本。在 Cindy 中导入下载的 `.cindy` 文件，启用插件，打开「论文工作台」。API、Zotero、字体与本机工具配置请先阅读 **[API 与环境配置指南](docs/CONFIGURATION.md)**。

1. **按项目类型分流管理**：建项时区分 `毕业论文 / 学位论文`（8 步）、`作业 / 实训 / 调研报告`（4 步：需求分析→资料准备→文件完成→查重 AIGC 与交付）、`开题 / 申报书`（5 步）、`期刊论文`（6 步）与 `竞赛 / 汇报`（5 步），不同类型项目与资料库分区严格隔离、互不串台。
2. **产出自动归档分类**：每次完成交付物并在阶段记录或调用 `project_knowledge(action="register_file")` 后，自动按项目分区与 13 类文件用途归档入库。
3. **单篇优先当前对话**：单篇论文、开题或实训报告默认在当前对话完成，按学校原表、真范文对标、具名引述（`作者（年份）[n]`）、去 AI 味与排版门禁执行。

每行一个题目，按「题目 | 文种 | 格式 | 单项要求」填写，也可以粘贴 Excel 中的四列。

    门店库存周转分析 | 课程论文 | Word+PDF | 注明数据来源和计算口径
    社区图书借阅服务 | 课程汇报PPT | PPT | 8 页演示，附讲稿

- **快速批量**支持每批 1–40 个题目。同批共享附件，不同人员的私密材料请分批处理。
- **自由画布**支持拖动、连线、分支汇合、暂停调度和失败节点重试。每个适用节点创建一个 Cindy 任务，并发可设为 1–4。多个任务会增加模型用量。跨任务读取产物受本机权限影响。
- **学位论文与范文对标**支持核对候选全文中的题名、作者、学校、年份、原文位置与评优证据，区分“中文开题/学位论文全文”与空白模板或简介。检索依赖可用的搜索和浏览器工具；仅用附件时不联网检索。引用、研究结论和数据仍需作者核实。
- **审阅实验**位于 [experiments/revision_demo.py](experiments/revision_demo.py)。脚本生成模拟批注和修订，演示定位、留痕及修改清单。修改内容和意见映射为固定样例，尚未集成到插件。

## 需要配置哪些 API？（摘要）

详细配置步骤见 [docs/CONFIGURATION.md](docs/CONFIGURATION.md)：

- **插件设置页（Cindy 安全保险库）**：
  - `zotero_api_key`（可选）：仅同步 Zotero 云端库时需要；本机开启 Zotero 7（`127.0.0.1:23119`）或导入 `.bib/.ris` **免密钥**。
  - `originality_api_key`（可选，付费）：仅在显式授权外部查重/AIGC 检测时调用 `api.originality.ai`；默认只做离线指纹登记与本地查重比对。
- **配套 Skills 可选环境变量**：
  - `~/.config/joho-thesis/config.env`：`OPENALEX_API_KEY`（可选，提高 OpenAlex 配额）、`CROSSREF_MAILTO`（进入 Crossref Polite Pool，免 Key）。
  - `DEEPSEEK_API_KEY`（可选）：仅命令行运行 `skills/paperpass-humanizer/scripts/rewrite.mjs` / `punct-fix.mjs` 时需要。
- **本机依赖与软件**：Python 3.10+（安装 `paperos/skills/paperos-writing/requirements.txt` 与 `skills/joho-thesis-writing/scripts/requirements.txt`）、LibreOffice（`.doc` 转 `.docx` 及 PDF 渲染检查）、常用中文字体（宋体/黑体/Times New Roman）。

## 隐私与检测

本地比对只覆盖已导入的资料和批次文稿。外部检测需要单独配置 Originality.ai 账户并在当前批次确认上传和计费。请使用 Cindy 的密钥管理功能，避免把凭证、未公开论文或检测回执提交到仓库。外部检测目前通过模拟接口测试，未验证真实付费送检。AI 指标不能单独证明作者身份。

## 本地开发

在仓库根目录执行以下命令。建议使用 Python 3.10 或更高版本和虚拟环境。Word 转 PDF 需要 LibreOffice 和可用的中文字体。浏览器测试使用 Playwright 和本机 Google Chrome。

    python3 -m venv .venv
    source .venv/bin/activate
    python -m pip install -r paperos/skills/paperos-writing/requirements.txt -r skills/joho-thesis-writing/scripts/requirements.txt playwright
    python -m unittest discover -s tests
    python -m unittest discover -s skills/joho-thesis-writing/tests
    python tests/roundtrip.py paperos/skills/paperos-writing
    python experiments/revision_demo.py
    for t in workflow graph side_scan side_shelf host_scan; do python tests/$t.py; done
    cd paperos && node test/core.test.cjs && node test/docx-tools.test.cjs && node test/runtime-extra.test.cjs && node test/paperos-audit.test.cjs && node test/paperos-office.test.cjs && node test/case-library.test.cjs && node evals/run-evals.cjs

浏览器测试使用模拟的 Cindy 任务回执。真实模型多节点执行仍需在 Cindy 中复核。打包时请选择 paperos 目录，入口声明见 [ghost.json](paperos/ghost.json)。插件附带资料、写作、演示、验收四项技能。额外的学术搜索、润色和演示工具需按使用环境另行配置。
