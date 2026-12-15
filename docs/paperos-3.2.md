# PaperOS 3.2.0 实现说明

## 核心改进
- 受保护内容：确定性提取公式、引文角标、数字、希腊字母、上下标变量、URL/DOI 与表格行，并在改写前后做多重集合一致性校验。规则精修会把纯文本公式一并保护，校验失败时默认保留原文。
- Word 多 run 改写：识别上标/下标、公式、域、图片、批注引用、页签、换行和编号 run；只改普通文本 run，保留其原有格式并按原比例分配文本。表格内段落一律跳过。
- 自动重试闭环：AI 精修完成后计算三元字符组相似度、最长公共子串与受保护内容完整性；相似度过高、重复片段过长或受保护内容变化时最多自动重试一次，并保留首版供查看。
- 质检与审计：设置中心可开关 12 项门禁。精修界面显示门禁、受保护内容校验和风险提示，可导出原生 Word 批注版、修改说明表、报告 JSON 及三者打包的质检 ZIP。
- 任务与用量：AI 精修与文章创作使用请求键防重复，刷新后可恢复任务；轮询显示已等待时间与模型预览；显示预计字符数和点数；失败可重新发起；用量账本记录重试、耗时、相似度和输出规模并支持导出。
- 可编辑 Office 输出：答辩 PPT 使用五种可切换主题导出真实可编辑 PPTX，并在文档属性中写入主题元数据；论文排版可按字体、字号、行距、页边距导出可编辑 Word，并可从中文模板文字识别版式参数。
- 页数与排版检查：排版模块新增估算页数、手动分页、过长段落和标题层级检查。
- 评估集：`evals/` 内置合成论文、合成 DOCX 与可重复运行的脚本；`evals/private/` 可自行放入真实学校模板、文献和论文样例。

## 验证
- `node test/core.test.cjs`
- `node test/docx-tools.test.cjs`
- `node test/runtime-extra.test.cjs`
- `node test/paperos-audit.test.cjs`
- `node test/paperos-office.test.cjs`
- `node evals/run-evals.cjs`
- LibreOffice 实测可打开并转换生成的 Word、PPTX、批注 Word 与修改说明表。
- 本地浏览器实测精修门禁、DOCX 导入与保版式导出、创作预计点数与恢复入口、排版 Word、PPTX、设置中心 12 项门禁和用量导出。

## 数据兼容
- 继续使用 `paperos.extra.v1` 与 `research` 本地数据结构。
- 新增设置保存在 `settings.global.gates` 与 `settings.global.layoutOptions`。
- `reverse_reference` 保持只读，不调用目标站点接口。
