/**
 * 数据输出类节点使用指南（数据库输出 / API输出）。
 */

import type { NodeGuide } from "./types";

const dbWrite: NodeGuide = {
  type: "builtin:dbWrite",
  summary: "把上游数据写入数据库：目标表可选已存在表或自动建表；列映射在双栏面板中图形化配置（参数化绑定）。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "把上游数据行按所选模式写入数据库目标表，是数据流的终点之一。目标表支持两种模式："
        },
        {
          kind: "list",
          items: [
            "已存在表：从数据源元数据中选择目标表，列映射对照表结构配置。",
            "自动建表：填写新表名，首次运行时按列映射自动创建表（已存在时不重建）；可填写表描述，建表时作为表注释写入。"
          ]
        },
        {
          kind: "p",
          text: "写入模式覆盖常见落库需求：新增（INSERT）、按键更新、按键存在更新否则新增（UPSERT）、按键删除。值全部参数化绑定，无需额外确认位。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        {
          kind: "table",
          caption: "写入模式",
          columns: ["模式", "使用的列", "未命中/冲突时"],
          rows: [
            ["新增", "列映射中的全部目标列", "直接插入"],
            ["按键更新", "主键列 + 列映射中的非主键列", "命中则更新；未命中不新增"],
            ["按键存在更新否则新增", "主键列 + 列映射中的非主键列", "先更新，未命中再插入"],
            ["按键删除", "只用主键列", "按主键删除，未命中无影响"]
          ]
        },
        {
          kind: "p",
          text: "列映射为空时按输入列与目标表同名匹配；配置映射时为「输入列 → 目标列」。点「配置字段映射」打开双栏面板：左侧勾选上游来源列，右侧设置目标列、注释、主键与非空；「同名映射」一键对齐同名列表。「更新目标表」会按映射补建缺失列（只建表与加列，不修改既有列）。"
        },
        {
          kind: "p",
          text: "若目标表只有一个上游「选表读取」，自动建表会继承上游选表读取的列类型、非空、注释、主键与索引（列映射中勾选的主键/非空可覆盖继承值），有多个上游时改为按上游列建表。无继承时列类型按上游类型自动映射，无法识别时兜底为字符串；主键与非空勾选仅在建表时生效，补列不会修改既有列的非空约束。"
        },
        {
          kind: "kv",
          items: [
            { label: "输入", value: "上游数据行" },
            { label: "输出", value: "无（终点节点），只记录写入行数" }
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
          text: "新增订单明细：目标表 t_order_item，列映射把输入列 orderNo 映射到目标列 order_no、qty 映射到 quantity。"
        },
        {
          kind: "code",
          lang: "json",
          text: "[{\"source\":\"orderNo\",\"target\":\"order_no\"},{\"source\":\"qty\",\"target\":\"quantity\"}]"
        },
        {
          kind: "p",
          text: "自动建表：表模式=自动建表，新表名 t_order_log，列映射中把 id 勾选为主键、biz_no 勾选为非空；首次运行自动建表并写入。"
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
            "已存在表模式要求目标表存在于数据源元数据中；自动建表模式仅支持连接默认模式（模式/目录留空）。",
            "目标表名只能是合法标识符；平台业务数据模型表（sys_biz_data_model）禁止写入。",
            "自动建表且表已存在时不重建，按已存在表校验列；缺列会拒绝写入并提示使用「更新目标表」补列。",
            "主键列填目标表的列名，实际取值来自输入的同名列或列映射中的源列；主键列在输入中找不到对应值时运行报错。",
            "UPSERT 为「先更新、未命中再插入」两段式，不是原子操作，高并发下同一主键仍可能重复插入。",
            "整批写入在一个事务内执行，失败整体回滚；批量大小控制分批提交的节奏。",
            "试运行时节点自动转 dry-run：只渲染写入语句并统计行数，不真正执行，也不会建表；写入被执行取消时中断并回滚。",
            "同一数据源同一张目标表的多个写节点互斥串行，不同目标可并行。",
            "上游列与目标列的取值需要类型兼容；空值按 NULL 绑定。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    dsRef: {
      detail: "流定义中固化的数据源；写入与建表连接都从该数据源获取"
    },
    tableMode: {
      detail: "已存在表=从元数据选表；自动建表=按新表名首次运行创建",
      example: "EXISTING"
    },
    table: {
      detail: "已存在表模式的目标表，必须存在于数据源元数据中",
      example: "t_order",
      when: "已存在表模式"
    },
    targetSchema: {
      detail: "自动建表模式的模式/命名空间，可空",
      when: "自动建表模式"
    },
    targetTable: {
      detail: "自动建表模式的新表名，须为合法标识符",
      example: "t_order_new",
      when: "自动建表模式"
    },
    tableComment: {
      detail: "自动建表时写入的表描述（表注释）；目标表已存在时不修改",
      example: "订单归档表",
      when: "自动建表模式"
    },
    mode: {
      detail: "新增 / 按键更新 / 按键存在更新否则新增 / 按键删除；不选默认新增",
      example: "UPSERT"
    },
    keyColumns: {
      detail: "主键列（目标表列名），可多列组合；候选自动带出列映射的目标列，未配置映射时为上游同名列，并显示列类型与注释",
      example: "order_no",
      when: "非新增模式"
    },
    columnMappings: {
      detail: "输入列 → 目标列（含注释/主键/非空）；为空按输入列与目标表同名匹配；删除模式只用主键列",
      example: "配置字段映射后保存"
    },
    batchSize: {
      detail: "每批提交的行数，控制分批执行节奏",
      example: "500"
    }
  }
};

const apiWrite: NodeGuide = {
  type: "builtin:apiWrite",
  summary: "按行调用外部 HTTP 接口（POST/PUT/DELETE），地址/请求头/请求体可用 {{ 表达式 }} 引用列值。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "把上游每一行数据转换为一次 HTTP 请求发给外部系统，是数据流的终点之一。请求地址、请求头、请求体都支持 {{ 表达式 }} 按行求值；支持失败重试与并发发送。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        {
          kind: "kv",
          items: [
            { label: "输入", value: "上游数据行，每行触发一次请求" },
            { label: "输出", value: "无（终点节点），记录总行数与成功行数" },
            { label: "模板变量", value: "行字段直接写列名或用 row.列名，上下文变量直接写变量名" }
          ]
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        { kind: "p", text: "按行推送订单到外部系统，地址引用行字段 id：" },
        { kind: "code", text: "https://host/api/orders/{{ id }}" },
        { kind: "p", text: "请求体模板按行求值（注意字符串值需要用引号包裹）：" },
        { kind: "code", lang: "json", text: "{\"amount\":{{ amount }},\"status\":\"{{ status }}\"}" },
        { kind: "p", text: "请求头引用上下文变量做鉴权：" },
        { kind: "code", text: "Authorization = Bearer {{ token }}" }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "请求方法只有 POST / PUT / DELETE；不选默认 POST。",
            "并发数范围 1~8；并发共享同一上游游标，取行过程有锁保护，安全但不会超过上游读取能力。",
            "失败重试次数表示首次失败后的重试次数（总尝试次数 = 1 + 重试次数）；非 2xx 响应也视为失败。",
            "首错即停：勾选时第一行失败立即中断；取消勾选时继续发送，全部结束后仍会汇总失败行并报错（错误第一条会列出行号与原因）。",
            "试运行时只渲染并记录首行样例请求，不真正发送。",
            "写互斥按地址中的主机判定：同一主机的输出节点串行执行；地址里主机部分含 {{ 变量 }} 时无法确定目标，将与所有输出串行。",
            "请求体模板为空时不带请求体发送。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    url: {
      detail: "支持 {{ 表达式 }}，可引用行字段（列名或 row.列名）与上下文变量",
      example: "https://host/api/items/{{ id }}"
    },
    method: {
      detail: "不选默认 POST",
      example: "POST"
    },
    headers: {
      detail: "键值对配置，值支持 {{ 表达式 }}",
      example: "Content-Type = application/json"
    },
    bodyTemplate: {
      detail: "JSON 文本模板，按行求值；为空则不发请求体",
      example: "{\"id\":{{ id }},\"name\":\"{{ name }}\"}"
    },
    concurrency: {
      detail: "并发发送线程数，取值 1~8，超过 8 按 8 处理",
      example: "4"
    },
    retry: {
      detail: "首次失败后的重试次数，总尝试次数 = 1 + 重试次数",
      example: "2"
    },
    failFast: {
      detail: "勾选时首行失败立即中断；不勾选时继续执行，结束后汇总失败行报错",
      example: "勾选"
    },
    timeoutSeconds: {
      detail: "单次请求的连接/读取/调用超时时间",
      example: "30"
    }
  }
};

/** 数据输出类节点指南 */
export const writeGuides: NodeGuide[] = [dbWrite, apiWrite];
