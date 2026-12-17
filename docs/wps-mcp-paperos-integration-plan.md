# PaperOS 接入 WPS MCP 的实施方案

更新时间：2026-12-18

## 本阶段结论

本阶段完成候选项目调研、Mac 环境核对和 PaperOS 工作流预检。没有安装第三方 MCP，也没有修改 WPS、Cindy、PaperOS 或用户稿件。详细调研见 [wps-mcp-paperos-research.md](./wps-mcp-paperos-research.md)。

首轮优先验证 CharFloat 的 WPS 表格桥接，以及 scientific-illustrator 的 WPS PPTX 文件级生成。WPS Assistant 用作文档绑定、重算和写后回读的参考。OfficeCLI 保留为跨格式文件后端。ELDment/wps-mcp 作为原生驱动对照，许可证为 AGPL-3.0-only，Mac PPT 图表数据存在已知限制。

## 与现有 PaperOS 工作流的接法

PaperOS 继续负责项目、来源、数据字典、页面证据、交付归档和阶段记录。WPS 层负责打开文档定位、对象创建或更新、保存和独立回读。绘图任务沿用 PaperOS 的 charts 节点。Excel 任务经过 evidence → outline → render → audit，PPT 任务经过 evidence → outline → slides → render → audit，Word+Excel+PPT 组合任务沿用现有完整路线。

建议稳定成以下逻辑操作。wps_probe、wps_lock_target、wps_read_data_region、wps_create_excel_chart、wps_create_ppt_objects、wps_update_existing_object、wps_save_reopen_audit。底层候选的具体工具名可以不同，PaperOS 只依赖这些语义。

## 必须保留的验收门禁

- 写入前记录 WPS 版本、组件、目标文件、项目题目、稿件版本、数据源 SHA-256、工作表区域和单位。
- 写入前读取数据区域和已有对象，按图号或对象标识更新，避免重复新增。
- 写入后独立读取图表类型、系列、数值、单位、数据源和对象关系。保存、关闭、重开后再次读取。
- Mac PPT 图表数据写入失败时记录能力失败，不能静默降级成图片。必要时改用 OOXML 生成内嵌工作簿或原生形状。
- 流程图检查连接线两端绑定，移动节点后再次检查。SVG 只声明为矢量图片对象。
- 最终归档可编辑 PPTX/XLSX、PDF 预览、原始数据指纹和逐图核验记录。

## 当前已核对的事实

- CharFloat 当前仓库为 MIT，最近推送 2026-10-27，提供 WPS 表格原生图表工具，并有 replaceExisting 防止锚点附近重复图表。
- scientific-illustrator 当前仓库为 MIT，最近推送 2026-09-08，提供 WPS Presentation 的形状、连接线和可编辑图表操作。
- WPS Assistant 当前仓库为 MIT，最近推送 2026-12-15。
- wps-skills 当前仓库为 MIT，最近推送 2026-06-30。
- OfficeCLI 当前仓库为 Apache-2.0，最近推送 2026-12-14。
- ELDment/wps-mcp 当前仓库为 AGPL-3.0-only，最近推送 2026-12-04。

## 下一步顺序

1. 在临时 XLSX 上验证 CharFloat 的原生图表创建、区域绑定、保存重开和读回。
2. 在两页临时 PPTX 上验证 scientific-illustrator 的形状、连接线和原生图表。
3. 单独测试 PPT 内嵌图表数据写入，明确区分缓存、内嵌工作簿和 WPS 编辑器读回。
4. 将门禁补入现有 paperos-slides 与 paperos-audit Skill。PaperOS 当前随包 Skill 已达到 4 个上限，暂不新建第五个 Skill。
5. 用真实答辩 PPT 和真实 Excel 数据表做端到端验收，再决定是否安装和保留某个 WPS MCP。

## 当前未完成

- 尚未安装或运行候选 WPS MCP。
- 尚未完成本机 WPS 的真实保存、重开和图表编辑测试。
- 尚未修改 PaperOS 插件源码、Skill 清单或 Cindy 配置。

