# PaperOS 的 WPS MCP 选型笔记

2026-12-18 · macOS 27.0 / Apple Silicon · WPS Office 12.1.29182（构建 29182）

**建议先试 [Jolly-J/CharFloat](https://github.com/Jolly-J/CharFloat) 操作本机表格，搭配 [icebird1998/scientific-illustrator](https://github.com/icebird1998/scientific-illustrator) 的 PPTX 文件生成方式。** 前者可以锁定工作簿并用单元格区域建图。后者能把图表和内嵌数据写进演示文稿，也能让技术路线图中的箭头跟着框移动。日后若要从 Excel 反复更新已有答辩模板，再参考 [humoumou1215/wps-assistant](https://github.com/humoumou1215/wps-assistant) 的文档绑定和重算规则。

选择顺序取决于最后要改什么。统计图要能打开“编辑数据”，改一个数、保存、重开后看到变化。技术路线图要能单改文字、移动节点，连线两端仍跟着节点。单独的 SVG 图标可以缩放，但不能据此推断图标内部可以拆开编辑。

这轮查阅了公开仓库、测试代码和官方目录，拆检了四份公开文件，并用其中一份对照了本机 PaperOS 的演示复核脚本。没有安装或运行候选 MCP，没有修改 Cindy、PaperOS、Skill、WPS 配置或用户文稿。以下判断供选型使用，尚未在这台 Mac 上完成 WPS 保存重开测试。

## 哪些项目能控制本机 WPS

| 项目与核对版本 | 与外部客户端的连接 | 适用场景和限制 |
|---|---|---|
| [Jolly-J/CharFloat](https://github.com/Jolly-J/CharFloat) v2.2.5 · MIT | HTTP、SSE、stdio，需 WPS 加载项和本机服务 | 优先试 Excel 原生图表。有文档锁、图表和区域读写工具。PPT 写数据取决于宿主。 |
| [humoumou1215/wps-assistant](https://github.com/humoumou1215/wps-assistant) v0.1.22 · MIT | HTTP、stdio，需 WPS 加载项和本机服务 | 按文档 ID 从原表取数，重算后写回模板。适合反复改稿。需限制脚本执行范围。 |
| [ELDment/wps-mcp](https://github.com/ELDment/wps-mcp) 1.2.0 · AGPL-3.0-only | stdio，Mac 使用内置驱动 | 不想装 WPS 加载项时优先试。能操作表格、演示形状及连接线，支持预览。Mac 的 PPT 数据写入有明确限制。 |
| [lc2panda/wps-skills](https://github.com/lc2panda/wps-skills) a8253366 · MIT | stdio，Mac 加载项另用 HTTP 轮询 | 适合参考现成的表格、演示、文字及通用 Skill。Mac 端有参数不一致和多文档分发风险。 |

Cindy 当前会话里可见的 MCP 连接表单提供 HTTP 和 SSE。前两项的传输方式匹配，仍需在下一阶段验证本机地址、授权和工具发现。其余项目如走 stdio，要另行核实宿主能否启动本地进程，或评估本机协议转换。WPS 加载项的轮询地址不能直接当成 MCP 服务地址。Cindy 能发现一个 MCP，也不能据此认定 PaperOS 插件进程能直接调用它。初测可先让同一任务中的助手分别调用两边的工具。

### 表格操作优先试 CharFloat

- [连接实现](https://github.com/Jolly-J/CharFloat/blob/613c6ad9b0579196bb868fda0304db47fee9e697/src/bridge/ws-server.ts#L273-L321)提供 Streamable HTTP 和 SSE。[文档锁](https://github.com/Jolly-J/CharFloat/blob/613c6ad9b0579196bb868fda0304db47fee9e697/src/bridge/tools/definitions/lock.ts#L11-L32)能指定组件与目标文件。锁定后仍需确认文件处于打开状态，并核对工作表名。
- [图表操作](https://github.com/Jolly-J/CharFloat/blob/613c6ad9b0579196bb868fda0304db47fee9e697/src/bridge/tools/definitions/excel.ts#L370-L382)中有 `wps_add_chart`，[WPS 端源码](https://github.com/Jolly-J/CharFloat/blob/613c6ad9b0579196bb868fda0304db47fee9e697/wps-addon/src/excel/chart-write.js#L343-L384)用 `SetSourceData` 绑定区域。[读取详情](https://github.com/Jolly-J/CharFloat/blob/613c6ad9b0579196bb868fda0304db47fee9e697/wps-addon/src/excel/chart-read.js#L104-L137)会尝试返回系列公式。先读原表，再取图表详情，最后对保存后的文件做独立核验。
- [演示端源码](https://github.com/Jolly-J/CharFloat/blob/613c6ad9b0579196bb868fda0304db47fee9e697/wps-addon/src/ppt.js#L134-L215)记录了部分环境中建图返回空对象、写入系列值后不生效的情况。该记录不能直接推及本机。已有[图表样式 Skill](https://github.com/Jolly-J/CharFloat/blob/613c6ad9b0579196bb868fda0304db47fee9e697/skills/charfloat-chart-style/SKILL.md)和[演示 Skill](https://github.com/Jolly-J/CharFloat/blob/613c6ad9b0579196bb868fda0304db47fee9e697/skills/charfloat-ppt-design/SKILL.md#L39-L45)可借鉴。

### 多轮更新参考 WPS Assistant

[本地 MCP 服务](https://github.com/humoumou1215/wps-assistant/blob/dda67065086a46450d0aa72eab77954b61ba42d6/src/server.ts#L44-L66)与[按文档标识执行的工具](https://github.com/humoumou1215/wps-assistant/blob/dda67065086a46450d0aa72eab77954b61ba42d6/src/tools.ts#L477-L513)支持区分源工作簿和目标演示。[报告更新指引](https://github.com/humoumou1215/wps-assistant/blob/dda67065086a46450d0aa72eab77954b61ba42d6/skills/wps-api/references/report-sync.md#L29-L40)要求独立回读系列和分类。它的[运行接口](https://github.com/humoumou1215/wps-assistant/blob/dda67065086a46450d0aa72eab77954b61ba42d6/src/tools.ts#L690-L730)区分重新计算和重新写入，原表变更后须显式执行。内嵌工作簿也不会自动跟随外部文件更新。

作者的[Mac 验证记录](https://github.com/humoumou1215/wps-assistant/blob/dda67065086a46450d0aa72eab77954b61ba42d6/skills/wps-api/references/macos-validation.md#L1-L26)使用 WPS 12.1.28496，覆盖了单元格、文本框和表格等操作。对 PPT 图表写数仍须逐版实测。[项目说明](https://github.com/humoumou1215/wps-assistant/blob/dda67065086a46450d0aa72eab77954b61ba42d6/README.md#L80-L92)还提到 Render 可能只完成一部分，执行的 JS 没有完整的权限隔离。后续建议只让 PaperOS 传递经过校验的图表参数，脚本由受控代码生成。

### 不装加载项时评估 ELDment

本机 WPS 主程序可执行，驱动文件 wpsdriverlocal、wpsdriverbase、wpsdriverkso、wpsdriverwps、wpsdriveret、wpsdriverwpp 均存在，符合[项目检测代码](https://github.com/ELDment/wps-mcp/blob/3424cf7bfa531f99f18cddd94895c70176ed4e26/src/wps_mcp/native/discovery.py#L193-L212)列出的文件条件。已找到 Python 3.12 和 Node 24。驱动是否能连上编辑器仍待实测。

- [表格图表](https://github.com/ELDment/wps-mcp/blob/3424cf7bfa531f99f18cddd94895c70176ed4e26/src/wps_mcp/spreadsheet/charts.py#L113-L167)支持按区域创建、换源，[上游测试](https://github.com/ELDment/wps-mcp/blob/3424cf7bfa531f99f18cddd94895c70176ed4e26/tests/native/test_spreadsheet.py#L983-L1049)还会打开保存后的 XLSX 核对图表。[演示连接线](https://github.com/ELDment/wps-mcp/blob/3424cf7bfa531f99f18cddd94895c70176ed4e26/src/wps_mcp/presentation/connectors.py#L115-L133)可以绑定两端，在 Mac 上使用数字连接点。
- [Mac 平台限制](https://github.com/ELDment/wps-mcp/blob/3424cf7bfa531f99f18cddd94895c70176ed4e26/src/wps_mcp/native/capabilities.py#L74-L109)和[上游测试](https://github.com/ELDment/wps-mcp/blob/3424cf7bfa531f99f18cddd94895c70176ed4e26/tests/native/test_presentation_charts.py#L45-L70)明确约束 `wps_ppt_charts/set_data`。该驱动无法访问 `ChartData.Workbook`，系列名可能为空。工具可以建图、改格式，无法据此承诺写入论文数据。该限制针对这个驱动，不代表用户手动编辑或其他文件生成方式也失败。
- [图标工具](https://github.com/ELDment/wps-mcp/blob/3424cf7bfa531f99f18cddd94895c70176ed4e26/src/wps_mcp/presentation/pictures.py#L547-L579)取用的是 Material Symbols SVG。本轮未核实任何候选能直接选用 WPS 内置图标库并拆成独立形状。需要逐个变形或编辑时，优先用原生形状绘制。
- [许可证和运行要求](https://github.com/ELDment/wps-mcp/blob/3424cf7bfa531f99f18cddd94895c70176ed4e26/pyproject.toml#L5-L15)标明 AGPL-3.0-only。如要修改再分发、打包或对外提供服务，应结合实际部署方式核对义务。

### 为什么先把 wps-skills 留作参考

[MCP 工具定义](https://github.com/lc2panda/wps-skills/blob/a82533662268b3245f93d8685bc45dffede048b6/wps-office-mcp/src/tools/ppt/chart-flow.ts#L55-L99)发送 `chartType` 和 `data`。[Mac 加载项](https://github.com/lc2panda/wps-skills/blob/a82533662268b3245f93d8685bc45dffede048b6/wps-claude-assistant/main.js#L2642-L2681)建图时读 `params.type`，该函数里没有写入传来的数据。[更新工具](https://github.com/lc2panda/wps-skills/blob/a82533662268b3245f93d8685bc45dffede048b6/wps-office-mcp/src/tools/ppt/chart-flow.ts#L148-L196)传分类和系列组成的对象，加载项按二维数组循环。[客户端](https://github.com/lc2panda/wps-skills/blob/a82533662268b3245f93d8685bc45dffede048b6/wps-office-mcp/src/client/wps-client.ts#L331-L342)和[轮询端](https://github.com/lc2panda/wps-skills/blob/a82533662268b3245f93d8685bc45dffede048b6/wps-office-mcp/src/client/mac-poll-server.ts#L341-L353)在这条路径上没有转换这些字段。因此即使能访问工作簿，也存在写入零个单元格却返回成功的风险。这是对应提交的静态分析。

另有 [Mac 多组件并开修复提案 #37](https://github.com/lc2panda/wps-skills/pull/37)，核查时尚未合并。[安装脚本](https://github.com/lc2panda/wps-skills/blob/a82533662268b3245f93d8685bc45dffede048b6/scripts/auto-install-mac.sh#L119-L131)会重写 WPS 的 `publish.xml`，应避免覆盖用户已有加载项。可借鉴[PPT Skill](https://github.com/lc2panda/wps-skills/blob/a82533662268b3245f93d8685bc45dffede048b6/skills/wps-ppt/SKILL.md#L366-L383)的任务分类，实际调用应以目标版本的工具定义为准。

## 哪些项目能把图和数据写进文件

**[icebird1998/scientific-illustrator](https://github.com/icebird1998/scientific-illustrator) v1.5.4 · MIT** 适合答辩 PPT 和科研流程图。[WPS 路由](https://github.com/icebird1998/scientific-illustrator/blob/3a44435da8715b7d380d5b594259e3f495c5b336/plugins/scientific-illustrator/scripts/powerpoint-server.mjs#L908-L923)选择 `host_application=wps` 时走 OOXML 工作副本，不能接管任意未保存窗口。[图表实现](https://github.com/icebird1998/scientific-illustrator/blob/3a44435da8715b7d380d5b594259e3f495c5b336/plugins/scientific-illustrator/scripts/powerpoint-mac-bridge.py#L1445-L1480)使用 `python-pptx`，将分类、系列或散点数据交给 `add_chart`。作为交叉核对，[python-pptx 1.0.2](https://github.com/scanny/python-pptx/blob/v1.0.2/src/pptx/parts/chart.py#L32-L75)会创建内嵌 XLSX。[连接线实现](https://github.com/icebird1998/scientific-illustrator/blob/3a44435da8715b7d380d5b594259e3f495c5b336/plugins/scientific-illustrator/scripts/powerpoint-mac-bridge.py#L1275-L1310)为箭头两端写入形状 ID 和连接点，[测试](https://github.com/icebird1998/scientific-illustrator/blob/3a44435da8715b7d380d5b594259e3f495c5b336/scripts/wps-bridge-unit.py#L444-L460)会检查绑定。可参考[科研图复核 Skill](https://github.com/icebird1998/scientific-illustrator/blob/3a44435da8715b7d380d5b594259e3f495c5b336/plugins/scientific-illustrator/skills/audit-scientific-figure/SKILL.md#L6-L15)。实际部署需处理 stdio 连接与 Python 依赖，指定 WPS，核实实际打开及保存的是哪一份文件。

**[iOfficeAI/OfficeCLI](https://github.com/iOfficeAI/OfficeCLI) v1.0.165 · Apache-2.0** 通过[stdio MCP](https://github.com/iOfficeAI/OfficeCLI/blob/b7f745c47e596795ca699e083dc23a43eed23c88/src/officecli/McpServer.cs#L15-L34)直接读写 DOCX、XLSX 和 PPTX。[Excel 代码](https://github.com/iOfficeAI/OfficeCLI/blob/b7f745c47e596795ca699e083dc23a43eed23c88/src/officecli/Handlers/Excel/ExcelHandler.Add.Chart.cs#L36-L73)支持区域引用。[内嵌工作簿同步代码](https://github.com/iOfficeAI/OfficeCLI/blob/b7f745c47e596795ca699e083dc23a43eed23c88/src/officecli/Core/Chart/ChartEmbeddedDataSync.cs#L13-L32)可处理带工作簿且引用为简单单行或单列范围的既有图表。对于只有图中常量的文件，要再查是否具备可编辑数据源。论文正文建议先验证带原生图表的学校 DOCX 模板副本，并保留题注和交叉引用。

[WPS 官方 MCP 广场](https://open.wps.cn/documents/mcp)列出云文档、多维表格、会议和日程等能力。本次未在该目录找到直接操作本机演示图表的服务。其他备选中，[forkgo430/wps-multitool-mcp](https://github.com/forkgo430/wps-multitool-mcp) 文档说明 Windows COM 及[Linux 加载项](https://github.com/forkgo430/wps-multitool-mcp/blob/a5053c74a1f9e875f5b2583e389541015b220a00/README.md#L238-L245)，未确认 Mac 路径。[lewis-hui1202/WPS-AI](https://github.com/lewis-hui1202/WPS-AI) 的[已知限制](https://github.com/lewis-hui1202/WPS-AI/blob/3458bcc3b2c344f4033833a977e97d01a0d7ea1e/README.md#L222-L227)提示构建 26884 及以后有兼容性问题。[CatNebulaaaa/wps-dsh-plugin](https://github.com/CatNebulaaaa/wps-dsh-plugin) 是对上游的[宿主适配示例](https://github.com/CatNebulaaaa/wps-dsh-plugin/blob/92f73e12e686e792bb820e4d39a013bd3b9a1b69/README.md#L1-L15)，可参考它如何将工具和轻量 Skill 分开。

## 四份公开文件的检查结果

通过 GitHub 获取固定提交中的公开样例，校验文件与仓库记录的哈希一致。只在内存里打开 Office 压缩包，从页面、正文或工作表绘图对象沿关系查到图表，再查内嵌工作簿、公式和缓存。下列数字只描述这些样例。没有根据扩展名推定 WPS 中的编辑效果。

| 公开文件 | 实际检查结果 |
|---|---|
| [WPS Assistant 月报模板](https://github.com/humoumou1215/wps-assistant/blob/dda67065086a46450d0aa72eab77954b61ba42d6/test/samples/%E5%85%AC%E5%BC%80%E6%96%87%E4%BB%B6/01_%E9%87%91%E8%9E%8D%E7%A7%91%E6%8A%80%E9%83%A8%E6%9C%88%E5%BA%A6%E5%B7%A5%E4%BD%9C%E6%B1%87%E6%8A%A5%E6%A8%A1%E6%9D%BF.pptx) | 6 页，第 4 页有 1 张原生折线图，关联 1 份内嵌 XLSX。系列名、5 个分类和 5 个数值均与工作簿相符。它是输入模板，不能证明该项目能在本机自动改数。 |
| [OfficeCLI 柱状图演示](https://github.com/iOfficeAI/OfficeCLI/blob/b7f745c47e596795ca699e083dc23a43eed23c88/examples/ppt/charts/charts-column.pptx) | 8 页有 32 个图表对象，全部把数值写在图表 XML 中，未附工作簿。要另测 WPS 能否直接打开数据编辑器。 |
| [OfficeCLI 表格图表](https://github.com/iOfficeAI/OfficeCLI/blob/b7f745c47e596795ca699e083dc23a43eed23c88/examples/excel/charts.xlsx) | 8 张图中 6 张有工作表引用，2 张用常量。6 张中有 5 张含可逐点比较的缓存，所查缓存与引用单元格一致。 |
| [OfficeCLI 文字图表](https://github.com/iOfficeAI/OfficeCLI/blob/b7f745c47e596795ca699e083dc23a43eed23c88/examples/word/charts.docx) | 14 个图表对象中，12 个标准图表用常量，2 个扩展图表各连一份内嵌工作簿，分类和数值均相符。扩展图的 Mac WPS 兼容性待测。 |

### 现有复核脚本漏掉的变化

用月报模板的内存副本，把第 4 页折线图的第一个点从 18 改成 999。999 是专门设置的测试值。未更改原文件，未拿用户材料作测试。每种情况都用本机 `slides_review.py` 的 `read_deck` 和 `snapshot` 重新生成逐页基线，再分别比对图表缓存、内嵌工作簿和原始模板。

| 受控改动 | 原有页面基线 | 缓存与内嵌表互比 | 与原始值 18 核对 |
|---|---|---|---|
| 只改图表缓存 | 没有变化 | 不一致 | 缓存错 |
| 只改内嵌工作簿 | 没有变化 | 不一致 | 工作簿错 |
| 两处一起改 | 没有变化 | 一致 | 两处都错 |

现有基线能够检查标题、页面文字、表格文字及备注。后续还需用独立的原表版本核对图表。对本例，定位链为 `第 4 页 → chart1.xml → Microsoft_Excel_Worksheet1.xlsx → Sheet1!B2:B6`。其它文件应从关系查找，不能把这些路径写死。

## 接入现有工作流的建议

1. **准备数据。** 沿用 `plan_batch` 的单题方案。`add_data_dictionary` 能记变量定义、单位和来源，实际数值另从已核准的原表读取。每张图记录图号、源文件指纹、工作表及区域、计算口径、单位和目标页。开题的拟定流程与答辩的实际结果分开。
2. **制作。** 在 `paperos-slides` 确定母版和逐页证据后插入绘图步骤。表格建图指定工作簿与范围。PPT 统计图附工作簿，技术路线图保留文字、节点及绑定连接线。论文 DOCX 单独验收。按图号找到旧对象后再更新，避免一改稿就多出一张图。
3. **校样。** 在 `paperos-audit` 已有文字基线之外，增加每图一条的对象记录，参照 `演示复核.json` 中的证据页。保存、重开，在 WPS 中修改一个测试点，再保存、重开，核对分类、系列、单位、数值和原表。流程图移动一个框后检查箭头跟随。导出 PDF 检查截断、遮挡和字体。若只能生成图片，记录未通过的能力并保留可编辑源文件。
4. **归档。** 原始数据、可编辑文件和核验记录按同一项目归档。稿件发生变化后重新核验新版本。测试样例和本次技术笔记不进入论文资料库。

首次联调只需一份测试工作簿和两页 PPT，分别覆盖统计图和研究框架。额外打开一份无关测试文件，切换窗口后验证它没有被写入。把同一任务再运行一次，检查图表没有重复新增。通过这些检查后，再决定保留哪个桌面服务以及是否需要额外的文件生成工具。
