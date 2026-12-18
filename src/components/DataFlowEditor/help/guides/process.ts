/**
 * 数据处理类节点使用指南（过滤 / 字段映射 / 排序 / 去重 / 限行 / 聚合 / 关联 / 行转列 / 列转行 / 分支）。
 */

import type { NodeGuide } from "./types";

const filter: NodeGuide = {
  type: "builtin:filter",
  summary: "按布尔表达式过滤行，表达式为真的行保留；表达式为空则透传全部行。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "逐行计算一个布尔表达式，为真的行保留、为假的行丢弃。用于把上游数据缩小到需要处理的范围，例如只保留已支付订单、只保留金额大于 0 的记录。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        {
          kind: "table",
          columns: ["", "过滤前", "过滤后"],
          rows: [
            ["列", "上游列结构", "不变（与上游完全一致）"],
            ["行", "全部行", "表达式为真的行；表达式为空时全部行"]
          ]
        },
        {
          kind: "p",
          text: "表达式中的行字段直接写列名即可（也可写 row.列名），上下文变量直接写变量名。"
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        { kind: "p", text: "保留已支付且金额大于 0 的订单：" },
        { kind: "code", lang: "javascript", text: "amount > 0 && status == 'PAID'" },
        { kind: "p", text: "结合上下文变量过滤最近一个批次：" },
        { kind: "code", lang: "javascript", text: "batchNo == {{ batchNo }} && amount >= 100" }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "表达式结果按真值判定：null、false、数字 0、空串、空集合都视为假，其余视为真。",
            "字符串比较用单引号，如 status == 'PAID'；数值比较不要加引号。",
            "过滤表达式为空时节点直接透传，不做任何拦截。",
            "流式节点：逐行判断，不把整份数据读入内存。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    expression: {
      detail: "SnEL 布尔表达式；行字段可直接引用，也可用 row.列名；可引用上下文变量",
      example: "amount > 0 && status == 'PAID'"
    }
  }
};

const mapping: NodeGuide = {
  type: "builtin:mapping",
  summary: "按表达式生成目标列：可新增列、覆盖同名列、剔除列（改名/派生字段/裁剪字段）。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "按行级表达式生成目标列：既能新增派生列（如状态码转中文名），也能覆盖已有同名列，还能剔除不需要的列。是「改名、加字段、删字段」的统一入口。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        { kind: "svg", figure: "mapping", caption: "字段映射：新增、改名、剔除" },
        {
          kind: "table",
          caption: "写入模式差异",
          columns: ["模式", "目标列与已有列同名时", "目标列不存在时"],
          rows: [
            ["追加列（APPEND）", "保留原值，映射结果不写入", "追加新列"],
            ["覆盖同名列（REPLACE）", "用表达式结果覆盖原值", "追加新列"]
          ]
        },
        {
          kind: "p",
          text: "行数不变、逐行流式处理；输出列 = 上游列剔除「剔除列」后的结果 + 新增的目标列。"
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        { kind: "p", text: "把状态码转成中文名并追加新列 statusName，同时按数值派生金额列：" },
        {
          kind: "code",
          lang: "json",
          text: "[{\"target\":\"statusName\",\"expr\":\"status == 1 ? '启用' : '停用'\",\"type\":\"string\"},\n {\"target\":\"amountYuan\",\"expr\":\"amount / 100\",\"type\":\"number\"}]"
        },
        { kind: "p", text: "改名：新增目标列 newCode（表达式引用旧列 oldCode），在剔除列里选 oldCode。" }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "追加列模式下，映射目标与上游已有列同名时不会覆盖原值；要覆盖请切换为覆盖同名列。",
            "追加列时表达式留空即新增一个空列，可作为下游 Java 脚本的写入位：脚本输出列恒等于上游列，不能自行新增列。",
            "表达式为行级 SnEL：引用行字段直接写列名（或 row.列名），引用上下文变量直接写变量名。",
            "类型可选 string / number / boolean，用于把表达式结果转成目标语义类型；不填则保留原值类型。",
            "剔除列是在输出前移除上游列；如果映射的目标列与被剔除列同名，该列仍会作为新列被重新加入输出。",
            "剔除列的下拉候选来自上游输出列，只能选已有列，不能写表达式。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    mappings: {
      detail: "在行编辑面板逐行配置：目标列名（必填）、表达式（可选，留空表示按同名列直传）、类型转换（默认不转换/字符串/数字/布尔）",
      example: "目标列 statusName，表达式 status == 1 ? '启用' : '停用'"
    },
    mode: {
      detail: "追加列=同名目标列保留原值、不覆盖；覆盖同名列=同名目标列用表达式结果覆盖",
      example: "APPEND"
    },
    dropColumns: {
      detail: "输出前剔除的列；不选表示不剔除",
      example: "oldCode, remark"
    }
  }
};

const sort: NodeGuide = {
  type: "builtin:sort",
  summary: "按一列或多列排序（内存型节点，需要整份数据读入后才能排序）。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "按一列或多列对全部行排序，每列可独立指定升序或降序。适用于需要改变行顺序后再做限行、导出或写入的场景。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        {
          kind: "table",
          columns: ["", "排序前", "排序后"],
          rows: [
            ["列", "上游列结构", "不变"],
            ["行", "全部行", "同样这些行，按排序项重新排列"]
          ]
        },
        {
          kind: "p",
          text: "排序项按配置顺序依次比较：第一项相同再看第二项，以此类推。空值默认排在最后。"
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        { kind: "p", text: "先按金额降序，金额相同再按创建时间升序：" },
        { kind: "code", lang: "json", text: "[{\"column\":\"amount\",\"desc\":true},{\"column\":\"createdAt\",\"desc\":false}]" }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "内存型节点：需要把整份输入读入内存才能排序，受平台物化预算（行数/字节上限）约束，超限直接报错不截断。",
            "空值在升序时排最后；降序是整体反转，空值会排到最前。",
            "排序项引用的列必须在输入列中存在，否则报错。",
            "尽量把过滤、限行放在排序上游，减少需要排序的数据量。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    orders: {
      detail: "在行编辑面板逐行添加排序项：选择排序列（候选来自上游列）、是否降序；按行顺序依次比较；可上移/下移调整优先级",
      example: "排序列 amount，降序开启"
    }
  }
};

const dedupe: NodeGuide = {
  type: "builtin:dedupe",
  summary: "按列组合去重，保留首次出现的行；不配置列则按全列去重。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "按指定列的组合值判重，同一组合只保留最先出现的一行（重复行丢弃）。不配置去重列时，按整行全部列判重。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        {
          kind: "table",
          columns: ["", "去重前", "去重后"],
          rows: [
            ["列", "上游列结构", "不变"],
            ["行", "全部行", "按判重列组合去重后的行，保留首次出现"]
          ]
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        { kind: "p", text: "按订单号去重，同一订单号只保留第一行：" },
        { kind: "code", text: "orderNo" },
        { kind: "p", text: "多列组合去重（订单号 + 商品编码相同才算重复）：" },
        { kind: "code", text: "orderNo, itemCode" }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "保留的是首次出现的行；如需保留最新一条，先按时间排序再接入去重节点。",
            "去重列不配置时按全列判重；列过多时判重成本更高，建议显式指定业务主键列。",
            "流式节点，逐行判断；但判重集合会随不同组合值数量增长，基数极大时注意内存占用。",
            "去重列引用的列必须在输入列中存在，否则报错。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    columns: {
      detail: "判重依据的列组合；不选表示按全列判重",
      example: "orderNo, itemCode"
    }
  }
};

const limit: NodeGuide = {
  type: "builtin:limit",
  summary: "跳过前 N 行后最多返回 M 行（分页/取样），流式不占内存。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "跳过指定行数后，最多保留指定条数的行。用于取样、分页取数或在写入前限制数量。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        {
          kind: "table",
          columns: ["参数", "作用", "示例（offset=10，count=5）"],
          rows: [
            ["offset", "跳过开头多少行", "跳过第 1~10 行"],
            ["count", "最多保留多少行", "保留第 11~15 行共 5 行"]
          ]
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        { kind: "p", text: "取前 100 行做试运行取样：跳过行数 0，返回行数 100。" },
        { kind: "p", text: "取第 2 页（每页 50 行）：跳过行数 50，返回行数 50。" }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "跳过行数为负数时按 0 处理。",
            "返回行数小于等于 0 表示不限制条数（只按跳过行数截取）。",
            "流式节点：逐行传递，不物化；被跳过的行也会从上游读取，跳过越多读取成本越高。",
            "限行前的行顺序由上游决定；需要稳定分页时先接入排序节点。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    offset: {
      detail: "跳过开头多少行，负数按 0 处理",
      example: "0"
    },
    count: {
      detail: "最多保留多少行；小于等于 0 表示不限制条数",
      example: "100"
    }
  }
};

const aggregate: NodeGuide = {
  type: "builtin:aggregate",
  summary: "按分组列汇总：COUNT / SUM / AVG / MIN / MAX / COUNT_DISTINCT（内存型节点）。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "按分组列把明细行汇总为统计值，支持计数、求和、平均值、最小值、最大值、去重计数。不配置分组列时，整份数据汇总为一行。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        {
          kind: "table",
          caption: "明细行 → 汇总行",
          columns: ["输入列（示例）", "配置", "输出列（示例）"],
          rows: [
            ["orderNo、amount", "分组列 = orderNo；指标 total = SUM(amount)", "orderNo、total（每单一行）"],
            ["任意明细列", "不分组；SUM(amount)、COUNT(amount)", "一行汇总"]
          ]
        },
        {
          kind: "p",
          text: "输出列 = 分组列 + 指标列；COUNT / COUNT_DISTINCT 输出整数，SUM / AVG / MIN / MAX 输出小数类型。"
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        { kind: "p", text: "按客户汇总订单金额与订单数，并对订单号去重计数：" },
        {
          kind: "code",
          lang: "json",
          text: "[{\"name\":\"total\",\"func\":\"SUM\",\"column\":\"amount\"},\n {\"name\":\"orderCount\",\"func\":\"COUNT_DISTINCT\",\"column\":\"orderNo\"},\n {\"name\":\"avgAmount\",\"func\":\"AVG\",\"column\":\"amount\"}]"
        }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "内存型节点：需要把整份输入读入内存才能分组汇总，受平台物化预算约束，超限直接报错。",
            "COUNT 的源列留空时统计分组内行数；选择源列时统计该列非空值数量。COUNT_DISTINCT 必须选择源列。",
            "指标勾选去重（distinct=true）时，SUM / AVG 等会按去重后的值计算；COUNT_DISTINCT 等价于 COUNT 去重。",
            "SUM 无有效数值时输出 0；AVG 无有效数值时输出空；AVG 保留 6 位小数并去掉末尾 0。",
            "分组列含空值时，空值会作为一个独立分组。",
            "不配置分组列且输入无数据时，不产出任何行。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    groupBy: {
      detail: "分组依据列；不选表示不分组，所有行汇总",
      example: "customerId"
    },
    metrics: {
      detail: "在行编辑面板逐行添加指标：输出列名（必填）、聚合函数、源列（COUNT 可留空统计行数）、去重开关（COUNT_DISTINCT 时不显示）",
      example: "输出列 total，函数 SUM，源列 amount"
    }
  }
};

const join: NodeGuide = {
  type: "builtin:join",
  summary: "按等值键关联左右两路数据（INNER / LEFT / RIGHT / FULL），两侧都需整份物化。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "把两路数据按关联列的等值关系拼成一张宽表，类似 SQL 的 JOIN。支持内关联、左关联、右关联、全关联；关联键可为多列组合。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        { kind: "svg", figure: "join", caption: "按关联键把左右两行拼成一行" },
        {
          kind: "table",
          caption: "四种关联方式",
          columns: ["关联方式", "保留哪些行"],
          rows: [
            ["内关联（INNER）", "只保留左右都能匹配上的行"],
            ["左关联（LEFT）", "左表全部行；右表无匹配时右侧列补空"],
            ["右关联（RIGHT）", "右表全部行；左表无匹配时左侧列补空"],
            ["全关联（FULL）", "左右两边的行都保留，缺侧补空"]
          ]
        },
        {
          kind: "p",
          text: "输出列 = 左表列 + 右表列；右侧与左侧重名的列会循环追加后缀（默认 _r，如 name 与 name_r）。"
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        {
          kind: "p",
          text: "订单（输入 0）左关联客户（输入 1）：左关联列 customerId，右关联列 id，右表同名列后缀 _r。"
        },
        {
          kind: "p",
          text: "多列组合关联：左关联列 orderNo, itemCode 与右关联列 order_no, item_code 按顺序一一对应。"
        }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "输入端口 0 为左、1 为右，连线时不要接反，否则 LEFT/RIGHT 的结果语义会颠倒。",
            "左右关联列数量必须一致，否则保存校验报错；两列按配置顺序一一对应。",
            "任一关联列的值为空时该行不参与匹配（与 SQL 等值关联语义一致），不会被当作相等。",
            "左右关联值需要类型一致才视为相等（如整数 1 与字符串 \"1\" 不相等）。",
            "内存型节点：左右两侧都需要整份读入内存，受物化预算约束；输出行数可能因一对多匹配而放大。",
            "右侧重名列会追加后缀，下游引用时注意使用带后缀的列名。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    joinType: {
      detail: "关联方式；不选默认内关联",
      example: "LEFT"
    },
    leftKeys: {
      detail: "左输入（端口 0）的关联列，可多选，按顺序与右关联列一一对应",
      example: "customerId"
    },
    rightKeys: {
      detail: "右输入（端口 1）的关联列，数量必须与左关联列一致",
      example: "id"
    },
    rightSuffix: {
      detail: "右侧与左侧同名列追加该后缀；后缀循环追加直到不重名",
      example: "_r"
    }
  }
};

const pivot: NodeGuide = {
  type: "builtin:pivot",
  summary: "行转列：把某列的取值展开成动态列，宽表化（内存型节点）。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "把「透视列」的每个不同取值展开成一个新列，把明细长表转成一行一组的宽表。典型场景：把按月/按品类的明细行转成「每行一个对象、每类一列」的报表结构。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        { kind: "svg", figure: "pivot", caption: "长表按透视列取值展开为宽表" },
        {
          kind: "table",
          caption: "输入（长表：一行一个月）",
          columns: ["product", "month", "qty"],
          rows: [
            ["A", "1月", "10"],
            ["A", "2月", "20"],
            ["B", "1月", "30"]
          ]
        },
        {
          kind: "table",
          caption: "输出（宽表：按 product 分组，透视列 month，值 qty，求和）",
          columns: ["product", "1月", "2月"],
          rows: [
            ["A", "10", "20"],
            ["B", "30", "空"]
          ]
        },
        {
          kind: "p",
          text: "输出列 = 分组列 + 透视列每个取值一列；透视列取值重复时按所选聚合方式合并到同一单元格。"
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        {
          kind: "p",
          text: "分组列=product，透视列=month，取值列=qty，聚合方式=求和，动态列上限=200。"
        },
        {
          kind: "p",
          text: "动态列名会按取值生成：数字开头或含特殊字符的取值会被清洗（非字母/数字/下划线/中文替换为下划线，数字开头加 v_ 前缀），重名追加 _2、_3。"
        }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "内存型节点：必须物化全部输入并按分组累积，受物化预算约束。",
            "透视列取值为空的行会被直接丢弃，不参与任何分组。",
            "动态列数量超过上限时报错，请先过滤掉不需要的透视列取值，或调大上限。",
            "聚合方式：求和 / 计数 / 最大值 / 最小值 / 取第一个；计数只统计非空值，求和无有效数值时为 0，取第一个为首个非空值。",
            "透视列取值过多会导致输出列极宽，下游字段选择与写入映射都会变复杂，建议透视前先限制取值范围。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    rowKeys: {
      detail: "分组列，每组最终输出一行",
      example: "product"
    },
    pivotColumn: {
      detail: "该列每个不同取值成为输出的一列",
      example: "month"
    },
    valueColumn: {
      detail: "填充到动态列里的数值来源列",
      example: "qty"
    },
    aggFunc: {
      detail: "同一分组、同一取值有多行时的合并方式；不选默认求和",
      example: "SUM"
    },
    maxColumns: {
      detail: "允许展开的动态列数量上限，超出直接报错",
      example: "200"
    }
  }
};

const unpivot: NodeGuide = {
  type: "builtin:unpivot",
  summary: "列转行：把多个数值列摊平成多行（宽表转长表），全程流式不占内存。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "把同一行里的多个数值列（如 1月、2月、3月）摊平为多行：原来的列名变成一列「名称」，原来的列值变成一列「数值」。是宽表转长表的标准做法，适合把报表型宽表转成可继续过滤、聚合、写入明细表的格式。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        { kind: "svg", figure: "unpivot", caption: "宽表按待转列摊平为长表" },
        {
          kind: "table",
          caption: "输入（宽表：一行一个对象）",
          columns: ["id", "产品", "1月", "2月"],
          rows: [
            ["1", "A", "10", "20"],
            ["2", "B", "30", "40"]
          ]
        },
        {
          kind: "table",
          caption: "输出（长表：2 行 × 2 个待转列 = 4 行）",
          columns: ["id", "产品", "名称", "数值"],
          rows: [
            ["1", "A", "1月", "10"],
            ["1", "A", "2月", "20"],
            ["2", "B", "1月", "30"],
            ["2", "B", "2月", "40"]
          ]
        },
        {
          kind: "p",
          text: "输出行数 = 原始行数 × 待转列数；保留列原样带入，未列入保留列的原始列不会出现在输出中。"
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        {
          kind: "p",
          text: "输入列为 id、产品、1月、2月、3月。保留列选 id、产品；待转列选 1月、2月、3月；名称列名 months、数值列名 sales。每行原始数据展开为 3 行输出。"
        }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "流式节点：逐行展开，不把整份数据读入内存，宽表摊平大数据量也安全。",
            "待转列的值原样透传，不强制统一类型；如果各列类型不一致（如数字与文本混用），下游聚合前可能需要先映射转换。",
            "未选入保留列的原始列不会输出；需要保留的维度列务必勾进保留列。",
            "名称列与数值列的默认列名为 name / value，可与下游已有列重名，建议改成业务语义明确的名称。",
            "与行转列配合可做宽长表互转，但两者不是严格可逆：透视时同组多行会被聚合，拍平后无法还原原始明细。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    keepColumns: {
      detail: "原样带入输出的维度列；未列入的原始列不会输出",
      example: "id, productName"
    },
    unpivotColumns: {
      detail: "每个列展开为一行，列名进入名称列、列值进入数值列",
      example: "jan, feb, mar"
    },
    nameColumn: {
      detail: "承载原列名的输出列名；为空默认 name",
      example: "month"
    },
    valueColumn: {
      detail: "承载原列值的输出列名；为空默认 value",
      example: "qty"
    }
  }
};

const branch: NodeGuide = {
  type: "builtin:branch",
  summary: "把同一份数据广播给多条下游分支（1 个可复用输出锚点，连几条算几条），流式广播按最慢分支背压。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "把上游同一份数据同时供给多条下游：每条连出的分支都能完整读到上游全部行，互不影响。典型用法是末端同时写数据库与调接口，或对不同目标做不同处理。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        { kind: "svg", figure: "branch", caption: "1 个可复用输出锚点：同一份数据广播给每条分支" },
        {
          kind: "kv",
          items: [
            { label: "输入", value: "1 条入边" },
            { label: "输出", value: "1 个可复用输出锚点，可连多条线；未连接的分支不消费数据" },
            { label: "数据", value: "每条分支都收到上游全部行，行与列均不变" }
          ]
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        {
          kind: "p",
          text: "同一批订单数据：分支 0 接「数据库输出」写入明细表，分支 1 接「API输出」推送外部系统，两条分支独立完整执行。"
        },
        {
          kind: "p",
          text: "输出锚点可复用：想分多少路就连多少条线，不需要再串接分支节点。需要按条件只走其中一路时，请改用「条件分支」。"
        }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "输出锚点只有 1 个但可复用：连几条线就有几条分支，未连接的分支不会被消费。",
            "流式广播：各路共享同一上游游标、各自独立读取，整体按最慢分支背压；已读取但尚未被所有分支越过的行会保留在共享滑窗中。",
            "共享滑窗受物化预算约束；若某条分支长时间不推进，整体会被拖慢甚至报错。",
            "分支本身不物化全量数据；但下游如果接了聚合/排序/行转列/关联等内存型节点，仍由该节点按预算报错。",
            "分支不复制数据，只做广播；同一分支的下游链路按正常规则执行。"
          ]
        }
      ]
    }
  ],
  paramNotes: {}
};

/** 数据处理类节点指南 */
export const processGuides: NodeGuide[] = [
  filter,
  mapping,
  sort,
  dedupe,
  limit,
  aggregate,
  join,
  pivot,
  unpivot,
  branch
];
