/**
 * 数据输出类节点使用指南（变量输出 / 接口输出）。
 */

import type { NodeGuide } from "./types";

const setVar: NodeGuide = {
  type: "builtin:setVar",
  summary: "把固定值、表达式结果、变量引用、输入数据的聚合或整行/全部行写入上下文变量（数据进变量的唯一入口）。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "从上游数据中提取信息写入上下文变量，供下游节点或接口输出的「返回变量」模式使用。是数据流转成变量（数据 → 变量）的唯一入口，支持六种取值方式："
        },
        {
          kind: "table",
          columns: ["取值方式", "含义", "典型用途"],
          rows: [
            ["固定值（FIXED）", "直接填写一个固定值", "批次标记、固定后缀"],
            ["表达式（EXPR）", "按上游首行与上下文变量求值 SnEL 表达式", "首行的计算字段、条件派生值"],
            ["引用变量（REF）", "取已有上下文变量的值", "变量转存、重命名"],
            ["聚合（AGG）", "对上游某一列做 COUNT / SUM / MAX / MIN / FIRST", "总金额、最大时间、条数"],
            ["整行（ROW）", "取上游第 1 行 / 最后一行 / 第 N 行", "取单条记录整体为对象"],
            ["全部行（ROWS）", "收集上游全部行为列表", "把小结果集整体作为数组返回"]
          ]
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
            { label: "输入", value: "上游数据行，按赋值项逐行累积" },
            { label: "输出", value: "原样输出上游数据；有下游连线时全量缓存并受物化预算约束" },
            { label: "变量可见性", value: "写入后全图的 {{ 变量名 }} 与「接口输出」的返回变量都可引用" }
          ]
        },
        {
          kind: "p",
          text: "一行内可配置多个赋值项，一次写出多个变量；整行模式下不指定列返回整行对象，指定 1 列返回单值，指定多列返回列子集对象。"
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        { kind: "p", text: "同时输出三个变量：总金额、首行对象、前 1000 行的精简列表：" },
        {
          kind: "code",
          lang: "json",
          text: "[{\"name\":\"total\",\"mode\":\"AGG\",\"agg\":\"SUM\",\"column\":\"amount\"},\n {\"name\":\"firstRow\",\"mode\":\"ROW\",\"rowSelect\":\"FIRST\"},\n {\"name\":\"allRows\",\"mode\":\"ROWS\",\"columns\":[\"id\",\"name\"],\"maxRows\":1000}]"
        },
        { kind: "p", text: "表达式方式引用首行字段与已有变量：" },
        { kind: "code", lang: "json", text: "{\"name\":\"summary\",\"mode\":\"EXPR\",\"expr\":\"orderNo + '-' + batchNo\"}" }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "本节点有输出端口：结果写入上下文变量后，上游数据原样输出给下游；无下游连线时保持流式消费，不缓存数据。",
            "整行模式的行号从 1 开始：FIRST 取第 1 行，LAST 取最后一行，INDEX 取指定行号。",
            "全部行模式需要把整份数据读入内存：未配置最大行数时受平台物化预算（行数/字节上限）约束，超限直接报错；配置了最大行数则按上限截断收集。",
            "聚合模式 COUNT 统计非空值数量；SUM 无有效数值时为 0；AVG 无有效数值时为空。",
            "表达式模式以上游首行为行上下文（列名可直接引用，也可用 row.列名），同时可引用上下文变量。",
            "变量名必填；名称为空的赋值项会被跳过。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    assignments: {
      detail:
        "赋值项数组。每项：name=变量名（必填）；mode=FIXED/EXPR/REF/AGG/ROW/ROWS；" +
        "FIXED 取 value；EXPR 取 expr；REF 的 expr 填变量名；AGG 取 agg(COUNT/SUM/MAX/MIN/FIRST)+column；" +
        "ROW 取 rowSelect(FIRST/LAST/INDEX)+rowIndex(从 1 开始)，columns 空=整行对象、1 列=单值、多列=子集对象；" +
        "ROWS 收集全部行为列表，columns 可选、maxRows 可选（受平台物化预算约束）",
      example:
        "[{\"name\":\"total\",\"mode\":\"AGG\",\"agg\":\"SUM\",\"column\":\"amount\"},{\"name\":\"allRows\",\"mode\":\"ROWS\"}]"
    }
  }
};

const apiOut: NodeGuide = {
  type: "builtin:apiOut",
  summary: "定义动态接口的返回内容：返回上游数据行（可勾选字段、限制行数）或返回上下文变量；仅动态接口使用，且必须是末端节点。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "定义动态接口被调用时返回什么。两种返回模式："
        },
        {
          kind: "list",
          items: [
            "数据行：返回上游节点的数据，可勾选要返回的字段、限制返回行数。",
            "上下文变量：返回运行过程中写入的变量（常量输入、变量输出等赋值的变量），适合返回单值或汇总结果。"
          ]
        },
        {
          kind: "p",
          text: "只有动态接口（API 场景）有接口输出节点；定时任务没有返回内容，节点库中不出现。"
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
            { label: "输入", value: "上游数据行（数据行模式取用；变量模式不消费）" },
            { label: "输出", value: "无（末端节点），返回内容在运行结束后统一提取" }
          ]
        },
        {
          kind: "table",
          caption: "两种返回模式",
          columns: ["模式", "返回内容", "可配置项"],
          rows: [
            ["数据行", "上游数据的行与列", "返回字段（不勾=全部）、最大行数"],
            ["上下文变量", "指定的变量名与值", "返回变量（必填）"]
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
          text: "返回订单明细：模式=数据行，返回字段选 orderNo、amount，最大行数 1000。"
        },
        {
          kind: "p",
          text: "返回执行摘要：上游接变量输出节点写好 total 与 count，接口输出模式=上下文变量，返回变量选 total、count；调用方拿到 {\"total\":...,\"count\":...}。"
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
            "动态接口的数据流必须包含且仅包含一个接口输出节点，并且必须位于末端（不能再接下游）。",
            "数据行模式下返回字段不勾选时返回全部列；最大行数小于等于 0 表示不限制。",
            "上下文变量模式返回的变量必须在本节点之前已被赋值（常量输入在运行前注入，变量输出在运行时写入），否则取不到值。",
            "接口输出不消费上游数据：数据集只能被消费一次，返回内容由引擎在运行结束后单独提取。",
            "定时任务场景没有本节点；发布前的场景校验会拦截错误放置。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    mode: {
      detail: "数据行=返回上游数据；上下文变量=返回指定变量的值",
      example: "DATA"
    },
    fields: {
      detail: "数据行模式下要返回的字段；不勾选返回全部字段；候选来自上游输出列",
      example: "orderNo, amount",
      when: "仅数据行模式"
    },
    vars: {
      detail: "上下文变量模式下要返回的变量名清单，候选来自工具栏「上下文变量」；必填",
      example: "total, count",
      when: "仅上下文变量模式"
    },
    maxRows: {
      detail: "数据行模式返回行数上限；小于等于 0 表示不限制",
      example: "0",
      when: "仅数据行模式"
    }
  }
};

/** 数据输出类节点指南（变量输出并入数据输出分组展示） */
export const outputGuides: NodeGuide[] = [setVar, apiOut];
