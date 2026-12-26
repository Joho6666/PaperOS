---
name: paperos
description: PaperOS 论文与报告工作台（跨 Agent 版）。中文毕业论文、开题报告、课程/实训/调研报告、答辩 PPT 的立项、优秀案例对标、文献与 Zotero、查重 AIGC 记录、规则精修与交付质检。当用户要写论文/开题/报告/答辩 PPT、管理论文项目或文献、核对查重报告时使用。
---

# PaperOS（命令行版）

PaperOS 的 48 个工具可以通过命令行调用。如果当前环境已经接入名为 `paperos` 的 MCP 服务器，直接调用 MCP 工具，不必走命令行。

    node "{{PAPEROS_CLI}}" tools                 # 列出全部工具和用途
    node "{{PAPEROS_CLI}}" schema <工具名>         # 查看参数
    node "{{PAPEROS_CLI}}" call <工具名> '<JSON参数>'  # 调用，结果为 JSON
    node "{{PAPEROS_CLI}}" call <工具名> @args.json   # 参数较长时写入文件
    node "{{PAPEROS_CLI}}" skill <名称>            # 读取配套写作/质检/PPT/资料规范

JSON 参数在 Windows PowerShell 中容易被引号破坏，优先写入文件再用 `@文件` 传入。

## 工作顺序

1. 单篇任务：先 `exemplar_library` 匹配同类真实案例，再 `plan_batch` 生成逐项方案，由你在当前对话中按方案写出文件。不要另起后台任务。
2. 项目与资料：`project_workspace`（建项、进度）、`project_knowledge`（登记产出文件）、`zotero_sync`（本机 Zotero 需保持运行）。
3. 写作规范：按任务读取 `skill paperos-writing`、`skill paperos-slides`、`skill paperos-sources`、`skill paperos-audit`，其中给出的 Python 脚本路径可直接运行。
4. 交付前：`format_check`、`integrity_check`、`readiness_audit`，查重或 AIGC 报告用 `import_detection_report` 登记。

## 限制

- 批量画布（`production_board` 的派发执行）和侧栏界面只在 Cindy 中可用；其余工具在任何环境下行为一致。
- 引用、数据与研究结论必须由作者核实，不得编造文献或实验结果。
- 外部查重 `external_scan` 按次付费，只有用户明确授权时才调用。
