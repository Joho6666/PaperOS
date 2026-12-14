# 在本地复核多份研究材料

每项的 discipline 可填专业全名或代码字符串，如 "080803T"。保留前导零。同用一份指南的不同专业也应分别建项。

把清单保存为 jobs.json。每个项目单独建文件夹，放入作者提供的原稿、脱敏数据和工作台导出的研究包。以下文件名与列名仅作示例。先核对原表的编码和列名，再替换示例值。


```JSON
{
  "projects": [
    {
      "id": "问卷01",
      "project": "实习体验研究",
      "packet": "问卷01/研究包.json",
      "data": "问卷01/问卷.csv",
      "analysis": {
        "numeric": ["得分"], "categorical": ["年级", "岗位"],
        "group": "年级", "cross": ["年级", "岗位"],
        "id_column": "编号", "missing": ["NA"]
      },
      "docx": "问卷01/作者原稿.docx",
      "format": {"start_section": 2, "line_spacing": 1.5}
    },
    {"id": "案例02", "docx": "案例02/草稿.docx"}
  ]
}
```

在清单目录运行。第二条命令只重跑指定项目，每次生成一个新目录。

```sh
uv run --no-project --with python-docx --with openpyxl python ~/.agents/skills/paper-research/scripts/batch_research.py jobs.json results
uv run --no-project --with python-docx --with openpyxl python ~/.agents/skills/paper-research/scripts/batch_research.py jobs.json results --only 问卷01
```

项目 ID 最长 64 个字符，可用常用汉字、英文字母、数字、下划线和短横线。大小写不同也算重名。路径相对清单目录填写，文件必须位于其中。研究包可直接使用工作台 export_research_packet 返回的对象或其中的 packet。project 要和工作台标题完全一致。表格与文档没有内置的项目标识，运行前需人工核对归属。

## 怎样看结果

先打开 manifest.json，核对输入文件的 SHA256 和各项目的 errors、review。failed 表示至少一项处理失败，命令退出码为 1。同一项目里已完成的其他检查仍可查看。review 表示有待核对项。processed 只说明所选步骤运行结束。任何状态都不能证明论文通过检测。结果目录可能包含敏感的分组和题名，按原材料的权限保存。

- analysis.json 记录参数和描述统计。CSV 默认 UTF-8，可在 analysis 中设置 encoding 为 gb18030。XLSX 多工作表须写 sheet 名，公式和错误值请先核对并另存为纯值。空白行跳过。invalidRows 和 duplicateRows 从表头第 1 条记录开始计数，保留空行位置。无效数值不计入该列统计，重复 ID 保留。标准差按样本计算，少于两例留空。分类比例以该列非缺失记录为分母，交叉表只计两列都有值的记录。程序不做抽样、加权或插补。
- sources.json 检查来源卡片的完整性。题名、作者、年份和网址齐全后，仍需比对原文与引用的具体论点。
- audit.json 按正文方括号编号核对文末书目。missingReferences 表示文末缺项，uncited 表示正文未找到，duplicateReferences 表示编号重复。自动列表、脚注、作者年份制、目录字段及长表格下方的来源要另查。
- 省略 format 时只审计。需要副本时，先按学校模板指定正文起始节 start_section 或起始段落 start_paragraph，均从 1 起算。margins 按上、下、左、右填厘米数。page_numbers 默认关闭，开启后只在空白普通页脚加页码。封面和正文同节时保留原页脚和页边距。检查 formatted.docx 的目录、分节、奇偶页、表格和脚注，并核对 format.json 中的提示。

## 按专业核对材料

有研究包时自动读取 project.discipline。没有研究包也能在 projects 数组中放入以下对象。材料名称采用对应指南中的原名，路径相对清单目录。

~~~json
{
  "id": "贸易01",
  "discipline": "国际经济与贸易",
  "materials": {
    "贸易数据下载记录": "贸易01/下载记录.txt",
    "HS版本对照表": "贸易01/版本表.xlsx",
    "份额计算底稿": "贸易01/计算表.xlsx"
  }
}
~~~

打开 discipline.json 查看研究示例和 missing 清单。脚本为非空文件计算 SHA256，发现重复内容会提醒核对。没有登记的材料也会列出，供研究者按课题取舍。若同一份底稿包含多个工作表，请逐项注明具体位置。unmappedTemplateVariables 只比较工作台模板与项目数据字典的字段名，不要求更改原始数据列名。清单与研究包专业冲突时，该项目的专业核对会报错。预览其他专业不会改动工作台中保存的专业。

## 专业底稿

匹配专业的项目会在 manifest.json 中记录 skill，在项目目录生成 worksheet.csv 空表。先按研究问题选取 discipline.json 中的 scenarios，再根据实际数据调整字段。references 记录方法来源，example 是练习情境。项目未匹配时不生成专业表，也不借用其他项目的材料。
