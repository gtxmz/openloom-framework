/**
 * 数据输入类节点使用指南（DB表输入 / 常量输入 / API输入）。
 */

import type { NodeGuide } from "./types";

const dbRead: NodeGuide = {
  type: "builtin:dbRead",
  summary: "从数据源读取数据，是数据流的起点；支持手写 SQL 或选表生成查询。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "按指定数据源读取数据，作为数据流的起点（没有输入端口，只有输出）。有两种读取方式："
        },
        {
          kind: "list",
          items: [
            { text: "手写 SQL：编辑完整查询语句，支持补全与语法诊断，适合联表、子查询等复杂取数。", code: "SELECT" },
            { text: "选表读取：从数据源元数据中点选命名空间与表，勾选列、填写筛选条件，由平台生成查询，避免手写 SQL。" }
          ]
        },
        {
          kind: "p",
          text: "两种方式都只允许只读单语句；SQL 与筛选条件中的 {{ }} 占位由上下文变量参数化绑定，不做字符串拼接。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        {
          kind: "table",
          caption: "输入 / 输出对照",
          columns: ["", "输入", "输出"],
          rows: [
            ["列", "无（起点节点）", "查询结果列：选表模式为勾选列，未勾选则为全部列"],
            ["行", "无", "结果集行，受最大行数限制"]
          ]
        },
        {
          kind: "table",
          caption: "两种读取方式",
          columns: ["方式", "需要配置", "适用场景"],
          rows: [
            ["手写 SQL", "完整 SQL（只读单语句）", "多表关联、子查询、聚合等复杂取数"],
            ["选表读取", "数据源 + 命名空间 + 表 + 列 + WHERE", "单表取数，不想手写 SQL"]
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
          text: "选表读取：数据源选业务库，表选 t_order，勾选 order_no、amount 两列，筛选条件填："
        },
        { kind: "code", lang: "sql", text: "status = 1 and created_at >= {{ startDate }}" },
        {
          kind: "p",
          text: "手写 SQL：引用动态接口入参 query.status，参数化绑定："
        },
        {
          kind: "code",
          lang: "sql",
          text: "select order_no, amount\nfrom t_order\nwhere status = {{ query.status }}\n  and created_at >= {{ startDate }}"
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
            "手写 SQL 只允许只读单语句，写入/DDL 语句会在保存或运行时被拒绝。",
            "选表模式下表名、列名 100% 取自数据源元数据并按方言引用，只有 WHERE 条件是手写片段；WHERE 只填条件文本，不要带 WHERE 关键字。",
            "试运行与节点预览时，模板中缺失的变量按 NULL 绑定并回告；正式运行仍要求变量存在，否则报错。",
            "最大行数填 0 表示不额外限制（仍受平台上限约束）；填大于 0 的值时作为上限。数据量大时优先在上游缩小范围。",
            "本节点是起点，可在属性面板右上角单独「预览」少量数据，不影响整图。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    mode: {
      detail: "手写 SQL=编辑完整查询；选表读取=按元数据生成查询，只需勾选列与筛选条件"
    },
    dsRef: {
      detail: "流定义中固化的数据源，保存时确定，运行时不再变更"
    },
    tableRef: {
      detail: "依次选择数据源、命名空间（目录/模式）与表",
      when: "仅选表读取"
    },
    columns: {
      detail: "不勾选表示读取全部列",
      example: "order_no, amount",
      when: "仅选表读取"
    },
    where: {
      detail: "只填 WHERE 之后的条件文本，不要写 WHERE 关键字；可引用 {{ 表达式 }} 变量（参数化绑定）",
      example: "status = 1 and id = {{ query.id }}",
      when: "仅选表读取"
    },
    sql: {
      detail: "仅允许只读单语句；{{ }} 内为 SnEL 表达式，按上下文变量求值",
      example: "select * from t_order where id = {{ query.id }}"
    },
    timeoutSeconds: {
      detail: "查询执行超时时间，超时中断并报错",
      example: "30"
    },
    fetchSize: {
      detail:
        "0=一次性读入内存（受平台物化预算约束）；大于 0 时按该粒度分批拉取并逐批向下游传递，是否真正流式取决于数据库驱动（如 MySQL 需连接开启 useCursorFetch）",
      example: "500"
    },
    maxRows: {
      detail: "0=不额外限制（仍受平台上限约束）；大于 0 时作为读取行数上限；全量读取（抓取批量为 0）时同样生效",
      example: "10000"
    }
  }
};

const constNode: NodeGuide = {
  type: "builtin:const",
  summary: "定义名称+值的常量，运行前注入变量通道，下游用 {{ 名称 }} 引用。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "定义一个常量变量：填写名称与值，运行前注入变量通道，SQL、表达式、模板中的 {{ 名称 }} 都能引用。适合把固定参数（日期基准、批次号前缀、开关标志）集中到流程里配置。"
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
            { label: "输入", value: "无（起点节点）" },
            { label: "输出", value: "1 行 1 列：列名=常量名称，值=常量值" },
            { label: "变量通道", value: "运行前注入同名变量，供全图引用" }
          ]
        },
        {
          kind: "p",
          text: "多数场景只把它当作「变量注入点」使用；只有把它直接连到下游时，下游才会收到这一行数据。"
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        {
          kind: "p",
          text: "字符串常量：名称 startDate、值类型字符串、值 2026-01-01，下游 SQL 直接引用："
        },
        { kind: "code", lang: "sql", text: "where created_at >= {{ startDate }}" },
        {
          kind: "p",
          text: "JSON 常量：名称 defaultHeaders、值类型 JSON、值如下，可在 API 输入的请求头/请求体中引用："
        },
        { kind: "code", lang: "json", text: "{\"tenantId\":\"T001\",\"channel\":\"batch\"}" }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "名称必须符合变量名规则：字母、中文或下划线开头，不含空格与符号；下游引用与名称完全一致。",
            "值按所选类型校验：数字类型必须为合法数字，布尔类型只能为 true 或 false，JSON 类型必须是合法对象或数组，否则保存报错。",
            "切换值类型时，界面会按新类型转换现有值；布尔类型填空串按 false 处理。",
            "改名后需要同步修改所有 {{ 旧名称 }} 引用处。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    name: {
      detail: "变量名，下游用 {{ 名称 }} 引用；需符合变量名规则",
      example: "startDate"
    },
    valueType: {
      detail: "值按所选类型编辑与校验；切换类型时按新类型转换现有值"
    },
    value: {
      detail: "按值类型编辑，可切换 JSON 编辑模式",
      example: "2026-01-01"
    }
  }
};

const apiRead: NodeGuide = {
  type: "builtin:apiRead",
  summary: "请求外部 HTTP 接口，把 JSON 响应按 JSONPath 解析为数据行，支持页码分页。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "请求外部 HTTP 接口，将 JSON 响应按 JSONPath 提取为数据行，作为数据流的起点。请求地址、请求头、请求体都支持 {{ 表达式 }} 引用上下文变量；支持页码分页把多页结果拼成一批数据。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        {
          kind: "table",
          caption: "响应 JSON → 数据行",
          columns: ["环节", "说明"],
          rows: [
            ["提取记录", "按「数据 JSONPath」定位记录数组；为空表示响应根即数组或单个对象"],
            ["字段成列", "按「字段映射」把源字段映射为输出列；映射为空则按首条记录的键序生成列"],
            ["分页拼接", "页码分页时逐页抓取并拼接，直到返回空页或不足每页条数为止"]
          ]
        },
        {
          kind: "table",
          caption: "输入 / 输出对照",
          columns: ["", "输入", "输出"],
          rows: [["列", "无（起点节点）", "字段映射定义的列"], ["行", "无", "各页记录拼接后的行"]]
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        {
          kind: "p",
          text: "分页读取第三方商品接口：分页方式=页码分页，每页 100 条，最大 20 页；URL 中通过变量引用页码："
        },
        { kind: "code", text: "https://host/api/items?page={{ page }}&size={{ pageSize }}" },
        {
          kind: "p",
          text: "响应结构为 { \"data\": { \"list\": [...] } }，数据 JSONPath 填 $.data.list；字段映射把 itemName 映射为 name、itemCode 映射为 code。"
        },
        {
          kind: "p",
          text: "需要鉴权时在请求头中引用变量："
        },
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
            "页码分页会自动注入 page 与 pageSize 变量；URL 中已含 page= / size= 参数时按 URL 写法生效，不会重复追加。",
            "分页终止条件：返回空页或返回条数不足每页条数；达到最大页数也会停止。",
            "节点预览只抓取 1 页；试运行按最大页数完整执行。",
            "总行数超过平台上限时报错（预览场景会截断），请缩小分页范围或改用 DB 表输入。",
            "请求体模板仅非 GET 方法使用；字段映射为空时列顺序取决于首条记录的键序，建议显式配置映射保证列稳定。",
            "字段映射中的源字段是响应 JSON 的键名，不是 JSONPath；深层结构请先用数据 JSONPath 定位到记录。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    url: {
      detail: "支持 {{ 表达式 }} 占位，可引用上下文变量与分页注入的 page / pageSize",
      example: "https://host/api/items?page={{ page }}"
    },
    method: {
      detail: "不选默认 GET；POST/PUT 时使用请求体模板",
      example: "GET"
    },
    headers: {
      detail: "键值对配置，值支持 {{ 表达式 }}",
      example: "Authorization = Bearer {{ token }}"
    },
    bodyTemplate: {
      detail: "JSON 文本模板，按页求值，可引用上下文变量与 page / pageSize",
      example: "{\"page\":{{ page }},\"size\":{{ pageSize }}}",
      when: "非 GET 方法"
    },
    pagination: {
      detail: "不分页=只请求一次；页码分页=自动注入 page/pageSize 并逐页抓取",
      example: "PAGE_NO"
    },
    pageSize: {
      detail: "页码分页时每页条数，同时注入 pageSize 变量",
      example: "100",
      when: "仅页码分页"
    },
    maxPages: {
      detail: "页码分页的最大抓取页数，防止无限翻页",
      example: "20",
      when: "仅页码分页"
    },
    rowsPath: {
      detail: "JSONPath 表达式，定位到记录数组；为空表示响应根即是数据（数组或单个对象）",
      example: "$.data.list"
    },
    fieldMapping: {
      detail: "源字段→输出列名，行为输出列序；为空则按首条记录的键序生成列",
      example: "itemName → name"
    },
    timeoutSeconds: {
      detail: "单次请求的超时时间",
      example: "30"
    }
  }
};

/** 数据输入类节点指南 */
export const readGuides: NodeGuide[] = [dbRead, constNode, apiRead];
