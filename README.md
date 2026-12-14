# PaperOS 论文工作台

PaperOS 是 [Cindy](https://github.com/makecindy/cindy) 的中文写作插件。输入题目、文种和交付格式后，可以在一个任务里批量处理，也可以把调研、写作、演示和验收拆成独立节点。

**[下载 PaperOS 2.11.0 安装包](https://github.com/Joho6666/PaperOS/raw/refs/heads/main/dist/paperos-2.11.0.cindy)** · [插件源码](paperos/) · [测试](tests/)

**[论文研究工作台 1.8.0](research/)** 是单独安装的配套插件。可按专业名称或代码查找研究方法、证据清单和底稿。[下载安装包](https://github.com/Joho6666/PaperOS/raw/refs/heads/main/dist/joho-research-1.8.0.cindy) · [下载 883 个本科专业对照表](https://github.com/Joho6666/PaperOS/raw/refs/heads/main/research/majors-2026.xlsx)

![自由画布中的写作和演示分支](docs/canvas.png)

## 快速使用

需要 Cindy 0.1.174 或更高版本。在 Cindy 中导入下载的 .cindy 文件，启用插件，打开「论文工作台」。项目工作区支持按分类自动匹配流程模板（毕业论文 8 步、作业/实训/调研报告 4 步、开题/申报书 5 步、期刊论文 6 步、竞赛/汇报 5 步）、双维分区隔离资料库（作业报告与毕业论文互不串台）、阶段产出自动归档分类、拖拽上传和 Zotero 同步。单篇项目默认留在当前对话完成，按学校原表、真范文对标、文献验真、具名引述、去 AI 味与通用排版硬门禁执行。先用一条示例检查模型、文件输出和字体配置。

每行一个题目，按「题目 | 文种 | 格式 | 单项要求」填写，也可以粘贴 Excel 中的四列。

    门店库存周转分析 | 课程论文 | Word+PDF | 注明数据来源和计算口径
    社区图书借阅服务 | 课程汇报PPT | PPT | 8 页演示，附讲稿

- **快速批量**支持每批 1–40 个题目。同批共享附件，不同人员的私密材料请分批处理。
- **自由画布**支持拖动、连线、分支汇合、暂停调度和失败节点重试。每个适用节点创建一个 Cindy 任务，并发可设为 1–4。多个任务会增加模型用量。跨任务读取产物受本机权限影响。
- **学位论文对标**支持核对候选全文中的题名、作者、学校、年份和原文位置。检索依赖可用的搜索和浏览器工具。仅用附件时不联网检索。引用、研究结论和数据仍需作者核实。
- **审阅实验**位于 [experiments/revision_demo.py](experiments/revision_demo.py)。脚本生成模拟批注和修订，演示定位、留痕及修改清单。修改内容和意见映射为固定样例，尚未集成到插件。

## 隐私与检测

本地比对只覆盖已导入的资料和批次文稿。外部检测需要单独配置 Originality.ai 账户并在当前批次确认上传和计费。请使用 Cindy 的密钥管理功能，避免把凭证、未公开论文或检测回执提交到仓库。外部检测目前通过模拟接口测试，未验证真实付费送检。AI 指标不能单独证明作者身份。

## 本地开发

在仓库根目录执行以下命令。建议使用 Python 3.10 或更高版本和虚拟环境。Word 转 PDF 需要 LibreOffice 和可用的中文字体。浏览器测试使用 Playwright 和本机 Google Chrome。

    python3 -m venv .venv
    source .venv/bin/activate
    python -m pip install -r paperos/skills/paperos-writing/requirements.txt playwright
    python -m unittest discover -s tests
    python tests/roundtrip.py paperos/skills/paperos-writing
    python experiments/revision_demo.py
    for t in workflow graph side_scan side_shelf host_scan; do python tests/$t.py; done

浏览器测试使用模拟的 Cindy 任务回执。真实模型多节点执行仍需在 Cindy 中复核。打包时请选择 paperos 目录，入口声明见 [ghost.json](paperos/ghost.json)。插件附带资料、写作、演示、验收四项技能。额外的学术搜索、润色和演示工具需按使用环境另行配置。
