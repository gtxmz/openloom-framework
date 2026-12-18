/**
 * 脚本类节点使用指南（Java 脚本）。
 */

import type { NodeGuide } from "./types";

const script: NodeGuide = {
  type: "builtin:script",
  summary:
    "用 Java 代码按批处理上游数据：每批调用一次脚本，返回本批结果，返回 null 原样透传本批；输出列恒等于上游列。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "在节点属性里编写 Java 代码，对上游数据做内置节点未覆盖的复杂处理（多字段联动、自定义算法、调用平台能力等）。编辑器左侧列出当前可用的参数与上下文变量，点击即可插入到代码光标处。"
        },
        {
          kind: "table",
          columns: ["可用参数", "类型", "说明"],
          rows: [
            ["rows", "List<Map<String,Object>>", "仅主图：本次调用收到的数据行（列名 → 值），范围由上游一次送来的批决定"],
            ["batchIndex", "Long", "仅主图：本批批序号（从 0 开始）"],
            ["item", "Map<String,Object>", "仅循环容器内部流程：当前迭代行（列名 → 值）"],
            ["index", "Integer", "仅循环容器内部流程：当前迭代序号（从 0 开始）"],
            ["columns", "List<Map<String,Object>>", "输入列结构（name/kind/physicalType）"],
            ["vars", "Map<String,Object>", "上下文变量，可读可写，写入即对下游生效"],
            ["db", "EasyEntityQuery", "默认数据源句柄，可直接查询/写入"],
            ["files", "IFileService", "平台文件服务"],
            ["log", "Logger", "运行日志（输出到脚本运行日志）"]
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
            { label: "主图输入", value: "上游按批送来数据，每批调用一次脚本（每批一次超时预算），不整份读入内存" },
            { label: "主图输出", value: "脚本返回的 List<Map<String,Object>> 作为本批输出（行数可变）；返回 null 原样透传本批" },
            { label: "循环容器内部流程", value: "不注入 rows：逐行执行，直接注入当前行 item 与序号 index；返回当前行 Map 作为子图内下游节点的输入，返回 null 表示本次迭代不输出行" }
          ]
        },
        {
          kind: "p",
          text: "输出列恒等于输入列（顺序与类型不变）：脚本按已有列名填值即可，缺列按 null 补齐；出现输入没有的列名会直接报错。需要新增列时，先在上游「字段映射」节点用「追加列」加一个空列（表达式留空），再在脚本里给该列赋值。"
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        { kind: "p", text: "把本批金额翻倍：需先在上游字段映射追加空列 doubleAmount，脚本按列名填值：" },
        {
          kind: "code",
          lang: "java",
          text: "for (Map<String, Object> row : rows) {\n    row.put(\"doubleAmount\", new BigDecimal(String.valueOf(row.get(\"amount\"))).multiply(new BigDecimal(\"2\")));\n}\nreturn rows;"
        },
        { kind: "p", text: "跨批累计行数写入上下文变量，同时透传本批数据：" },
        {
          kind: "code",
          lang: "java",
          text: "long total = ((Number) vars.getOrDefault(\"rowCount\", 0L)).longValue() + rows.size();\nvars.put(\"rowCount\", total);\nreturn null;"
        },
        { kind: "p", text: "需要按批过滤/拆分行时，返回新的 List（行数可与输入不同），未知列同样会报错：" },
        {
          kind: "code",
          lang: "java",
          text: "List<Map<String, Object>> out = new ArrayList<>();\nfor (Map<String, Object> row : rows) {\n    if (((Number) row.get(\"amount\")).intValue() > 0) {\n        out.add(row);\n    }\n}\nreturn out;"
        },
        { kind: "p", text: "需要写库或访问外部系统时，直接使用 db / files 参数，或 import 平台的 HttpUtils、DbUtils：" },
        {
          kind: "code",
          lang: "java",
          text: "import com.open.loom.core.utils.DbUtils;\nimport com.open.loom.core.utils.HttpUtils;\n\nString body = HttpUtils.get(\"https://example.com/ping\").rawBody();\nlog.info(\"ping: {}\", body);\nreturn null;"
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
            "按批执行：上游一批调用一次脚本，每批独立计算超时预算；批大小由上游决定（数据库输入节点=抓取批量，其余节点沿用上游批边界）。",
            "输出列恒等于上游列：脚本不能新增列，出现未知列会报错并提示在上游字段映射追加空列；返回的 Map 缺列时按 null 补齐。",
            "主图：返回 rows 或新的 List 输出本批数据（删改/筛选都生效）；返回 null 始终原样透传本批。返回其他类型会报错。",
            "循环容器内部流程：不注入 rows，使用 item/index；必须返回当前行 Map（如 return item，可先修改 item 再返回）或 null（本次迭代不输出行），返回值作为子图内下游节点的输入。",
            "逐批惰性执行：下游消费一批才执行一批，中途取消或下游提前结束（如限行）时后续批不再执行。",
            "试运行与正式运行都会真实执行脚本，脚本内的写库、HTTP 调用、文件操作会真实生效。",
            "脚本只能由超级管理员编辑（数据流本身仅超级管理员可编辑），平台不做额外能力限制。",
            "保存前会按与执行一致的参数声明做语法编译校验，语法错误会在保存/试运行时直接提示。",
            "单批执行超时默认 30 秒，可在系统配置「数据处理流脚本执行超时」中调整。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    code: {
      detail:
        "Java 脚本源码。主图按批执行，可用参数：rows（本次调用收到的行，List<Map<String,Object>>）、batchIndex（批序号）、columns、vars、db、files、log；返回 List<Map<String,Object>> 作为本批输出，返回 null 原样透传本批。循环容器内部流程逐行执行，不注入 rows，注入 item（当前行 Map）、index（迭代序号）、columns、vars、db、files、log；必须返回当前行 Map（如 return item）或 null（本次迭代不输出行），返回值作为子图内下游节点的输入。输出列恒等于输入列",
      example:
        "for (Map<String, Object> row : rows) {\n    row.put(\"doubleAmount\", new BigDecimal(String.valueOf(row.get(\"amount\"))).multiply(new BigDecimal(\"2\")));\n}\nreturn rows;"
    }
  }
};

/** 脚本类节点指南 */
export const scriptGuides: NodeGuide[] = [script];
