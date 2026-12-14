# 文献与数据来源审计规则

每条来源保留题名、作者、年份、期刊或出版社、DOI 或稳定 URL、检索日期、支持的论点和页码。来源卡片没有 DOI 或 URL 时标记为待核验。题名去空格后重复时人工确认是否为同一来源。数据库摘要只能帮助定位，不足以支持关键事实或数据。

研究数据还要记录原始文件、筛选条件、编码手册、变量定义、缺失值处理和复核人。法院判决、问卷和企业数据必须保持匿名化，不能把个人隐私写入项目记录。

## 批量检索与导入

例如，给 plan_literature_search 传入下面的参数，替换项目名和公开检索词。它只生成检索清单。Cindy 逐项调用学术套件执行查询，项目名、原稿和私人数据留在本地。

~~~json
{"jobs":[{"project":"课堂观察","queries":["课堂参与 观察编码","classroom engagement observation coding"]}],"limit":5}
~~~

保存学术套件原始 JSON 回执。可在最外层加 project、query、source 和真实的 retrievedAt，方便核对归属。缺少检索时间就留空，不能用整理文件的时间补填。对历史回执先人工确认项目。按次保留原始文件，尤其要区分成功但结果为空、网络失败和无法识别的响应。

把以下对象放入本地批处理清单的 projects 数组。批处理离线读回执，无法替代前面的联网检索。

~~~json
{"id":"教育01","project":"课堂观察","discipline":"教育学","searches":["教育01/中文.json","教育01/英文.json"]}
~~~

查看 candidates.json 和 manifest.json。search-2 对应清单中的第二个文件。即使有失败记录，成功的候选仍会保存。只需整理一个项目时可直接运行以下命令。

~~~sh
python3 ~/.agents/skills/paper-research/scripts/normalize_sources.py 教育01/中文.json 教育01/英文.json --project 课堂观察
~~~

逐项对照题名和 DOI。评论、推荐、更正和撤稿提示只能辅助辨别记录类型，仍需核对出版方页面。同名不同 DOI 可能是预印本和期刊版，也可能是两篇独立作品。先按研究需要选定版本。将 project 与选中的 sources 传给 import_sources，检查 conflicts 后再决定如何处理同名记录。DOI 元数据可核对书目信息，文献能否支持具体论点还要看原文。
