window.PAPEROS_REVERSE_INTEL = {
  "meta": {
    "source": "https://lyu.ai-or.com",
    "capturedAt": "2026-12-18",
    "version": "3.8.4-intel-5",
    "note": "脱敏逆向摘要；仅用于功能研究与 PaperOS 独立实现；服务端提示词、模型权重和完整算法不在可见范围内",
    "latestRound": 5,
    "latestTarget": "https://lyu.ai-or.com/chat-workbench/tools?type=rewrite"
  },
  "modules": [
    {
      "id": "workbench-home",
      "name": "工作台首页",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/chat-workbench",
      "summary": "展示立项与初稿、核心精修、图表与定稿等分组入口、额度余额与最近处理。",
      "migrationStatus": "migrated",
      "buttons": [
        "中",
        "企业 API",
        "图表与定稿",
        "客服帮助",
        "收起档案栏",
        "最近处理",
        "查看 API 接入方案",
        "核心精修",
        "立项与初稿",
        "论文隐私与数据处理说明",
        "隐私说明"
      ],
      "labels": [],
      "fields": [],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/c/config/open/academic-promotion-rewards"
      ]
    },
    {
      "id": "history",
      "name": "处理记录",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/chat-workbench/history",
      "summary": "查看历史任务与处理入口。",
      "migrationStatus": "reference",
      "buttons": [
        "中",
        "图表与定稿",
        "客服帮助",
        "核心精修",
        "立项与初稿",
        "隐私说明"
      ],
      "labels": [],
      "fields": [],
      "apiRefs": [
        "GET https://api.ai-or.com/c/config/open/academic-promotion-rewards",
        "GET https://api.ai-or.com/c/site/open/info"
      ]
    },
    {
      "id": "rewrite",
      "name": "降 AI 率 / 降重",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/chat-workbench/tools?type=rewrite",
      "summary": "段落精修与整篇文档；20,000 字限制；Word 导入；审阅高亮、纯净全文与双栏对照。",
      "migrationStatus": "migrated",
      "buttons": [
        "中",
        "图表与定稿",
        "填入学术样例",
        "审阅高亮",
        "客服帮助",
        "导入整篇 Word",
        "开始处理",
        "整篇文档",
        "核心精修",
        "段落精修",
        "立项与初稿",
        "纯净全文",
        "论文隐私说明",
        "隐私说明"
      ],
      "labels": [],
      "fields": [
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "在此粘贴需要降 AI 率或降重的论文段落（至少 50 字），例如：本研究以高校图书馆为例，考察安静程度、座位位置与学生学习行为的关系…",
          "maxLength": 20000
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/c/config/open/academic-promotion-rewards",
        "GET https://api.ai-or.com/cm/workbench/creative-points/open/rules",
        "GET https://api.ai-or.com/c/auth/user-info"
      ]
    },
    {
      "id": "detect",
      "name": "AI 内容检测",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/chat-workbench/tools?type=detect",
      "summary": "粘贴文本或导入文档，最大 50,000 字，支持样例与检测结果。",
      "migrationStatus": "migrated",
      "buttons": [
        "一键粘贴正文",
        "中",
        "图表与定稿",
        "填入检测样例",
        "填入测试样例",
        "客服帮助",
        "导入文档",
        "开始检测",
        "文本粘贴",
        "文档检测",
        "核心精修",
        "立项与初稿",
        "粘贴",
        "隐私说明"
      ],
      "labels": [],
      "fields": [
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "",
          "maxLength": 50000
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/c/config/open/academic-promotion-rewards",
        "GET https://api.ai-or.com/cm/workbench/creative-points/open/rules",
        "GET https://api.ai-or.com/c/auth/user-info"
      ]
    },
    {
      "id": "english",
      "name": "英文降低 AI 率",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/chat-workbench/tools?type=english",
      "summary": "英文段落或整篇文档精修，最大 20,000 字符，与中文精修共用对照界面。",
      "migrationStatus": "migrated",
      "buttons": [
        "中",
        "图表与定稿",
        "填入英文样例",
        "审阅高亮",
        "客服帮助",
        "导入整篇 Word",
        "开始处理",
        "整篇文档",
        "核心精修",
        "段落精修",
        "立项与初稿",
        "纯净全文",
        "论文隐私说明",
        "隐私说明"
      ],
      "labels": [],
      "fields": [
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "Paste an English academic paragraph or abstract (at least 20 words), e.g. \"This study examines seat selection in a university library…\"",
          "maxLength": 20000
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/c/config/open/academic-promotion-rewards",
        "GET https://api.ai-or.com/cm/workbench/creative-points/open/rules",
        "GET https://api.ai-or.com/c/auth/user-info"
      ]
    },
    {
      "id": "turnitin",
      "name": "Turnitin 文档检测",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/chat-workbench/turnitin",
      "summary": "上传文档并跳转到付费检测流程，页面显示 24.50 元。",
      "migrationStatus": "backlog",
      "buttons": [
        "中",
        "图表与定稿",
        "客服帮助",
        "核心精修",
        "立项与初稿",
        "选择文档并微信支付 24.50 元",
        "隐私说明"
      ],
      "labels": [],
      "fields": [
        {
          "tag": "input",
          "type": "file",
          "placeholder": "",
          "maxLength": null
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/c/config/open/academic-promotion-rewards"
      ]
    },
    {
      "id": "turnitin-forensics",
      "name": "Turnitin 报告核验",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/chat-workbench/turnitin-forensics",
      "summary": "上传检测报告进行核验分析。",
      "migrationStatus": "backlog",
      "buttons": [
        "中",
        "图表与定稿",
        "客服帮助",
        "开始核验",
        "核心精修",
        "立项与初稿",
        "隐私说明"
      ],
      "labels": [],
      "fields": [
        {
          "tag": "input",
          "type": "file",
          "placeholder": "",
          "maxLength": null
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/c/config/open/academic-promotion-rewards"
      ]
    },
    {
      "id": "revision",
      "name": "一键质检修复",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/chat-workbench/revision",
      "summary": "文档批注、补充建议、逐条对比、修改方案与质检下载；可选择不联动版式，只改文字。",
      "migrationStatus": "migrated",
      "buttons": [
        "AI 导师质检 49 点 提交前自查 不改正文，先帮初稿查错并打批注",
        "不联动 仅改文字 完全不碰原稿目录与版式，只改文字内容",
        "中",
        "仅 Word 批注 199 点 有批注版 只改文档右侧批注，不动其他段落",
        "仅粘贴建议 199 点 微信/邮件意见 文档没批注，贴入文字意见就能改",
        "修改方案 9",
        "图表与定稿",
        "客服帮助",
        "导出",
        "展开全部",
        "批注 + 建议混合 199 点 最常用 同时按文档批注与文字意见一次改完",
        "文档批注 3/4",
        "查看方案",
        "核心精修",
        "深度精排 +59 点 改完后按学校规范重排字体、行距与页眉页脚",
        "立项与初稿",
        "补充建议 8",
        "质检与下载",
        "轻量刷新 免费 · 推荐 保留你原来的排版，只自动更新目录和页码",
        "逐条对比 9",
        "重置",
        "隐私说明",
        "预览效果"
      ],
      "labels": [
        "#0 王导师 “需要配套管理调整”略显口语，请改为更严谨的学术表达，注意不要弄乱这里的文献上标[1]和后面公式。",
        "#1 王导师 表格 表3-2“数据与安全”一行的“需重点验证的风险”列，补充“批量导出缺少留痕”，与前文正文呼应。",
        "#2 王导师 如能拿到企业内部2025年度内控穿行测试真实底稿数据，请补到第六章实证验证中。",
        "#3 王导师 已解决 第二章财务风险与共享运营风险边界区分得很清楚，保留即可。",
        "方案 A：删比值行后移至 1.1（变为表 1-1）（推荐） 保留精简三行财务数据佐证研究背景，第三章概况用一句话衔接。",
        "方案 B：取消表 3-1，浓缩为一句话嵌入 3.1 不再单独列表，直接将三项核心财报数据写入第三章首段。",
        "海尔智家财务共享中心风险路径与防控措施研究（样例）.docx 183 KB · 内置示例 更换 待处理批注 3 章节 13 表格 3 引文 20 中文层级",
        "采纳"
      ],
      "fields": [
        {
          "tag": "input",
          "type": "checkbox",
          "placeholder": "",
          "maxLength": null
        },
        {
          "tag": "input",
          "type": "radio",
          "placeholder": "",
          "maxLength": null
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/c/config/open/academic-promotion-rewards",
        "GET https://api.ai-or.com/cm/workbench/creative-points/open/rules",
        "GET https://api.ai-or.com/c/auth/user-info"
      ]
    },
    {
      "id": "proposal",
      "name": "开题报告",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/chat-workbench/proposal",
      "summary": "模板模式、题目、篇幅 2,000–8,000 字、年份范围、文献数量、必引文献、研究方法、核心问题与学校要求。",
      "migrationStatus": "migrated",
      "buttons": [
        "+ 学校要求",
        "+ 核心问题",
        "+ 研究方法",
        "15篇",
        "20篇",
        "24篇",
        "30篇",
        "40篇",
        "AI 拟题",
        "专科",
        "中",
        "全文模板",
        "图表与定稿",
        "填入示例",
        "客服帮助",
        "封面与目录",
        "成稿预览",
        "无模板",
        "本科",
        "核心精修",
        "格式模板",
        "现状与引文",
        "生成开题报告",
        "生成记录",
        "硕士"
      ],
      "labels": [
        "包含实证数据分析 默认不选",
        "包含毕设产物 默认不选",
        "文献年份 近五年 近十年",
        "目标字数 2,000 字 3,000 字 4,000 字 5,000 字 6,000 字 8,000 字 10,000 字",
        "研究选题 *",
        "补充说明 选填"
      ],
      "fields": [
        {
          "tag": "input",
          "type": "text",
          "placeholder": "例如：高校图书馆移动检索界面的无障碍设计研究",
          "maxLength": 300
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "2,000 字",
            "3,000 字",
            "4,000 字",
            "5,000 字",
            "6,000 字",
            "8,000 字",
            "10,000 字"
          ]
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "近五年",
            "近十年"
          ]
        },
        {
          "tag": "input",
          "type": "text",
          "placeholder": "",
          "maxLength": null
        },
        {
          "tag": "input",
          "type": "checkbox",
          "placeholder": "",
          "maxLength": null
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "研究对象、方法思路或学校要求…",
          "maxLength": 12000
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "每行一条 GB/T 7714 题录，直接粘贴即可，例如：\n[1] 陈志远, 周琳. 高校图书馆移动检索系统可用性障碍与任务链路优化研究[J]. 图书情报工作, 2023, 67(14): 82-91.",
          "maxLength": 30000
        },
        {
          "tag": "input",
          "type": "file",
          "placeholder": "",
          "maxLength": null
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/c/config/open/academic-promotion-rewards"
      ]
    },
    {
      "id": "assignment",
      "name": "任务书",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/chat-workbench/assignment",
      "summary": "模板模式、题目、篇幅 800–3,000 字、检索方式、主要任务、调研实验、交付成果、进度与题录。",
      "migrationStatus": "migrated",
      "buttons": [
        "+ 主要任务",
        "+ 交付成果",
        "+ 调研实验",
        "AI 拟题",
        "专科",
        "中",
        "任务与要求",
        "全文模板",
        "图表与定稿",
        "填入示例",
        "客服帮助",
        "封面与结构",
        "成稿预览",
        "无模板",
        "本科",
        "核心精修",
        "格式模板",
        "生成任务书",
        "生成记录",
        "硕士",
        "立项与初稿",
        "系统检索",
        "自行提供",
        "进度与题录",
        "隐私说明"
      ],
      "labels": [
        "包含实证数据分析 默认不选",
        "包含毕设产物 默认不选",
        "导师要求 选填",
        "文献年份 近五年 近十年",
        "目标字数 800 字 1,000 字 1,200 字 1,500 字 2,000 字 3,000 字 4,000 字 5,000 字",
        "研究选题 *"
      ],
      "fields": [
        {
          "tag": "input",
          "type": "text",
          "placeholder": "例如：基于深度学习的城市交通流量短时预测系统设计与实现",
          "maxLength": 150
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "800 字",
            "1,000 字",
            "1,200 字",
            "1,500 字",
            "2,000 字",
            "3,000 字",
            "4,000 字",
            "5,000 字"
          ]
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "近五年",
            "近十年"
          ]
        },
        {
          "tag": "input",
          "type": "text",
          "placeholder": "",
          "maxLength": null
        },
        {
          "tag": "input",
          "type": "checkbox",
          "placeholder": "",
          "maxLength": null
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "指定任务、指标约束或学校格式规范…",
          "maxLength": 5000
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "每行一条 GB/T 7714 题录，直接粘贴即可，例如：\n[1] 刘建华, 陈浩. 基于多尺度时空图卷积的城市短时交通流预测方法[J]. 交通运输系统工程与信息, 2023, 23(4): 96-105.",
          "maxLength": 30000
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "有指定周次或起止日期时填写…",
          "maxLength": 2000
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/config/open/academic-promotion-rewards",
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/creative-points/open/rules",
        "GET https://api.ai-or.com/c/auth/user-info"
      ]
    },
    {
      "id": "thesis",
      "name": "毕业论文",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/chat-workbench/thesis",
      "summary": "分阶段生成、封面与摘要、三线表与黑白图、题录与随包归档。",
      "migrationStatus": "migrated",
      "buttons": [
        "+ 学校要求",
        "+ 核心问题",
        "+ 研究方法",
        "15篇",
        "20篇",
        "24篇",
        "30篇",
        "40篇",
        "AI 拟题",
        "三线表与黑白图",
        "专科",
        "中",
        "全文模板",
        "图表与定稿",
        "填入示例",
        "客服帮助",
        "封面与摘要",
        "成稿预览",
        "无模板",
        "本科",
        "核心精修",
        "格式模板",
        "生成毕业论文",
        "生成记录",
        "硕士"
      ],
      "labels": [
        "一级学科 / 专业 * 请选择一级学科",
        "写作要求 选填",
        "包含实证数据分析 默认不选",
        "包含毕设产物 默认不选",
        "学科门类 * 请选择学科 01 哲学 02 经济学 03 法学 04 教育学 05 文学 06 历史学 07 理学 08 工学 09 农学 10 医学 11 军事学 12 管理学 13 艺术学",
        "文献年份 近五年 近十年",
        "生成内容仅供参考，请自行核实。",
        "目标字数 5,000 字 6,000 字 8,000 字 10,000 字 12,000 字 15,000 字 20,000 字 25,000 字 30,000 字",
        "研究选题 *"
      ],
      "fields": [
        {
          "tag": "input",
          "type": "text",
          "placeholder": "例如：数字经济赋能制造业绿色低碳转型的机制研究",
          "maxLength": 300
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "请选择学科",
            "01 哲学",
            "02 经济学",
            "03 法学",
            "04 教育学",
            "05 文学",
            "06 历史学",
            "07 理学",
            "08 工学",
            "09 农学"
          ]
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "请选择一级学科"
          ]
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "5,000 字",
            "6,000 字",
            "8,000 字",
            "10,000 字",
            "12,000 字",
            "15,000 字",
            "20,000 字",
            "25,000 字",
            "30,000 字"
          ]
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "近五年",
            "近十年"
          ]
        },
        {
          "tag": "input",
          "type": "text",
          "placeholder": "",
          "maxLength": null
        },
        {
          "tag": "input",
          "type": "checkbox",
          "placeholder": "",
          "maxLength": null
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "研究视角、实证模型、核心论点或格式规范…",
          "maxLength": 12000
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "每行一条 GB/T 7714 题录，直接粘贴即可，例如：\n[1] 赵涛, 张智, 梁上坤. 数字经济、创业活跃度与高质量发展[J]. 管理世界, 2020, 36(10): 65-76.",
          "maxLength": 30000
        },
        {
          "tag": "input",
          "type": "file",
          "placeholder": "",
          "maxLength": null
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/c/config/open/academic-promotion-rewards",
        "GET https://api.ai-or.com/cm/workbench/creative-points/open/rules"
      ]
    },
    {
      "id": "diagrams",
      "name": "论文图表",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/chat-workbench/diagrams",
      "summary": "科研图表生成与历史记录，结合能力接口选择图表类型。",
      "migrationStatus": "migrated",
      "buttons": [
        "中",
        "图表与定稿",
        "客服帮助",
        "核心精修",
        "立项与初稿",
        "隐私说明"
      ],
      "labels": [],
      "fields": [],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/c/config/open/academic-promotion-rewards",
        "GET https://api.ai-or.com/cm/workbench/creative-points/open/rules"
      ]
    },
    {
      "id": "layout",
      "name": "论文排版",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/chat-workbench/format",
      "summary": "调用 Word 排版任务接口并查看历史。",
      "migrationStatus": "migrated",
      "buttons": [
        "1 页眉页码",
        "2 多级标题",
        "3 正文缩进",
        "4 三线表",
        "5 文献达标",
        "中",
        "仿真演示",
        "内置国标模板",
        "原 凌乱原稿",
        "国标通用 · 本科人文社科 GB/T 7713.1 兼容一、（一）与数字层级 · 楷体摘要正文 · 小五号单倍脚注样式",
        "国标通用 · 本科理工类 GB/T 7713.1 推荐 1 / 1.1 多级编号 · 宋体+TNR 小四 · 五号三线表 · 罗马/阿拉伯分节页码",
        "国标通用 · 硕博学位论文 2025 新国标 对齐 GB/T 7713.1-2025 · 固定 20 磅行距 · 中英摘要独立分页与奇偶页眉",
        "图表与定稿",
        "学术期刊投稿小论文 GB/T 7713.2 无独立封面目录 · 题名与中英摘要通栏 · 支持正文单栏或双栏排版",
        "学校 Word 模板",
        "客服帮助",
        "展开预览",
        "开始论文排版",
        "排版记录",
        "核心精修",
        "立项与初稿",
        "规范 PDF / 文字",
        "隐私说明"
      ],
      "labels": [
        "01 上传你的论文原稿 原稿 直接上传写好的正文，一字不删改、不丢图、不乱公式 选择或拖放 支持 DOC / DOCX · 单个文件不超过 24 MB"
      ],
      "fields": [
        {
          "tag": "input",
          "type": "file",
          "placeholder": "",
          "maxLength": null
        },
        {
          "tag": "input",
          "type": "text",
          "placeholder": "可选，如：××大学本科毕业论文（留空则不显示页眉文字）",
          "maxLength": 60
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/c/config/open/academic-promotion-rewards",
        "GET https://api.ai-or.com/cm/workbench/creative-points/open/rules"
      ]
    },
    {
      "id": "ppt",
      "name": "答辩 PPT",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/chat-workbench/ppt",
      "summary": "生成答辩 PPT、讲稿和问答，支持任务历史。",
      "migrationStatus": "migrated",
      "buttons": [
        "+ 原稿排期转甘特进度表",
        "+ 强化创新点与可行性",
        "+ 提炼国内外文献矩阵",
        "+ 重绘 16:9 技术路线图",
        "01 封面",
        "02 目录",
        "03 交大思源 · 饮水思源 · 科创海蓝 ↗",
        "03 文献 / 痛点",
        "04 技术路线 / 模型",
        "05 排期 / 实证",
        "06 文献 / 致谢",
        "10分钟",
        "10页",
        "12页",
        "15分钟",
        "15页",
        "18页",
        "20页",
        "5分钟",
        "8分钟",
        "8页",
        "English",
        "专科",
        "中",
        "中文"
      ],
      "labels": [
        "导师要求与补充说明 选填",
        "开题专版 01 清华紫荆",
        "开题专版 02 燕园未名",
        "开题专版 03 交大思源",
        "开题专版 04 求是青蓝",
        "开题专版 05 青云金墨",
        "开题专版 06 珞珈云青",
        "开题专版 07 极简瑞式",
        "开题专版 08 南雍深岩",
        "生成答辩稿 +39 点 约 1100 字控时口播 · 写入 PPT 备注 + 讲稿 Word",
        "生成答辩预测 +29 点 靶向原稿薄弱点 · 考察意图避坑 + 三段式应答 Word"
      ],
      "fields": [
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "例如：突出四阶技术路线图与并发防超借方案，把报告里的进度表整理成甘特排期…",
          "maxLength": 12000
        },
        {
          "tag": "input",
          "type": "radio",
          "placeholder": "",
          "maxLength": null
        },
        {
          "tag": "input",
          "type": "checkbox",
          "placeholder": "",
          "maxLength": null
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/config/open/academic-promotion-rewards",
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/creative-points/open/rules"
      ]
    },
    {
      "id": "pricing",
      "name": "创作点价格",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/chat-workbench/pricing",
      "summary": "创作点、字符套餐、会员方案与使用建议。",
      "migrationStatus": "migrated",
      "buttons": [
        "中",
        "充值订单",
        "全系工具计费对照",
        "单篇过检 ¥ 28.80 ¥32 降 1.6 万字 AI 160 点 · 赠 16 ¥1.80/千字",
        "图表与定稿",
        "多轮稳过 省 ¥9.2 ¥ 56.80 ¥66 降 3.3 万字 AI 330 点 · 赠 46 ¥1.72/千字",
        "客服帮助",
        "寝室拼单 省 ¥162 ¥ 328 ¥490 降 24.5 万字 AI 2,450 点 · 赠 810 ¥1.34/千字",
        "微信支付",
        "支付宝",
        "核心精修",
        "正在读取账户…",
        "毕业全套 主推 ¥ 98.80 ¥124 降 6.2 万字 AI 620 点 · 赠 126 ¥1.59/千字",
        "点数明细",
        "硕士精修 省 ¥68 ¥ 188 ¥256 降 12.8 万字 AI 1,280 点 · 赠 340 ¥1.47/千字",
        "立项与初稿",
        "轻试水包 ¥ 14.65 降 7,500 字 AI 75 点 ¥1.95/千字",
        "隐私说明"
      ],
      "labels": [],
      "fields": [],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/c/config/open/academic-promotion-rewards",
        "GET https://api.ai-or.com/cm/workbench/creative-points/open/rules",
        "GET https://api.ai-or.com/cm/workbench/academic-coins/open/offers"
      ]
    },
    {
      "id": "cards",
      "name": "卡密 / 口令",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/chat-workbench/cards",
      "summary": "卡密兑换入口。",
      "migrationStatus": "backlog",
      "buttons": [
        "中",
        "图表与定稿",
        "客服帮助",
        "推广卡密",
        "推广口令",
        "普通卡密",
        "核心精修",
        "登录后兑换",
        "立即登录",
        "立项与初稿",
        "隐私说明"
      ],
      "labels": [],
      "fields": [
        {
          "tag": "input",
          "type": "text",
          "placeholder": "输入或粘贴工作台卡密",
          "maxLength": 64
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/c/config/open/academic-promotion-rewards"
      ]
    },
    {
      "id": "legacy-rewrite",
      "name": "舟吾净文 1.0",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/ai-reduce",
      "summary": "旧版降重页面，包含任务运行与改写入口。",
      "migrationStatus": "reference",
      "buttons": [
        "一键全文",
        "复制",
        "学术AI检测",
        "客服",
        "对比模式",
        "开始改写",
        "朱雀工作台",
        "段落降重",
        "清空",
        "结果模式",
        "英文专供",
        "论文图表",
        "问答"
      ],
      "labels": [],
      "fields": [
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "请在此粘贴或输入原文（最多20000字），然后点击开始改写选择模式进行降重降AI",
          "maxLength": null
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/m/site/open/info",
        "GET https://api.ai-or.com/c/work-mode/open/website-rewrite-tree",
        "GET https://api.ai-or.com/m/rewrite/task/running",
        "GET https://api.ai-or.com/m/notice/read-ids",
        "GET https://api.ai-or.com/m/notice/open/list"
      ]
    },
    {
      "id": "legacy-pricing",
      "name": "旧版价格页",
      "portal": "chat",
      "route": "https://lyu.ai-or.com/pricing",
      "summary": "旧版字符套餐与会员方案。",
      "migrationStatus": "reference",
      "buttons": [
        "会员套餐",
        "会员套餐有哪些权益？",
        "卡密激活",
        "口令领取",
        "同时购买字符套餐和会员套餐、优先使用哪个套餐？",
        "如何查看我的剩余字符数量？",
        "字符套餐",
        "字符套餐有使用期限吗？",
        "客服",
        "当前已有套餐、再购买会累加吗？",
        "立即购买",
        "问答",
        "限时卡"
      ],
      "labels": [],
      "fields": [],
      "apiRefs": [
        "GET https://api.ai-or.com/m/site/open/info",
        "GET https://api.ai-or.com/c/config/open/faq",
        "GET https://api.ai-or.com/m/rewrite/task/running",
        "GET https://api.ai-or.com/m/notice/open/list",
        "GET https://api.ai-or.com/m/notice/read-ids",
        "GET https://api.ai-or.com/c/subscription-shop/open/info?<query>",
        "GET https://api.ai-or.com/m/product/open/list",
        "GET https://api.ai-or.com/c/auth/user-info"
      ]
    },
    {
      "id": "media-home",
      "name": "阿灵创作首页",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench",
      "summary": "自媒体创作工具导航、额度与会员入口。",
      "migrationStatus": "reference",
      "buttons": [
        "AI 率检测",
        "一键成稿",
        "今日热榜",
        "从参考文章写初稿",
        "从热点写初稿",
        "企业与 API",
        "会员套餐",
        "全部工具",
        "公众号运营",
        "写文章",
        "客服",
        "导入文档",
        "我的草稿",
        "拟标题",
        "排版与发布",
        "搜索工具 ⌘K",
        "文章优化",
        "日程",
        "智能排版",
        "最近草稿",
        "灵感与创作",
        "爆款复刻",
        "真人改写",
        "邀请有礼"
      ],
      "labels": [],
      "fields": [
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "粘贴正文，或将文档拖到这里…",
          "maxLength": null
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/cm/media/membership/open/overview",
        "GET https://api.ai-or.com/c/auth/user-info"
      ]
    },
    {
      "id": "article-creator",
      "name": "文章创作",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench/article-creator",
      "summary": "多标题批量创作、通用要求、风格、500–2500 字、每标题多篇、并发生成、差异角度与联网检索。",
      "migrationStatus": "migrated",
      "buttons": [
        "1200 字",
        "1800 字",
        "2500 字",
        "500 字",
        "800 字",
        "亲切故事共鸣",
        "公众号深度长文",
        "客服",
        "工作台",
        "开始创作",
        "我的草稿",
        "排版与发布",
        "搜索工具 ⌘K",
        "文章优化",
        "文章预览",
        "灵感与创作",
        "结构化干货清单",
        "观点犀利克制",
        "配置个人模型"
      ],
      "labels": [
        "01 文章标题 每行一个，支持批量创作",
        "02 通用写作要求 选填",
        "03 篇幅与批量规格",
        "为每篇规划差异角度 （选 ≥2 篇可用）",
        "写作风格 选填 · 关联风格工坊",
        "同时生成 1 篇 2 篇 3 篇",
        "每个标题 1 篇 2 篇 3 篇 4 篇 5 篇 6 篇 7 篇 8 篇 9 篇 10 篇",
        "联网检索实时资料"
      ],
      "fields": [
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "输入文章标题，每行一个…",
          "maxLength": null
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "例如：面向职场新人，少用套话，多结合真实生活场景展开…",
          "maxLength": 18000
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "默认自然编辑风格"
          ]
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "1 篇",
            "2 篇",
            "3 篇",
            "4 篇",
            "5 篇",
            "6 篇",
            "7 篇",
            "8 篇",
            "9 篇",
            "10 篇"
          ]
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "1 篇",
            "2 篇",
            "3 篇"
          ]
        },
        {
          "tag": "input",
          "type": "checkbox",
          "placeholder": "",
          "maxLength": null
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/cm/media/membership/open/overview",
        "GET https://api.ai-or.com/c/auth/user-info"
      ]
    },
    {
      "id": "compose",
      "name": "一键成稿",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench/compose",
      "summary": "组合素材生成文章。",
      "migrationStatus": "reference",
      "buttons": [
        "一键优化成稿",
        "从选题写初稿",
        "分段编辑",
        "客服",
        "导入文档",
        "我的草稿",
        "排版与发布",
        "插入图片",
        "搜索工具 ⌘K",
        "文章优化",
        "段落",
        "源码",
        "灵感与创作",
        "稿件",
        "粘贴全文 ⌘ V",
        "试用示例稿"
      ],
      "labels": [
        "公众号 今日头条 小红书 知乎 小说 百家号 新闻资讯 通用",
        "智能推荐 原文 纸感清新",
        "最多 1 张 最多 2 张 最多 3 张 最多 4 张 最多 5 张 最多 6 张"
      ],
      "fields": [
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "公众号",
            "今日头条",
            "小红书",
            "知乎",
            "小说",
            "百家号",
            "新闻资讯",
            "通用"
          ]
        },
        {
          "tag": "input",
          "type": "checkbox",
          "placeholder": "",
          "maxLength": null
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "最多 1 张",
            "最多 2 张",
            "最多 3 张",
            "最多 4 张",
            "最多 5 张",
            "最多 6 张"
          ]
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "智能推荐",
            "原文",
            "纸感清新"
          ]
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "输入文章标题",
          "maxLength": 500
        },
        {
          "tag": "input",
          "type": "file",
          "placeholder": "",
          "maxLength": null
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "粘贴整篇文章，自动识别标题和正文",
          "maxLength": null
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/cm/media/membership/open/overview",
        "GET https://api.ai-or.com/c/auth/user-info"
      ]
    },
    {
      "id": "content-review",
      "name": "内容质量检测",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench/content-review",
      "summary": "文章质量分析与优化建议。",
      "migrationStatus": "migrated",
      "buttons": [
        "客服",
        "导入文稿",
        "工作台",
        "开始检测",
        "我的草稿",
        "排版与发布",
        "搜索工具 ⌘K",
        "文章优化",
        "添加到列表",
        "灵感与创作",
        "配置个人模型",
        "预检"
      ],
      "labels": [],
      "fields": [
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "粘贴需要检查的文章",
          "maxLength": null
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/cm/media/membership/open/overview"
      ]
    },
    {
      "id": "content-rewrite",
      "name": "内容改写",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench/content-rewrite",
      "summary": "自媒体文本改写与优化。",
      "migrationStatus": "reference",
      "buttons": [
        "不同角度 提炼主题重组叙事视角",
        "同角度 保留论证脉络与核心结构",
        "客服",
        "导入文件",
        "工作台",
        "开始改写",
        "我的草稿",
        "拆分多篇",
        "排版与发布",
        "搜索工具 ⌘K",
        "文章优化",
        "灵感与创作",
        "管理风格",
        "读取",
        "选用风格 / 提示词",
        "配置个人模型"
      ],
      "labels": [
        "参考链接 选填",
        "改写原文",
        "改写方向",
        "每篇生成 1 篇 2 篇 3 篇",
        "目标字数 跟随原文 约 500 字 约 800 字 约 1200 字 约 1800 字 约 2500 字",
        "补充要求 选填"
      ],
      "fields": [
        {
          "tag": "input",
          "type": "text",
          "placeholder": "粘贴公开文章链接",
          "maxLength": 2048
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "粘贴需要改写的内容",
          "maxLength": null
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "例如：适合公众号阅读",
          "maxLength": 18000
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "跟随原文",
            "约 500 字",
            "约 800 字",
            "约 1200 字",
            "约 1800 字",
            "约 2500 字"
          ]
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "1 篇",
            "2 篇",
            "3 篇"
          ]
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/cm/media/membership/open/overview",
        "GET https://api.ai-or.com/c/auth/user-info"
      ]
    },
    {
      "id": "media-format",
      "name": "精美排版",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench/format",
      "summary": "公众号排版样式、预览、导出与导入。",
      "migrationStatus": "reference",
      "buttons": [
        "AI 率检测",
        "保存草稿",
        "公众号",
        "分段编辑",
        "复制排版",
        "客服",
        "导入文章",
        "导出 .docx",
        "导出 .md",
        "工作台",
        "我的草稿",
        "排版与发布",
        "排版风格",
        "插入图片",
        "插入图片链接",
        "搜索工具 ⌘K",
        "文章优化",
        "文章内容",
        "文章草稿",
        "段落",
        "源码",
        "灵感与创作",
        "独立网页 .html",
        "继续写一段，或拖入图片",
        "配当前"
      ],
      "labels": [
        "上传图片",
        "导入文档图片（链接可访问）",
        "文章标题 选填",
        "最多 1 张 2 张 3 张 4 张 5 张 6 张"
      ],
      "fields": [
        {
          "tag": "input",
          "type": "checkbox",
          "placeholder": "",
          "maxLength": null
        },
        {
          "tag": "input",
          "type": "text",
          "placeholder": "为文章添加标题",
          "maxLength": 500
        },
        {
          "tag": "input",
          "type": "file",
          "placeholder": "",
          "maxLength": null
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "输入正文，也可将图片拖到段落之间",
          "maxLength": null
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "1 张",
            "2 张",
            "3 张",
            "4 张",
            "5 张",
            "6 张"
          ]
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "HTML",
            "Markdown",
            "Word（基础格式）"
          ]
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/cm/media/format/open/styles/previews",
        "GET https://api.ai-or.com/cm/media/format/open/styles",
        "GET https://api.ai-or.com/c/auth/user-info",
        "GET https://api.ai-or.com/cm/media/membership/open/overview"
      ]
    },
    {
      "id": "hot-list",
      "name": "今日热榜",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench/hot-list",
      "summary": "微博等平台热榜数据，用于选题。",
      "migrationStatus": "backlog",
      "buttons": [
        "今日头条 资讯热点与大众关注",
        "刷新榜单",
        "客服",
        "工作台",
        "微博 实时民生与社会热议",
        "我的草稿",
        "抖音 短视频爆款话题风向",
        "排版与发布",
        "搜索工具 ⌘K",
        "文章优化",
        "灵感与创作",
        "百度 全网高频检索趋势",
        "知乎 深度讨论与高赞问答",
        "配置个人模型"
      ],
      "labels": [],
      "fields": [],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/c/media/open/list?<query>",
        "GET https://api.ai-or.com/cm/media/membership/open/overview",
        "GET https://api.ai-or.com/c/auth/user-info"
      ]
    },
    {
      "id": "human-rewrite",
      "name": "真人改写",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench/human-rewrite",
      "summary": "人物化、去 AI 味改写，支持自动能力查询。",
      "migrationStatus": "reference",
      "buttons": [
        ".docx",
        ".md",
        "AI 率检测",
        "一键填入左侧体验 →",
        "内容检测",
        "升级额度 →",
        "去排版",
        "填入示例文案",
        "复制",
        "复制全文",
        "存草稿",
        "审阅高亮",
        "客服",
        "导入文件 TXT / MD / DOCX",
        "导入本地文稿",
        "开始改写",
        "我的草稿",
        "排版与发布",
        "搜索工具 ⌘K",
        "文章优化",
        "清空",
        "灵感与创作",
        "真人直改",
        "纯净全文",
        "经典五档"
      ],
      "labels": [],
      "fields": [
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "粘贴需要去 AI 味的公众号文章、小红书笔记或初稿，支持拖拽 TXT / MD / DOCX 文件导入…",
          "maxLength": 100000
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/c/auth/user-info",
        "GET https://api.ai-or.com/cm/media/membership/open/overview",
        "GET https://api.ai-or.com/cm/media/human-rewrite/automatic/capability"
      ]
    },
    {
      "id": "media-detection",
      "name": "AI 率检测",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench/media-detection",
      "summary": "自媒体正文检测，最大 50,000 字，支持导入、样例与下载报告。",
      "migrationStatus": "migrated",
      "buttons": [
        "下载报告",
        "填入示例",
        "填入示例文稿",
        "客服",
        "导入文件",
        "导入文档检测",
        "工作台",
        "开始检测",
        "我的草稿",
        "排版与发布",
        "搜索工具 ⌘K",
        "文本粘贴",
        "文档导入",
        "文章优化",
        "最近记录",
        "灵感与创作",
        "配置个人模型"
      ],
      "labels": [
        "检测正文"
      ],
      "fields": [
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "在此粘贴公众号、小红书、知乎、头条等自媒体正文，快速检测全文及逐段 AI 含量比例…",
          "maxLength": 50000
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/c/auth/user-info",
        "GET https://api.ai-or.com/cm/media/membership/open/overview"
      ]
    },
    {
      "id": "membership",
      "name": "会员套餐",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench/membership",
      "summary": "创作者会员方案与额度。",
      "migrationStatus": "reference",
      "buttons": [
        "客服",
        "工作台",
        "我的草稿",
        "排版与发布",
        "搜索工具 ⌘K",
        "文章优化",
        "灵感与创作",
        "配置个人模型"
      ],
      "labels": [],
      "fields": [],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/cm/media/membership/open/overview",
        "GET https://api.ai-or.com/c/auth/user-info"
      ]
    },
    {
      "id": "models",
      "name": "模型配置",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench/models",
      "summary": "配置个人模型与 API 密钥，支持多种模型供应商。",
      "migrationStatus": "reference",
      "buttons": [
        "客服",
        "工作台",
        "我的草稿",
        "排版与发布",
        "搜索工具 ⌘K",
        "文章优化",
        "查看降 AI 会员额度",
        "查询余额",
        "灵感与创作",
        "登录并绑定密钥",
        "登录配置密钥",
        "立即登录 / 注册",
        "配置个人模型",
        "配置指引"
      ],
      "labels": [
        "DeepSeek API Key",
        "模型供应商",
        "腾讯云 Makers API Key"
      ],
      "fields": [
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "DeepSeek",
            "OpenAI GPT",
            "Google Gemini",
            "OpenAI 兼容接口 / 中转站",
            "Claude / Anthropic 兼容（API Key）",
            "Claude / Anthropic 兼容（Bearer Token）"
          ]
        },
        {
          "tag": "input",
          "type": "password",
          "placeholder": "登录后绑定个人密钥",
          "maxLength": 256
        },
        {
          "tag": "input",
          "type": "password",
          "placeholder": "登录后绑定 Makers 密钥",
          "maxLength": 256
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/cm/media/membership/open/overview"
      ]
    },
    {
      "id": "prompts",
      "name": "提示词库",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench/prompts",
      "summary": "管理个人提示词与风格。",
      "migrationStatus": "reference",
      "buttons": [
        "全部 0",
        "客服",
        "工作台",
        "我的草稿",
        "排版与发布",
        "搜索工具 ⌘K",
        "文章优化",
        "新建提示词",
        "灵感与创作",
        "配置个人模型"
      ],
      "labels": [],
      "fields": [
        {
          "tag": "input",
          "type": "text",
          "placeholder": "搜索人设、行业领域或关键词…",
          "maxLength": null
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/c/auth/user-info",
        "GET https://api.ai-or.com/cm/media/membership/open/overview"
      ]
    },
    {
      "id": "reference-creator",
      "name": "参考创作",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench/reference-creator",
      "summary": "按参考素材与风格（客观综述、科普、观点评论、叙事）生成文章。",
      "migrationStatus": "reference",
      "buttons": [
        "1200 字",
        "1800 字",
        "2500 字",
        "500 字",
        "800 字",
        "公众号叙事感",
        "创作结果",
        "客服",
        "客观深度综述",
        "工作台",
        "开始参考创作",
        "我的草稿",
        "排版与发布",
        "搜索工具 ⌘K",
        "文章优化",
        "添加素材",
        "灵感与创作",
        "独到观点评论",
        "管理风格",
        "选用风格 / 提示词",
        "通俗科普解读",
        "配置个人模型"
      ],
      "labels": [
        "01 主题或核心大纲",
        "02 写作基调与要求 选填",
        "03 参考素材 选填 · 最多 5 份",
        "04 目标篇幅"
      ],
      "fields": [
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "输入想创作的核心议题、论点或章节大纲…",
          "maxLength": 500
        },
        {
          "tag": "input",
          "type": "text",
          "placeholder": "例如：融合多方资料核心论据，面向新手，表达清晰克制",
          "maxLength": 2000
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/cm/media/membership/open/overview"
      ]
    },
    {
      "id": "style-workshop",
      "name": "风格工坊",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench/style-workshop",
      "summary": "粘贴两段样例，拆解写作风格并按主题创作。",
      "migrationStatus": "reference",
      "buttons": [
        "客服",
        "导入文件",
        "工作台",
        "开始创作",
        "我的草稿",
        "我的风格",
        "拆解风格",
        "排版与发布",
        "搜索工具 ⌘K",
        "文章优化",
        "添加",
        "灵感与创作",
        "配置个人模型",
        "风格编辑"
      ],
      "labels": [
        "文章主题",
        "生成篇数 1 篇 2 篇 3 篇",
        "目标字数 约 500 字 约 800 字 约 1200 字 约 1800 字 约 2500 字"
      ],
      "fields": [
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "粘贴样本 1（建议 200 字以上真实段落）",
          "maxLength": 4000
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "粘贴样本 2（建议 200 字以上真实段落）",
          "maxLength": 4000
        },
        {
          "tag": "input",
          "type": "text",
          "placeholder": "输入文章主题",
          "maxLength": 500
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "约 500 字",
            "约 800 字",
            "约 1200 字",
            "约 1800 字",
            "约 2500 字"
          ]
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "1 篇",
            "2 篇",
            "3 篇"
          ]
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/cm/media/membership/open/overview"
      ]
    },
    {
      "id": "title-creator",
      "name": "标题创作",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench/title-creator",
      "summary": "按平台、字数、悬念/数字/延续/两段/三段写法批量生成标题。",
      "migrationStatus": "reference",
      "buttons": [
        "10",
        "20",
        "22字以内",
        "5",
        "三段式 场景 · 冲突 · 结果",
        "两段式 痛点切入 · 核心观点",
        "创作结果",
        "反常识悬念",
        "客服",
        "工作台",
        "延续写法 自然连贯 · 一气呵成",
        "我的收藏",
        "我的草稿",
        "排版与发布",
        "搜索工具 ⌘K",
        "数字干货感",
        "文章优化",
        "灵感与创作",
        "生成标题",
        "管理风格",
        "适合公众号",
        "选用风格 / 提示词",
        "配置个人模型"
      ],
      "labels": [
        "01 主题或参考标题",
        "02 补充要求 选填",
        "03 标题段式风格",
        "生成数量"
      ],
      "fields": [
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "输入主题、关键词、核心观点或参考爆款标题…",
          "maxLength": 3000
        },
        {
          "tag": "input",
          "type": "text",
          "placeholder": "例如：适合公众号，不超过 20 字，语气克制有共鸣",
          "maxLength": 500
        },
        {
          "tag": "input",
          "type": "number",
          "placeholder": "",
          "maxLength": null
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/cm/media/membership/open/overview",
        "GET https://api.ai-or.com/c/auth/user-info"
      ]
    },
    {
      "id": "viral-creator",
      "name": "爆款复刻",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench/viral-creator",
      "summary": "从公开文章提取风格骨架并迁移到新主题。",
      "migrationStatus": "backlog",
      "buttons": [
        "1200 字",
        "1800 字",
        "2500 字",
        "500 字",
        "800 字",
        "公众号长文",
        "客服",
        "小红书笔记感",
        "工作台",
        "开始复刻创作",
        "我的草稿",
        "拆解风格与骨架",
        "排版与发布",
        "搜索工具 ⌘K",
        "文章优化",
        "灵感与创作",
        "真实故事共鸣",
        "管理风格",
        "职场深度干货",
        "读取链接正文",
        "选用风格 / 提示词",
        "配置个人模型"
      ],
      "labels": [
        "01 导入爆款样本 读取链接或直接粘贴正文",
        "02 设定新创作主题",
        "03 目标篇幅与篇数",
        "参考正文",
        "生成篇数 1 篇 2 篇 3 篇",
        "补充要求 选填",
        "风格拆解 可微调"
      ],
      "fields": [
        {
          "tag": "input",
          "type": "text",
          "placeholder": "粘贴公众号或公开文章链接…",
          "maxLength": null
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "也可直接粘贴爆款文章正文…",
          "maxLength": 12000
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "点击左侧「拆解风格与骨架」，提取叙事节奏与句式特点…",
          "maxLength": 4000
        },
        {
          "tag": "input",
          "type": "text",
          "placeholder": "输入你想迁移复刻的新主题或核心观点…",
          "maxLength": 500
        },
        {
          "tag": "input",
          "type": "text",
          "placeholder": "例如：面向年轻读者，替换全部案例，保持自然口语",
          "maxLength": 2000
        },
        {
          "tag": "select",
          "type": "select-one",
          "placeholder": "",
          "maxLength": null,
          "options": [
            "1 篇",
            "2 篇",
            "3 篇"
          ]
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/cm/media/membership/open/overview"
      ]
    },
    {
      "id": "wechat",
      "name": "公众号运营",
      "portal": "media",
      "route": "https://lyu.ai-or.com/media-workbench/wechat",
      "summary": "公众号草稿、图片素材、封面与预览。",
      "migrationStatus": "backlog",
      "buttons": [
        "从素材库选择",
        "公众号账号",
        "分段编辑",
        "图文封面 待选择",
        "图片素材",
        "客服",
        "导入草稿",
        "工作台",
        "我的草稿",
        "排版与发布",
        "插入图片",
        "搜索工具 ⌘K",
        "效果预览",
        "文章优化",
        "文章标题 待填写",
        "正在读取公众号",
        "正文与图片 待填写",
        "段落",
        "源码",
        "灵感与创作",
        "目标公众号 读取中…",
        "继续写一段，或拖入图片",
        "草稿",
        "配置个人模型"
      ],
      "labels": [
        "0 / 64",
        "连接公众号后上传封面 JPG、PNG · 最大 2 MB · 建议比例 2.35∶1"
      ],
      "fields": [
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "填写文章标题",
          "maxLength": 64
        },
        {
          "tag": "input",
          "type": "file",
          "placeholder": "",
          "maxLength": null
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "输入正文，也可将图片拖到段落之间",
          "maxLength": null
        },
        {
          "tag": "input",
          "type": "text",
          "placeholder": "选填，显示在标题下方",
          "maxLength": 20
        },
        {
          "tag": "textarea",
          "type": "textarea",
          "placeholder": "留空则由正文自动截取",
          "maxLength": 120
        },
        {
          "tag": "input",
          "type": "text",
          "placeholder": "https://",
          "maxLength": 512
        }
      ],
      "apiRefs": [
        "GET https://api.ai-or.com/c/site/open/info",
        "GET https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
        "GET https://api.ai-or.com/c/auth/user-info",
        "GET https://api.ai-or.com/cm/media/membership/open/overview"
      ]
    }
  ],
  "apiCatalog": [
    {
      "method": "GET",
      "url": "https://api.ai-or.com/c/site/open/info",
      "dataClass": "public-config",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture",
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "data",
        "msg",
        "success"
      ],
      "moduleIds": [
        "article-creator",
        "assignment",
        "cards",
        "compose",
        "content-review",
        "content-rewrite",
        "detect",
        "diagrams",
        "english",
        "history",
        "hot-list",
        "human-rewrite",
        "layout",
        "media-detection",
        "media-format",
        "media-home",
        "membership",
        "models",
        "ppt",
        "pricing",
        "prompts",
        "proposal",
        "reference-creator",
        "revision",
        "rewrite",
        "style-workshop",
        "thesis",
        "title-creator",
        "turnitin",
        "turnitin-forensics",
        "viral-creator",
        "wechat",
        "workbench-home"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/c/config/open/academic-promotion-rewards",
      "dataClass": "account-or-payment",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture",
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "data",
        "msg",
        "success"
      ],
      "moduleIds": [
        "assignment",
        "cards",
        "detect",
        "diagrams",
        "english",
        "history",
        "layout",
        "ppt",
        "pricing",
        "proposal",
        "revision",
        "rewrite",
        "thesis",
        "turnitin",
        "turnitin-forensics",
        "workbench-home"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/open/info",
      "dataClass": "public-config",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "workbench-home"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/open/academic-promotion-rewards",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "workbench-home"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/cm/workbench/creative-points/open/rules",
      "dataClass": "public-config",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "data",
        "msg",
        "success"
      ],
      "moduleIds": [
        "assignment",
        "detect",
        "diagrams",
        "english",
        "layout",
        "ppt",
        "pricing",
        "revision",
        "rewrite",
        "thesis"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/c/auth/user-info",
      "dataClass": "account-or-payment",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture",
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "data",
        "msg",
        "success"
      ],
      "moduleIds": [
        "article-creator",
        "assignment",
        "compose",
        "content-rewrite",
        "detect",
        "english",
        "hot-list",
        "human-rewrite",
        "legacy-pricing",
        "media-detection",
        "media-format",
        "media-home",
        "membership",
        "prompts",
        "revision",
        "rewrite",
        "title-creator",
        "wechat"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/user-info",
      "dataClass": "user-specific",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "rewrite"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/creative-points/open/rules",
      "dataClass": "public-config",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "rewrite"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/open/logo/1080221830486163456",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "rewrite"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/cm/workbench/academic-coins/open/offers",
      "dataClass": "other",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "data",
        "msg",
        "success"
      ],
      "moduleIds": [
        "pricing"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/academic-coins/open/offers",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "pricing"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/m/site/open/info",
      "dataClass": "public-config",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture",
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "data",
        "msg",
        "success"
      ],
      "moduleIds": [
        "legacy-pricing",
        "legacy-rewrite"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/c/work-mode/open/website-rewrite-tree",
      "dataClass": "public-config",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture",
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "data",
        "msg",
        "success"
      ],
      "moduleIds": [
        "legacy-rewrite"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/m/rewrite/task/running",
      "dataClass": "task-api",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture",
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "msg",
        "success"
      ],
      "moduleIds": [
        "legacy-pricing",
        "legacy-rewrite"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/m/notice/read-ids",
      "dataClass": "other",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture",
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "data",
        "msg",
        "success"
      ],
      "moduleIds": [
        "legacy-pricing",
        "legacy-rewrite"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/m/notice/open/list",
      "dataClass": "public-config",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture",
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "data",
        "msg",
        "success"
      ],
      "moduleIds": [
        "legacy-pricing",
        "legacy-rewrite"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/open/website-rewrite-tree",
      "dataClass": "public-config",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "legacy-rewrite"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/task/running",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "legacy-rewrite"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/open/preview/1080221830486163456",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "legacy-rewrite"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/open/download/1107630839757275136",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "legacy-rewrite"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/read-ids",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "legacy-rewrite"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/open/list",
      "dataClass": "public-config",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "legacy-rewrite"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/c/config/open/faq",
      "dataClass": "other",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture",
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "data",
        "msg",
        "success"
      ],
      "moduleIds": [
        "legacy-pricing"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/c/subscription-shop/open/info?<query>",
      "dataClass": "public-config",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture",
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "msg",
        "success"
      ],
      "moduleIds": [
        "legacy-pricing"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/m/product/open/list",
      "dataClass": "public-config",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture",
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "data",
        "msg",
        "success"
      ],
      "moduleIds": [
        "legacy-pricing"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/open/faq",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "legacy-pricing"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/cm/workbench/promotion/open/media-rewards",
      "dataClass": "account-or-payment",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "data",
        "msg",
        "success"
      ],
      "moduleIds": [
        "article-creator",
        "compose",
        "content-review",
        "content-rewrite",
        "hot-list",
        "human-rewrite",
        "media-detection",
        "media-format",
        "media-home",
        "membership",
        "models",
        "prompts",
        "reference-creator",
        "style-workshop",
        "title-creator",
        "viral-creator",
        "wechat"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/cm/media/membership/open/overview",
      "dataClass": "public-config",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "article-creator",
        "compose",
        "content-review",
        "content-rewrite",
        "hot-list",
        "human-rewrite",
        "media-detection",
        "media-format",
        "media-home",
        "membership",
        "models",
        "prompts",
        "reference-creator",
        "style-workshop",
        "title-creator",
        "viral-creator",
        "wechat"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/promotion/open/media-rewards",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "media-home"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/membership/open/overview",
      "dataClass": "public-config",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "media-home"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/cm/media/format/open/styles/previews",
      "dataClass": "public-config",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "data",
        "msg",
        "success"
      ],
      "moduleIds": [
        "media-format"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/cm/media/format/open/styles",
      "dataClass": "public-config",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "data",
        "msg",
        "success"
      ],
      "moduleIds": [
        "media-format"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/format/open/styles",
      "dataClass": "public-config",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "media-format"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/format/open/styles/previews",
      "dataClass": "public-config",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "media-format"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/c/media/open/list?<query>",
      "dataClass": "public-config",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture",
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "data",
        "msg",
        "success"
      ],
      "moduleIds": [
        "hot-list"
      ]
    },
    {
      "method": "GET",
      "url": "https://api.ai-or.com/cm/media/human-rewrite/automatic/capability",
      "dataClass": "public-config",
      "confidence": "confirmed",
      "evidence": [
        "browser-network-capture"
      ],
      "requestKeys": [],
      "responseKeys": [
        "code",
        "data",
        "msg",
        "success"
      ],
      "moduleIds": [
        "human-rewrite"
      ]
    },
    {
      "method": "GET?",
      "url": "https://api.ai-or.com/human-rewrite/automatic/capability",
      "dataClass": "public-config",
      "confidence": "inferred",
      "evidence": [
        "browser-performance-resource"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": [
        "human-rewrite"
      ]
    },
    {
      "method": "UNKNOWN",
      "url": "/c/UvNmNuqqPfIZAAAAAAAAYFerqy6KmjezH/v1ktpoVZBr/PgCeMN7yl8AAAAAAACApmJLHW5jUVQWNDSP",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/auth/bind-referrer",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/auth/logout",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/auth/mail-bind",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/auth/transfer-ticket",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/auth/transfer-token",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/auth/username-change",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/config/open/commission-rules",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/config/open/privacy-policy",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/config/open/promotion-rewards",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/config/open/system",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/config/open/user-agreement",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/config/open/withdraw-fee-rate",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/config/open/workbench-commission-rules",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/config/open/workbench-withdraw-fee-rate",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/email/mail-bind",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/email/username-change",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/file",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/file/open/download/",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/file/open/logo/",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/file/upload",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/media/open/cover",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/product/order/status/",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/product/payment-methods",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/product/pre-pay/",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/subscription-shop/open/go",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/wechat/login",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/wechat/pre-login",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/c/wechat/site",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/academic-assignment/",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/academic-assignment/reference-queries",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/academic-assignment/references/format",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/academic-assignment/references/raw",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/academic-assignment/references/ror",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/academic-assignment/tasks",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/aigc-detect/",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/aigc-detect/5090",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/aigc-detect/page",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/chat-workbench/message",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/conversation-chart/excel",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/history/workflow/",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/history/workflow/page",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/history/workflow/zhuque-direct/",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/history/workflow/zhuque-direct/page",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/articles/compose-drafts",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/articles/drafts",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/articles/drafts/",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/articles/plan",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/articles/stream",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/compose/events",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/content/analyze",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/content/check",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/content/split",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/content/write",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/conversation",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/detection",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/detection/",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/detection/history",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/detection/report/",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/format/export",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/format/illustrate",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/format/import",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/format/open/render",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/format/open/styles",
      "dataClass": "public-config",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/format/open/styles/previews",
      "dataClass": "public-config",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/format/preference",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/human-rewrite",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/human-rewrite/automatic/capability",
      "dataClass": "public-config",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/human-rewrite/automatic/outcomes",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/human-rewrite/automatic/readiness",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/human-rewrite/detect",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/human-rewrite/tasks",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/human-rewrite/tasks/",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/membership/open/overview",
      "dataClass": "public-config",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/membership/orders",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/membership/overview",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/models",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/models/balance",
      "dataClass": "user-specific",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/models/key",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/models/mode",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/models/test",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/prompts",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/prompts/",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/reference/write",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/review/check",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/review/fix",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/review/lessons",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/review/lessons/",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/review/precheck",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/review/retry",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/review/verify",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/styles",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/styles/",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/styles/adjust",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/styles/extract",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/titles/saved",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/titles/saved/",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/titles/stream",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/viral/analyze",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/viral/compare",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/viral/fetch",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/viral/titles",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/viral/write",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/wechat/accounts",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/wechat/accounts/",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/wechat/authorization",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/zhuque",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/zhuque/detect",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/media/zhuque/key",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/myself/avatar",
      "dataClass": "user-specific",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/myself/char/page",
      "dataClass": "user-specific",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/myself/profile",
      "dataClass": "user-specific",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/notice/read/",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/order/",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/order/page",
      "dataClass": "account-or-payment",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/paper-diagram/capabilities",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/paper-diagram/generate",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/paper-diagram/history",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/paper-diagram/history/",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/paper-diagram/optimize",
      "dataClass": "task-api",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/product/card/batch/",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/product/card/my-batch/page",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    },
    {
      "method": "UNKNOWN",
      "url": "/m/product/card/my/page",
      "dataClass": "other",
      "confidence": "inferred",
      "evidence": [
        "javascript-bundle"
      ],
      "requestKeys": [],
      "responseKeys": [],
      "moduleIds": []
    }
  ],
  "pricing": {
    "source": "https://api.ai-or.com/cm/workbench/creative-points/open/rules",
    "observedAt": "2026-12-15",
    "note": "价格为当时登录会话观察到的公开规则快照，可能调整；PaperOS 仅用作本地用量估算参考。",
    "enabled": true,
    "rates": [
      {
        "tool": "REWRITE",
        "points": 10,
        "perCharacters": 1000
      },
      {
        "tool": "DETECT",
        "points": 6,
        "perCharacters": 1000
      },
      {
        "tool": "ENGLISH",
        "points": 20,
        "perCharacters": 1000
      },
      {
        "tool": "DIAGRAM",
        "points": 29,
        "perCharacters": 0
      },
      {
        "tool": "LARGE_DIAGRAM",
        "points": 49,
        "perCharacters": 0
      },
      {
        "tool": "PROPOSAL",
        "points": 159,
        "perCharacters": 0
      },
      {
        "tool": "ARTICLE",
        "points": 159,
        "perCharacters": 0
      },
      {
        "tool": "THESIS",
        "points": 399,
        "perCharacters": 0
      },
      {
        "tool": "PPT",
        "points": 159,
        "perCharacters": 0
      },
      {
        "tool": "PPT_SPEECH",
        "points": 39,
        "perCharacters": 0
      },
      {
        "tool": "PPT_QA",
        "points": 29,
        "perCharacters": 0
      },
      {
        "tool": "FORMAT",
        "points": 99,
        "perCharacters": 0
      },
      {
        "tool": "PAPER_AUDIT",
        "points": 49,
        "perCharacters": 0
      },
      {
        "tool": "PAPER_REVISION",
        "points": 199,
        "perCharacters": 0
      },
      {
        "tool": "PAPER_REVISION_FORMAT",
        "points": 59,
        "perCharacters": 0
      }
    ],
    "limits": {
      "pptIncludedPages": 15,
      "pptExtraPage": 10,
      "pptSpeechPoints": 39,
      "pptQaPoints": 29,
      "formatMaxCharacters": 30000,
      "rewriteMaxCharacters": 20000,
      "rewriteMinCharacters": 50,
      "detectMaxCharacters": 50000,
      "englishMaxCharacters": 20000
    },
    "rechargePlansObserved": [
      {
        "name": "轻试水包",
        "amountFen": 1465,
        "coins": 75
      },
      {
        "name": "单篇过检",
        "amountFen": 2880,
        "coins": 160
      },
      {
        "name": "多轮稳过",
        "amountFen": 5680,
        "coins": 330
      },
      {
        "name": "毕业全套",
        "amountFen": 9880,
        "coins": 620
      },
      {
        "name": "硕士精修",
        "amountFen": 18800,
        "coins": 1280
      }
    ],
    "mediaMembershipObserved": [
      {
        "planCode": "FREE",
        "planName": "免费版",
        "dailyQuotaChars": 1500,
        "singleLimit": 500
      },
      {
        "planCode": "CREATOR_LITE",
        "planName": "轻量创作者",
        "monthlyFen": 1880,
        "dailyQuotaChars": 3000,
        "singleLimit": 3000
      },
      {
        "planCode": "CREATOR_PRO",
        "planName": "专业矩阵",
        "monthlyFen": 5890,
        "dailyQuotaChars": 20000,
        "singleLimit": 12000
      }
    ]
  },
  "rules": {
    "rewrite": {
      "modes": [
        "段落精修",
        "整篇文档"
      ],
      "minChars": 50,
      "maxChars": 20000,
      "fileFormats": [
        ".docx",
        ".doc",
        ".txt",
        ".md"
      ],
      "maxFileMB": 20,
      "outputModes": [
        "审阅高亮",
        "纯净全文"
      ],
      "actions": [
        "双栏对照",
        "局部还原",
        "批注 Word 导出"
      ]
    },
    "detect": {
      "modes": [
        "文本粘贴",
        "文档检测"
      ],
      "maxChars": 50000
    },
    "english": {
      "modes": [
        "段落精修",
        "整篇文档"
      ],
      "maxChars": 20000
    },
    "revision": {
      "modes": [
        "不联动，仅改文字，完全不碰原稿目录与版式"
      ],
      "actions": [
        "文档批注",
        "补充建议",
        "预览效果",
        "逐条对比",
        "质检与下载",
        "导出"
      ]
    },
    "assignment": {
      "lengths": [
        800,
        1000,
        1200,
        1500,
        2000,
        3000
      ],
      "yearWindows": [
        "近五年",
        "近十年"
      ],
      "templateModes": [
        "无模板",
        "格式模板",
        "全文模板"
      ],
      "extraFields": [
        "主要任务",
        "调研实验",
        "交付成果",
        "学校格式规范",
        "进度周次或起止日期",
        "GB/T 7714 题录"
      ]
    },
    "proposal": {
      "lengths": [
        2000,
        3000,
        4000,
        5000,
        6000,
        8000
      ],
      "yearWindows": [
        "近五年",
        "近十年"
      ],
      "literatureCounts": [
        15,
        20,
        24,
        30,
        40
      ],
      "templateModes": [
        "无模板",
        "格式模板",
        "全文模板"
      ],
      "extraFields": [
        "必引文献 1~3 篇",
        "研究方法",
        "核心问题",
        "学校要求"
      ]
    },
    "articleCreator": {
      "stylesObserved": [
        "公众号深度长文",
        "亲切故事共鸣",
        "结构化干货清单",
        "观点犀利克制"
      ],
      "lengths": [
        500,
        800,
        1200,
        1800,
        2500
      ],
      "variantsPerTitle": [
        1,
        2,
        3,
        4,
        5,
        6,
        7,
        8,
        9,
        10
      ],
      "parallelCount": [
        1,
        2,
        3
      ],
      "options": [
        "为每篇规划差异角度",
        "联网检索实时资料"
      ]
    },
    "referenceCreator": {
      "stylesObserved": [
        "客观深度综述",
        "通俗科普解读",
        "独到观点评论",
        "公众号叙事感"
      ],
      "lengths": [
        500,
        800,
        1200,
        1800,
        2500
      ]
    },
    "titleCreator": {
      "options": [
        "适合公众号",
        "22字以内",
        "反常识悬念",
        "数字干货感",
        "延续写法",
        "两段式",
        "三段式"
      ],
      "counts": [
        5,
        10,
        20
      ]
    },
    "styleWorkshop": {
      "sampleInputs": 2,
      "sampleMaxChars": 4000,
      "lengths": [
        500,
        800,
        1200,
        1800,
        2500
      ],
      "variants": [
        1,
        2,
        3
      ]
    },
    "viralCreator": {
      "stylePresets": [
        "公众号长文",
        "小红书笔记感",
        "职场深度干货",
        "真实故事共鸣"
      ],
      "sourceMaxChars": 12000,
      "lengths": [
        500,
        800,
        1200,
        1800,
        2500
      ],
      "variants": [
        1,
        2,
        3
      ]
    },
    "diagrams": {
      "api": [
        "/m/paper-diagram/capabilities",
        "/m/paper-diagram/history"
      ]
    },
    "ppt": {
      "includedPages": 15,
      "extraPagePoints": 10,
      "speechPoints": 39,
      "qaPoints": 29
    }
  },
  "backlog": [
    {
      "id": "turnitin",
      "name": "Turnitin 文档检测",
      "route": "https://lyu.ai-or.com/chat-workbench/turnitin",
      "reason": "本次 3.1 暂不迁移或涉及费用/外部账号/未授权素材，保留接口与界面备查"
    },
    {
      "id": "turnitin-forensics",
      "name": "Turnitin 报告核验",
      "route": "https://lyu.ai-or.com/chat-workbench/turnitin-forensics",
      "reason": "本次 3.1 暂不迁移或涉及费用/外部账号/未授权素材，保留接口与界面备查"
    },
    {
      "id": "cards",
      "name": "卡密 / 口令",
      "route": "https://lyu.ai-or.com/chat-workbench/cards",
      "reason": "本次 3.1 暂不迁移或涉及费用/外部账号/未授权素材，保留接口与界面备查"
    },
    {
      "id": "hot-list",
      "name": "今日热榜",
      "route": "https://lyu.ai-or.com/media-workbench/hot-list",
      "reason": "本次 3.1 暂不迁移或涉及费用/外部账号/未授权素材，保留接口与界面备查"
    },
    {
      "id": "viral-creator",
      "name": "爆款复刻",
      "route": "https://lyu.ai-or.com/media-workbench/viral-creator",
      "reason": "本次 3.1 暂不迁移或涉及费用/外部账号/未授权素材，保留接口与界面备查"
    },
    {
      "id": "wechat",
      "name": "公众号运营",
      "route": "https://lyu.ai-or.com/media-workbench/wechat",
      "reason": "本次 3.1 暂不迁移或涉及费用/外部账号/未授权素材，保留接口与界面备查"
    },
    {
      "id": "payment-and-credit",
      "name": "创作点充值/订单/邀请返现",
      "reason": "PaperOS 仅做本地用量估算，不接入支付与返现接口"
    },
    {
      "id": "private-model-keys",
      "name": "个人模型密钥配置",
      "reason": "保留模型选择参考，密钥由 Cindy 安全托管，不迁移目标站点的密钥存储"
    },
    {
      "id": "task-post-endpoints",
      "name": "任务提交与流式结果接口",
      "reason": "接口路径已静态记录，未调用付费任务；需要时按功能逐项重构"
    }
  ],
  "featureMatrix": [
    {
      "module": "工作台首页",
      "id": "workbench-home",
      "route": "https://lyu.ai-or.com/chat-workbench",
      "status": "migrated",
      "reason": "展示立项与初稿、核心精修、图表与定稿等分组入口、额度余额与最近处理。",
      "apiCount": 2
    },
    {
      "module": "处理记录",
      "id": "history",
      "route": "https://lyu.ai-or.com/chat-workbench/history",
      "status": "reference",
      "reason": "查看历史任务与处理入口。",
      "apiCount": 2
    },
    {
      "module": "降 AI 率 / 降重",
      "id": "rewrite",
      "route": "https://lyu.ai-or.com/chat-workbench/tools?type=rewrite",
      "status": "migrated",
      "reason": "段落精修与整篇文档；20,000 字限制；Word 导入；审阅高亮、纯净全文与双栏对照。",
      "apiCount": 4
    },
    {
      "module": "AI 内容检测",
      "id": "detect",
      "route": "https://lyu.ai-or.com/chat-workbench/tools?type=detect",
      "status": "migrated",
      "reason": "粘贴文本或导入文档，最大 50,000 字，支持样例与检测结果。",
      "apiCount": 4
    },
    {
      "module": "英文降低 AI 率",
      "id": "english",
      "route": "https://lyu.ai-or.com/chat-workbench/tools?type=english",
      "status": "migrated",
      "reason": "英文段落或整篇文档精修，最大 20,000 字符，与中文精修共用对照界面。",
      "apiCount": 4
    },
    {
      "module": "Turnitin 文档检测",
      "id": "turnitin",
      "route": "https://lyu.ai-or.com/chat-workbench/turnitin",
      "status": "backlog",
      "reason": "上传文档并跳转到付费检测流程，页面显示 24.50 元。",
      "apiCount": 2
    },
    {
      "module": "Turnitin 报告核验",
      "id": "turnitin-forensics",
      "route": "https://lyu.ai-or.com/chat-workbench/turnitin-forensics",
      "status": "backlog",
      "reason": "上传检测报告进行核验分析。",
      "apiCount": 2
    },
    {
      "module": "一键质检修复",
      "id": "revision",
      "route": "https://lyu.ai-or.com/chat-workbench/revision",
      "status": "migrated",
      "reason": "文档批注、补充建议、逐条对比、修改方案与质检下载；可选择不联动版式，只改文字。",
      "apiCount": 4
    },
    {
      "module": "开题报告",
      "id": "proposal",
      "route": "https://lyu.ai-or.com/chat-workbench/proposal",
      "status": "migrated",
      "reason": "模板模式、题目、篇幅 2,000–8,000 字、年份范围、文献数量、必引文献、研究方法、核心问题与学校要求。",
      "apiCount": 2
    },
    {
      "module": "任务书",
      "id": "assignment",
      "route": "https://lyu.ai-or.com/chat-workbench/assignment",
      "status": "migrated",
      "reason": "模板模式、题目、篇幅 800–3,000 字、检索方式、主要任务、调研实验、交付成果、进度与题录。",
      "apiCount": 4
    },
    {
      "module": "毕业论文",
      "id": "thesis",
      "route": "https://lyu.ai-or.com/chat-workbench/thesis",
      "status": "migrated",
      "reason": "分阶段生成、封面与摘要、三线表与黑白图、题录与随包归档。",
      "apiCount": 3
    },
    {
      "module": "论文图表",
      "id": "diagrams",
      "route": "https://lyu.ai-or.com/chat-workbench/diagrams",
      "status": "migrated",
      "reason": "科研图表生成与历史记录，结合能力接口选择图表类型。",
      "apiCount": 3
    },
    {
      "module": "论文排版",
      "id": "layout",
      "route": "https://lyu.ai-or.com/chat-workbench/format",
      "status": "migrated",
      "reason": "调用 Word 排版任务接口并查看历史。",
      "apiCount": 3
    },
    {
      "module": "答辩 PPT",
      "id": "ppt",
      "route": "https://lyu.ai-or.com/chat-workbench/ppt",
      "status": "migrated",
      "reason": "生成答辩 PPT、讲稿和问答，支持任务历史。",
      "apiCount": 3
    },
    {
      "module": "创作点价格",
      "id": "pricing",
      "route": "https://lyu.ai-or.com/chat-workbench/pricing",
      "status": "migrated",
      "reason": "创作点、字符套餐、会员方案与使用建议。",
      "apiCount": 4
    },
    {
      "module": "卡密 / 口令",
      "id": "cards",
      "route": "https://lyu.ai-or.com/chat-workbench/cards",
      "status": "backlog",
      "reason": "卡密兑换入口。",
      "apiCount": 2
    },
    {
      "module": "舟吾净文 1.0",
      "id": "legacy-rewrite",
      "route": "https://lyu.ai-or.com/ai-reduce",
      "status": "reference",
      "reason": "旧版降重页面，包含任务运行与改写入口。",
      "apiCount": 5
    },
    {
      "module": "旧版价格页",
      "id": "legacy-pricing",
      "route": "https://lyu.ai-or.com/pricing",
      "status": "reference",
      "reason": "旧版字符套餐与会员方案。",
      "apiCount": 8
    },
    {
      "module": "阿灵创作首页",
      "id": "media-home",
      "route": "https://lyu.ai-or.com/media-workbench",
      "status": "reference",
      "reason": "自媒体创作工具导航、额度与会员入口。",
      "apiCount": 4
    },
    {
      "module": "文章创作",
      "id": "article-creator",
      "route": "https://lyu.ai-or.com/media-workbench/article-creator",
      "status": "migrated",
      "reason": "多标题批量创作、通用要求、风格、500–2500 字、每标题多篇、并发生成、差异角度与联网检索。",
      "apiCount": 4
    },
    {
      "module": "一键成稿",
      "id": "compose",
      "route": "https://lyu.ai-or.com/media-workbench/compose",
      "status": "reference",
      "reason": "组合素材生成文章。",
      "apiCount": 4
    },
    {
      "module": "内容质量检测",
      "id": "content-review",
      "route": "https://lyu.ai-or.com/media-workbench/content-review",
      "status": "migrated",
      "reason": "文章质量分析与优化建议。",
      "apiCount": 3
    },
    {
      "module": "内容改写",
      "id": "content-rewrite",
      "route": "https://lyu.ai-or.com/media-workbench/content-rewrite",
      "status": "reference",
      "reason": "自媒体文本改写与优化。",
      "apiCount": 4
    },
    {
      "module": "精美排版",
      "id": "media-format",
      "route": "https://lyu.ai-or.com/media-workbench/format",
      "status": "reference",
      "reason": "公众号排版样式、预览、导出与导入。",
      "apiCount": 6
    },
    {
      "module": "今日热榜",
      "id": "hot-list",
      "route": "https://lyu.ai-or.com/media-workbench/hot-list",
      "status": "backlog",
      "reason": "微博等平台热榜数据，用于选题。",
      "apiCount": 5
    },
    {
      "module": "真人改写",
      "id": "human-rewrite",
      "route": "https://lyu.ai-or.com/media-workbench/human-rewrite",
      "status": "reference",
      "reason": "人物化、去 AI 味改写，支持自动能力查询。",
      "apiCount": 5
    },
    {
      "module": "AI 率检测",
      "id": "media-detection",
      "route": "https://lyu.ai-or.com/media-workbench/media-detection",
      "status": "migrated",
      "reason": "自媒体正文检测，最大 50,000 字，支持导入、样例与下载报告。",
      "apiCount": 4
    },
    {
      "module": "会员套餐",
      "id": "membership",
      "route": "https://lyu.ai-or.com/media-workbench/membership",
      "status": "reference",
      "reason": "创作者会员方案与额度。",
      "apiCount": 4
    },
    {
      "module": "模型配置",
      "id": "models",
      "route": "https://lyu.ai-or.com/media-workbench/models",
      "status": "reference",
      "reason": "配置个人模型与 API 密钥，支持多种模型供应商。",
      "apiCount": 3
    },
    {
      "module": "提示词库",
      "id": "prompts",
      "route": "https://lyu.ai-or.com/media-workbench/prompts",
      "status": "reference",
      "reason": "管理个人提示词与风格。",
      "apiCount": 4
    },
    {
      "module": "参考创作",
      "id": "reference-creator",
      "route": "https://lyu.ai-or.com/media-workbench/reference-creator",
      "status": "reference",
      "reason": "按参考素材与风格（客观综述、科普、观点评论、叙事）生成文章。",
      "apiCount": 3
    },
    {
      "module": "风格工坊",
      "id": "style-workshop",
      "route": "https://lyu.ai-or.com/media-workbench/style-workshop",
      "status": "reference",
      "reason": "粘贴两段样例，拆解写作风格并按主题创作。",
      "apiCount": 3
    },
    {
      "module": "标题创作",
      "id": "title-creator",
      "route": "https://lyu.ai-or.com/media-workbench/title-creator",
      "status": "reference",
      "reason": "按平台、字数、悬念/数字/延续/两段/三段写法批量生成标题。",
      "apiCount": 4
    },
    {
      "module": "爆款复刻",
      "id": "viral-creator",
      "route": "https://lyu.ai-or.com/media-workbench/viral-creator",
      "status": "backlog",
      "reason": "从公开文章提取风格骨架并迁移到新主题。",
      "apiCount": 3
    },
    {
      "module": "公众号运营",
      "id": "wechat",
      "route": "https://lyu.ai-or.com/media-workbench/wechat",
      "status": "backlog",
      "reason": "公众号草稿、图片素材、封面与预览。",
      "apiCount": 4
    }
  ],
  "algorithms": {
    "note": "前端可见逻辑与行为推断汇总；服务端隐藏提示词和模型参数无法从公开前端确认，相关条目标注为 inferred。",
    "rewrite": {
      "confidence": "observed-frontend",
      "modes": [
        "段落精修",
        "整篇文档"
      ],
      "modeTree": [
        "中文/英文",
        "降AI（学术）",
        "降重（学术）",
        "强力降重（可降至0）",
        "温和降重（保留原意）"
      ],
      "paragraphMinChars": 50,
      "paragraphMaxChars": 20000,
      "documentUploadSplitStrategy": 1,
      "requestFields": [
        "requestId",
        "expectedPoints",
        "text",
        "mode",
        "rewrite.inputText",
        "rewrite.workModeId"
      ],
      "workflow": [
        "输入检查与字数统计",
        "提交任务并携带 requestId/expectedPoints",
        "轮询或等待任务状态",
        "读取结果并进入高亮/纯净全文对照",
        "导出或带入下游工具"
      ],
      "protections": [
        "文献角标 [1][2]",
        "变量符号",
        "实验统计数值",
        "原版式 Word 结构（Word 导出路径）"
      ],
      "serverPrompt": "未公开，无法确认具体提示词",
      "verifiedModes": {
        "zh-reduce-ai-cnki": {
          "workModeId": "1009",
          "expectedPoints": "1.41 for 141 non-space chars",
          "cost": "10/1000 chars",
          "observed": "preserved [1][2] and 35.5%, but altered formula signs in one run"
        },
        "zh-dup-all": {
          "workModeId": "1101",
          "label": "温和降重（保留原意）",
          "cost": "10/1000 chars",
          "observed": "preserved formula in tested sample"
        },
        "zh-dup-all_02": {
          "workModeId": "1091491956741111808",
          "label": "强力降重（可降至 0）",
          "cost": "10/1000 chars",
          "observed": "large rewrite, risk of semantic/formula drift"
        }
      },
      "verifiedEndpoints": {
        "submit": "POST /cm/workbench/creative-points/rewrite/text",
        "poll": "GET /cm/workbench/creative-points/rewrite/requests/{requestId}",
        "documentParse": "POST /cm/rewrite/document/parse",
        "documentSubmit": "POST /cm/workbench/creative-points/rewrite/document",
        "documentPoll": "GET /cm/rewrite/task/{taskId}",
        "download": "GET /c/file/download/{fileId}?redirect=false"
      },
      "verifiedResponseFields": [
        "taskId",
        "taskType",
        "status",
        "statusDesc",
        "progress",
        "outputText",
        "inputCharCount",
        "outputCharCount",
        "consumeCharCount",
        "creativePoints",
        "executeTime",
        "workflowLogId"
      ]
    },
    "taskbookProposal": {
      "confidence": "observed-frontend",
      "templateModes": [
        "无模板",
        "格式模板",
        "全文模板"
      ],
      "educationDefaults": {
        "专科": {
          "words": 1000,
          "domesticRefs": 10,
          "foreignRefs": 2
        },
        "本科": {
          "words": 1200,
          "domesticRefs": 15,
          "foreignRefs": 5
        },
        "硕士": {
          "words": 2000,
          "domesticRefs": 20,
          "foreignRefs": 10
        }
      },
      "extraFields": [
        "核心研究任务与技术指标",
        "调研实验与数据要求",
        "交付成果（论文/源码/报告）",
        "学校格式规范",
        "进度周次或起止日期",
        "GB/T 7714 题录"
      ],
      "pipeline": [
        "解析 docx/pdf/txt/md 输入",
        "创建任务记录",
        "保存输入",
        "生成提纲",
        "逐章节生成 sections",
        "质量检查（issues 严重级）",
        "导出成稿"
      ],
      "qualityGate": "sections 数量与 outline 对齐，且 quality.issues 不含 error 才视为可交付",
      "serverPrompt": "未公开，前端只发送结构化字段",
      "verifiedPipeline": [
        "reference-plan job",
        "reference raw search CNKI/OpenPeriodicalChi/Eng",
        "references/format GB/T 7714",
        "references/ror affiliation",
        "assignment job create/poll",
        "download job file"
      ]
    },
    "ppt": {
      "confidence": "observed-frontend",
      "kinds": {
        "proposal": "开题汇报 PPT：研究背景、国内外文献矩阵、研究目标、16:9 技术路线、甘特进度、参考文献",
        "defense": "论文答辩 PPT：研究问题与样本、模型/架构重绘、核心三线表与对比图、结论与局限"
      },
      "levelDefaults": {
        "proposal": {
          "专科": {
            "pages": "8–10",
            "defaultPages": 8,
            "durationMin": 5
          },
          "本科": {
            "pages": "10–12",
            "defaultPages": 10,
            "durationMin": 5
          },
          "硕士": {
            "pages": "12–15",
            "defaultPages": 12,
            "durationMin": 8
          }
        },
        "defense": {
          "专科": {
            "pages": "8–10",
            "defaultPages": 8,
            "durationMin": 5
          },
          "本科": {
            "pages": "10–12",
            "defaultPages": 12,
            "durationMin": 8
          },
          "硕士": {
            "pages": "15–20",
            "defaultPages": 15,
            "durationMin": 10
          }
        }
      },
      "blueprintFocus": [
        "名校/高校主题封面",
        "文献矩阵或指标看板",
        "模型/系统架构矢量重绘",
        "三线表提纯与图表联动",
        "结论/局限/致谢收尾"
      ],
      "delivery": [
        "可编辑 .pptx",
        "宋体 + Times New Roman",
        "可选逐页讲稿 Word",
        "可选评委问答预测 Word",
        "全套答辩包 zip"
      ],
      "serverPrompt": "前端含结构化制作提示；服务端最终提示词未公开"
    },
    "layout": {
      "confidence": "observed-frontend",
      "linkageModes": {
        "light": "保留原排版，只自动更新目录和页码",
        "deep": "改完后按学校规范重排字体、行距、页眉页脚",
        "none": "完全不碰目录与版式，只改文字"
      },
      "mediaFormatPreviewParams": [
        "title",
        "text",
        "style",
        "fontSize",
        "lineHeight",
        "headingSize",
        "boldLead",
        "followStyle",
        "decorations"
      ],
      "previewDebounceMs": 350,
      "formatMaxCharacters": 30000,
      "styleSelection": "样式包含编号、颜色和装饰标记；前端按颜色饱和度/色相分类为简约、暖色、冷色等筛选项",
      "academicFormat": "调用 word-format 任务，按学校模板和格式规则输出并保留历史"
    },
    "revisionAndQuality": {
      "confidence": "observed-frontend",
      "modes": {
        "comments": "仅 Word 批注：只处理右侧批注，不改正文",
        "instructions": "仅粘贴建议：根据文字意见定位并修改",
        "audit_only": "AI 导师质检：不改正文，先输出审稿批注版 Word"
      },
      "linkage": [
        "light",
        "deep",
        "none"
      ],
      "reportSchema": {
        "checks": [
          {
            "id": "规则 ID",
            "group": "规则分组",
            "title": "检查项",
            "status": "状态",
            "reason": "原因",
            "quote": "原文片段",
            "suggestion": "修改建议"
          }
        ],
        "failedRuleIds": [],
        "needsReview": true
      },
      "handoff": "多条报告会拼接成上下文传给后续任务，并设置约 29,880 字符的拼接上限",
      "deliverables": [
        "质检批注版 docx",
        "纯净修改稿 docx",
        "修订留痕版 docx",
        "对照/回复清单",
        "成稿包 zip"
      ],
      "verified": {
        "auditRequest": {
          "endpoint": "POST /cm/workbench/paper-revision/jobs",
          "payload": [
            "mode=audit_only",
            "stage=execute",
            "formatLinkage=none",
            "title",
            "sourceDocx{name,data}",
            "instructionsText",
            "resolvedChoices",
            "options{preserveOriginalComments,trackChangesAuthor,skipResolvedComments}"
          ],
          "expectedPoints": 49
        },
        "reportFields": [
          "skillVersion",
          "mode",
          "formatLinkage",
          "summary",
          "structureChanges",
          "items",
          "gates"
        ],
        "gates": [
          "directive_closure",
          "ooxml_wellformed",
          "no_inline_mentor_note_residue",
          "protected_objects_conserved",
          "protected_zones_untouched",
          "reference_citation_conserved",
          "table_numbers_preserved",
          "numbering_and_crossref_consistent",
          "no_placeholder_or_slop",
          "word_count_budget",
          "style_coherence_and_anti_ai",
          "toc_pages_synced"
        ],
        "artifacts": [
          "01_AI质检批注版.docx",
          "03_导师批注修改说明表.docx",
          "revision_report.json"
        ],
        "runtime": {
          "completedSeconds": 54,
          "summary": "12 directives, 12 injected comments, 0 text edits; audit_only uses comments.xml/commentsExtended.xml"
        }
      }
    },
    "humanizer": {
      "confidence": "observed-frontend + inferred",
      "clientEstimate": {
        "chars": "清洗后的字符数",
        "meaningful": "去空白和标点等后的有效字符数（前端函数定义）",
        "detectSegments": "ceil(chars / 10)",
        "riskSampleChars": "meaningful < 50 ? 0 : min(chars, 2000, max(50, ceil(0.3 * meaningful)))",
        "total": "chars + detectSegments + riskSampleChars"
      },
      "taskLevels": {
        "auto": "level=5",
        "v3": "自定义 level",
        "media": "level=0, model=media"
      },
      "polling": "任务轮询约每 3 秒；状态包括 QUEUED/RUNNING/DONE/UNKNOWN/FAILED/CANCELLED/NOT_FOUND",
      "failureBilling": "失败或取消提示不扣额度（页面文案）",
      "retryOnUnknown": "结果未知时提示先查历史记录，禁止无脑重复提交，避免重复扣费",
      "algorithmInference": "推测为：清洗文本 → 识别与保护引用/数字 → 分段或句子级 LLM 改写 → 检测/风险采样 → 再次定向改写或人工审阅；具体服务端提示词和模型参数不可见",
      "verified": {
        "directMode": {
          "request": {
            "level": 0,
            "model": "media"
          },
          "result": "115 chars, 122 membership chars consumed, 19 revisions, -7 chars"
        },
        "classicMode": {
          "ui": "5档",
          "request": {
            "level": 4
          },
          "note": "1-5档映射为 level 0-4",
          "result": "133 chars, 122 membership chars consumed, 24 revisions, +11 chars"
        },
        "statesObserved": [
          "QUEUED",
          "NOT_FOUND (transient)",
          "RUNNING",
          "DONE"
        ],
        "responseFields": [
          "before",
          "outputText",
          "inputCharCount",
          "outputCharCount",
          "consumeChars",
          "trialDeductChars",
          "paidConsumeChars",
          "dailyTrialLimit",
          "membershipConsumeChars",
          "dailyTrialRemain",
          "trialUsed",
          "executeTime",
          "externalElapsedMs",
          "segments",
          "workflowLogId"
        ]
      }
    },
    "articleCreation": {
      "confidence": "observed-frontend",
      "streamEndpoint": "/m/media/articles/stream",
      "streamEvents": [
        "delta",
        "sources",
        "done",
        "error"
      ],
      "payloadFields": [
        "title",
        "instructions",
        "targetLength",
        "variant",
        "research",
        "styleId",
        "systemPrompt"
      ],
      "styles": [
        "公众号深度长文",
        "亲切故事共鸣",
        "结构化干货清单",
        "观点犀利克制"
      ],
      "lengths": [
        500,
        800,
        1200,
        1800,
        2500
      ],
      "variantsPerTitle": [
        1,
        2,
        3,
        4,
        5,
        6,
        7,
        8,
        9,
        10
      ],
      "parallelCounts": [
        1,
        2,
        3
      ],
      "options": [
        "为每篇规划差异角度",
        "联网检索实时资料"
      ],
      "retryOnOverlap": "内容改写最多尝试 2 次；每次生成后调用 content/check，若 highSimilarity 或 longOverlap 则再试一次",
      "drafts": "流式完成后自动保存到草稿，并记录 sources 引用来源",
      "verified": {
        "endpoint": "POST /cm/media/articles/stream",
        "requestFields": [
          "title",
          "instructions",
          "targetLength",
          "variant",
          "research",
          "styleId?",
          "systemPrompt?"
        ],
        "blockedWithoutPersonalKey": "NDJSON error: 请先在阿灵模型配置中绑定并启用个人 API 密钥",
        "planEndpoint": "POST /m/media/articles/plan",
        "planRequest": [
          "title",
          "instructions",
          "count"
        ],
        "planValidation": "array length must equal count; each title<=100, angle<=120, unique title",
        "personalProviders": [
          "DEEPSEEK",
          "OPENAI",
          "GEMINI",
          "OPENAI_COMPAT",
          "ANTHROPIC",
          "ANTHROPIC_TOKEN"
        ]
      }
    },
    "frontendPatterns": {
      "confidence": "observed-frontend",
      "navigation": "左侧分组导航 + 页面内表单与预览；结果区支持对比模式/结果模式",
      "async": "提交后显示进度/骨架屏；轮询或 NDJSON 流式更新；超时后提示到历史记录确认，避免重复提交",
      "stateRecovery": "任务状态、requestId 与本地草稿/历史记录可恢复；未知状态不自动重发",
      "editor": "可编辑预览、逐段/逐句对比、复制全文、导出 Word/Markdown/图片",
      "settings": "模块化设置、模型配置、提示词库、风格模板与额度用量集中管理"
    },
    "detection": {
      "confidence": "observed-live",
      "profiles": [
        "5090-cnki",
        "5090-vip",
        "5090-zhuque",
        "5090-turnitin"
      ],
      "endpoint": "POST /cm/workbench/creative-points/detect",
      "requestFields": [
        "text",
        "mode",
        "requestId",
        "expectedPoints"
      ],
      "cost": "6 points / 1000 non-space chars",
      "displayedPipeline": [
        "切分学术句段与段落结构",
        "提取语义统计特征与指纹",
        "比对大语言模型生成概率",
        "汇总分句风险与联动报告"
      ],
      "responseFields": [
        "aiScore",
        "humanScore",
        "riskLevel",
        "summary",
        "reasons",
        "suspiciousSentences",
        "metrics",
        "sentenceCount",
        "paragraphCount",
        "sentenceScore",
        "rawScore",
        "finalScore",
        "snappedScore",
        "realAigcRate",
        "sentenceRisks",
        "paragraphScores",
        "model"
      ],
      "modelsObserved": {
        "5090-cnki": "zh-cnki-roberta-330m-v3.5",
        "5090-zhuque": "zh-zhuque-ensemble-v7.1"
      },
      "note": "模型名为接口响应元数据，实际服务端实现未公开；finalScore/snappedScore 与 sentenceScore 分离，不能把展示分数直接等同于单一模型原始输出。",
      "frontendThresholds": {
        "scoreValidity": "0-100 only",
        "riskLevelByScore": {
          "low": "<20",
          "medium": "20-50",
          "high": ">50"
        },
        "fallbackByScore": {
          "low": "<50",
          "medium": "50-64.99",
          "high": ">=65"
        },
        "sentenceSource": "sentenceRisks first, fallback suspiciousSentences as 疑似片段"
      },
      "observedProfiles": {
        "5090-cnki": "zh-cnki-roberta-330m-v3.5 (low risk, finalScore 0)",
        "5090-zhuque": "zh-zhuque-ensemble-v7.1 (low risk, finalScore 0)",
        "5090-vip": "zh-vip-roberta-330m-v3 (high risk, aiScore 100, 3 sentence risks 81.87/77.73/87.83)"
      }
    },
    "pricingObserved": {
      "REWRITE": 10,
      "DETECT": 6,
      "ENGLISH": 20,
      "DIAGRAM": 29,
      "LARGE_DIAGRAM": 49,
      "PROPOSAL": 159,
      "ARTICLE": 159,
      "THESIS": 399,
      "PPT": 159,
      "PPT_SPEECH": 39,
      "PPT_QA": 29,
      "FORMAT": 99,
      "PAPER_AUDIT": 49,
      "PAPER_REVISION": 199,
      "PAPER_REVISION_FORMAT": 59,
      "perCharactersBasis": 1000
    },
    "mediaFormat": {
      "styleCount": 107,
      "styleFields": [
        "id",
        "name",
        "color",
        "decorations"
      ],
      "renderEndpoint": "POST /m/media/format/open/render",
      "renderRequest": [
        "title",
        "text",
        "style",
        "fontSize",
        "lineHeight",
        "boldLead",
        "followStyle",
        "decorations"
      ],
      "renderResponse": [
        "html",
        "plainText"
      ],
      "preferenceEndpoint": "GET /cm/media/format/preference",
      "stylesEndpoint": "GET /cm/media/format/open/styles",
      "previewsEndpoint": "GET /cm/media/format/open/styles/previews",
      "observedValues": {
        "fontSize": 16,
        "lineHeight": 200,
        "boldLead": false,
        "followStyle": true,
        "defaultStyle": "layout-001"
      }
    },
    "zhuqueWorkflow": {
      "confidence": "static-js-discovery",
      "endpoints": [
        "POST /m/zhuque/analyze",
        "POST /m/zhuque/rewrite",
        "POST /m/zhuque/direct-rewrite",
        "POST /m/zhuque/rewrite-charge",
        "POST /m/zhuque/rewrite-segment",
        "GET /m/zhuque/tasks/current",
        "POST /m/zhuque/tasks/new",
        "POST /m/zhuque/tasks/start",
        "POST /m/zhuque/tasks/{id}/revise",
        "POST /m/zhuque/tasks/{id}/complete",
        "GET /m/zhuque/page"
      ],
      "inferredPipeline": "analyze → create/start task → segment rewrite/charge → revise → complete; 未实测"
    }
  },
  "round4": {
    "target": "https://lyu.ai-or.com/ai-reduce",
    "capturedAt": "2026-12-17",
    "confidence": "confirmed-frontend-and-public-request",
    "confirmed": {
      "input": {
        "maxChars": 20000,
        "minLengthConstant": 10,
        "lineSplit": "CRLF 或 LF",
        "trimCharacters": [
          "普通空格",
          "不换行空格",
          "全角空格"
        ],
        "titleWarning": "仅标记未以句末标点结尾的非空行，不删除用户内容",
        "titleWarningRegex": "/[。.!！?？;；．｡][”’\"'）)】》〉〕］\\]}]*$/"
      },
      "modeTree": {
        "nodeCount": 26,
        "assembly": "按 parentId 组装树",
        "nodeFields": [
          "id",
          "modeCode",
          "modeName",
          "language",
          "workType",
          "modeLevel",
          "status",
          "ttag"
        ],
        "defaultSelection": "中文 → 名称或 workType 含降重 → 优先 zh-dup-all_02/reduce_zero/可降到0",
        "caveat": "默认选择只说明前端选择器逻辑，不能证明服务端模型身份"
      },
      "taskLifecycle": {
        "submitText": "POST /m/rewrite/website/text",
        "submitDocument": "POST /m/rewrite/website/document",
        "parseDocument": "POST /m/rewrite/document/parse",
        "poll": "GET /m/rewrite/task/{taskId}",
        "running": "GET /m/rewrite/task/running",
        "cancel": "POST /m/rewrite/task/cancel",
        "statusCodes": {
          "PROCESSING": 0,
          "SUCCESS": 1,
          "FAILED": 2
        },
        "pollIntervalMs": 1000,
        "successFields": [
          "outputText",
          "executeTime",
          "consumeCharCount"
        ],
        "failureField": "errorMsg"
      },
      "documentInput": {
        "formats": [
          "docx",
          "pdf",
          "txt",
          "md"
        ],
        "maxFileMB": 20,
        "parseResponse": [
          "totalCharCount",
          "processableParagraphs"
        ],
        "txtNormalization": [
          "U+FF61 转中文句号",
          "不换行空格与全角空格转普通空格",
          "句末标点后的空白压缩"
        ],
        "scope": "第四轮记录。不同入口的格式可能不同，使用时以当前文件选择器为准。"
      },
      "detection": {
        "endpoints": [
          "POST /m/aigc-detect/5090/text",
          "POST /m/aigc-detect/5090/file",
          "GET /m/aigc-detect/5090/report/{id}"
        ],
        "meaning": "页面将结果定义为片段被判为 AI 生成的概率，不代表写作水平，也不能代替学校或平台要求",
        "scoreObservation": "第三轮实验中，页面分数与中高风险字符占比高度一致"
      }
    },
    "inferences": [
      "服务端模型、隐藏提示词、模型权重和完整算法仍不可见",
      "前端轮询本身没有内置相似度复核、事实校验或二次重试",
      "任务生命周期应与 PaperOS 的质量检查、保护对象校验和重试账本分开",
      "页面展示的用户或余额状态不能当作服务端任务或余额已确认"
    ],
    "migration": {
      "preflight": [
        "行级句末标点风险提示",
        "输入长度和文件大小校验",
        "文档解析统计落账",
        "工作模式树快照"
      ],
      "taskLedger": [
        "requestKey 幂等键",
        "提交/解析/轮询/成功/失败/取消/结算事件",
        "taskId、时间、消耗字符数和错误信息",
        "未知状态先恢复原任务，不自动重复扣费"
      ],
      "qualityLoop": [
        "保护公式、引文、数字、单位、日期、指标对象和因果关系",
        "改写后相似度与保护对象完整性检查",
        "最多自动重试一次并保留前一版",
        "AIGC 分数只作为本地记录和人工复核依据"
      ],
      "ui": [
        "段落与整篇文档分开适配",
        "高亮、纯净全文和双栏对照",
        "任务状态恢复与进度展示",
        "逆向资料库中区分已确认、推断和备查"
      ]
    },
    "evidence": [
      "round4/report.md",
      "round4/summary.json",
      "round4/endpoint-snapshots.json",
      "round4/ai-reduce-page.js",
      "round4/chunks/8825-b3e081aec90c1360.js",
      "round4/chunks/1676-c7d3b5a4d8baf9f2.js"
    ],
    "boundaries": [
      "未绕过登录、未提取令牌、未探测未公开接口、未提交付费任务",
      "不能据此承诺学校检测通过或复现目标站点的实际输出质量",
      "只能迁移公开可见的交互约束和可复核的任务编排思路"
    ]
  },
  "round5": {
    "date": "2026-12-18",
    "scope": "合成样本，仅代表观察当时的入口和所选模式。文档预览、付费交付与朱雀试用分开核对。",
    "sources": [
      "/chat-workbench/tools?type=rewrite",
      "/ai-reduce",
      "/zhuque-workbench"
    ],
    "documentInput": {
      "formats": [
        "doc",
        "docx",
        "txt",
        "md"
      ],
      "maxFileMB": 20
    },
    "preview": {
      "n": 88,
      "txt": 58,
      "md": 29,
      "docx": 1,
      "ratePer1000": 10,
      "animationFrames": 14
    },
    "observations": [
      {
        "title": "文档预览与分段",
        "text": "同一份 49 字正文含两个空行分隔，TXT 显示 1 段，Markdown 和 DOCX 显示 3 段。把无标点标题移到不同位置，TXT 依次显示 49、38 和 23 字。"
      },
      {
        "title": "换行和格式",
        "text": "20 份 TXT 预先估算中，段数吻合 20 份，字数吻合 17 份。其余 3 份各多 1 字。加入回车计数条件后，新做的 8 对换行样本都吻合。Markdown 预览计入链接文字和引文，部分标记不计。"
      },
      {
        "title": "点数动画",
        "text": "88 份预览的稳定点数等于解析字符数除以 100。另一个样本中，屏幕读数从 0.204 变到 0.23，无障碍文本 14 次都为 0.23。只按最终提示核对。"
      },
      {
        "title": "Markdown 交付",
        "text": "D1 文档交付保留了标题、96 份、80% 和两处相同引文，96 份的加粗丢失。该样本实扣 0.30 点。"
      },
      {
        "title": "朱雀 4.0 与事实核对",
        "text": "Z5 样稿 4 处引文只剩 2 处，加粗范围偏移，直接引语变化。“没有记录填写所需的时间”被改成“没有要求填写时间”。公式和表格仍在。"
      },
      {
        "title": "段落提醒",
        "text": "在 /ai-reduce，同样的 13 个字符，80%[1]。结尾未提示，80%。[1] 结尾出现提示。提醒不能证明正文会被排除。"
      }
    ],
    "hypothesis": "TXT 可能先合并部分标点后的空白，再判断合并后各行的结尾。合并、计数、生成和导出须分别验证。",
    "application": "精修对照按段检验引文次数、原话、格式和事实疑点，批量接受保留风险段。估算只按 PaperOS 自身口径。",
    "limits": "未验证隐藏的模型、提示词、后端服务拆分或学校检测结果。界面记录不能说明是哪一步丢失信息。"
  }
};
