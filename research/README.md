# 论文研究工作台 1.8.0

在 Cindy 中导入 [joho-research-1.8.0.cindy](https://github.com/Joho6666/PaperOS/raw/refs/heads/main/dist/joho-research-1.8.0.cindy)，打开侧栏的「论文研究工作台」，展开「专业研究指南」。输入 080803T 可查看机器人工程的研究问题、仿真记录字段和复核方法。这个插件与 PaperOS 2.1.0 分别安装，项目数据各自保存。

## 从专业查到研究材料

[专业对照表](majors-2026.xlsx) 收录[教育部 2026 年本科专业目录](https://www.moe.gov.cn/srcsite/A08/moe_1034/s3882/202604/t20260427_1434931.html)中的 883 个专业。工作台按研究方法分配了 120 份指南，其中 72 个专业有同名指南，811 个专业共用相近方向的指南。共用时请对照任务书补充本专业的规范。来源链接用于查找原文，引用前需核实版本和页码。

- [研究总控](.agents/skills/paper-research/SKILL.md) 负责专业匹配、来源核验、排版与批量检查。
- [各方向 Skill](.agents/skills/) 分别提供 SKILL.md、references/knowledge.json 和 assets/worksheet.csv。插件内置指南副本，单独使用脚本时保留整个隐藏目录 .agents。
- [批处理说明](.agents/skills/paper-research/references/batch.md) 介绍如何按项目整理原稿、数据和证据。检测任务需要实际平台和真实报告，不能由本地检查推算查重率或 AIGC 比例。

## 本地复核

在本目录执行，需 Python 3.10 以上、Node.js、uv 和 Google Chrome。

    python3 .agents/skills/paper-research/scripts/discipline.py 080803T
    python3 scripts/catalog/build.py
    python3 scripts/sync_research_guides.py
    node tests/research_versions.js
    node tests/research_recovery.js
    uv run --no-project --with python-docx --with openpyxl --with playwright python -m unittest discover -s tests -p 'research_*.py'

生成脚本读取 scripts/catalog 下的专业目录和方法条目，重新生成 107 个方向的文件，并与原有 13 个方向一起写入插件。修改这些方向时先改对应的 txt 文件。目录已提取为 names.json，常规构建无需下载 PDF。若需重新提取，请将教育部原始目录保存为 scripts/catalog/moe2026.pdf，安装 PyMuPDF 后运行 extract.py，并在构建前复核代码与名称。
