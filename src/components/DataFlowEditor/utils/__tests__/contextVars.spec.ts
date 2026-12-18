/**
 * 上下文变量清单推导单测：来源分组、去重优先级、变量输出节点解析与快照值回填。
 */
import { describe, expect, it } from "vitest";
import { collectContextVars, javaTypeOfColumn } from "../contextVars";
import type { DfDefinition } from "../../types/meta";

/** 最小定义（无节点） */
const emptyDefinition: DfDefinition = { nodes: [], edges: [] };

describe("collectContextVars", () => {
  it("API 场景注入系统变量与接口入参变量，TASK 场景不含接口入参", () => {
    const api = collectContextVars({ definition: emptyDefinition, scene: "API" });
    const apiNames = api.map(item => item.name);
    expect(apiNames).toEqual(
      expect.arrayContaining(["triggerType", "now", "runId", "operatorId", "operatorName", "compId", "query", "body", "jsonBody", "header"])
    );

    const task = collectContextVars({ definition: emptyDefinition, scene: "TASK" });
    const taskNames = task.map(item => item.name);
    expect(taskNames).toContain("compId");
    expect(taskNames).not.toContain("query");
    expect(taskNames).not.toContain("jsonBody");
  });

  it("接口入参定义按位置给出引用写法且不作为顶层候选", () => {
    const items = collectContextVars({
      definition: emptyDefinition,
      scene: "API",
      apiParams: [
        { name: "pageNo", location: "QUERY", description: "页码" },
        { name: "token", location: "HEADER" },
        { name: "keyword", location: "BODY" }
      ]
    });
    const pageNo = items.find(item => item.name === "pageNo");
    expect(pageNo?.expression).toBe("query.pageNo");
    expect(pageNo?.selectable).toBe(false);
    expect(items.find(item => item.name === "token")?.expression).toBe("header.token");
    expect(items.find(item => item.name === "keyword")?.expression).toBe("jsonBody.keyword");
  });

  it("变量输出节点兼容 JSON 文本与数组赋值项，来源标注节点名", () => {
    const definition: DfDefinition = {
      nodes: [
        {
          id: "n1",
          type: "builtin:setVar",
          name: "汇总",
          properties: {
            assignments: JSON.stringify([
              { name: "total", mode: "AGG" },
              { name: "count", mode: "AGG" }
            ])
          }
        },
        {
          id: "n2",
          type: "builtin:setVar",
          properties: { assignments: [{ name: "firstOnly" }, { name: "" }] }
        },
        { id: "n3", type: "builtin:setVar", properties: { assignments: "不是数组" } }
      ],
      edges: []
    };
    const items = collectContextVars({ definition, scene: "API" });
    const total = items.find(item => item.name === "total");
    expect(total?.sourceLabel).toBe("变量输出节点「汇总」");
    expect(items.find(item => item.name === "count")?.source).toBe("setVar");
    expect(items.find(item => item.name === "firstOnly")?.sourceLabel).toBe("变量输出节点「n2」");
    expect(items.some(item => item.name === "")).toBe(false);
  });

  it("常量输入节点进入变量清单，按值类型换算类型与示例值", () => {
    const definition: DfDefinition = {
      nodes: [
        { id: "c1", type: "builtin:const", name: "汇率", properties: { name: "rate", valueType: "NUMBER", value: "0.8" } },
        { id: "c2", type: "builtin:const", properties: { name: "启用", valueType: "BOOLEAN", value: "true" } },
        { id: "c3", type: "builtin:const", properties: { name: "配置", valueType: "JSON", value: '{"retry":3}' } },
        { id: "c4", type: "builtin:const", properties: { name: "标题", valueType: "STRING", value: "月报" } },
        { id: "c5", type: "builtin:const", properties: { name: "  ", value: "x" } },
        { id: "c6", type: "builtin:const", properties: { name: "坏JSON", valueType: "JSON", value: "{oops" } }
      ],
      edges: []
    };
    const items = collectContextVars({ definition, scene: "TASK" });
    const rate = items.find(item => item.name === "rate");
    expect(rate?.source).toBe("const");
    expect(rate?.sourceLabel).toBe("常量输入节点「汇率」");
    expect(rate?.type).toBe("BigDecimal");
    expect(rate?.example).toBe(0.8);
    expect(items.find(item => item.name === "启用")?.type).toBe("Boolean");
    expect(items.find(item => item.name === "启用")?.example).toBe(true);
    const config = items.find(item => item.name === "配置");
    expect(config?.sourceLabel).toBe("常量输入节点「c3」");
    expect(config?.type).toBe("Map<String, Object>");
    expect(config?.example).toEqual({ retry: 3 });
    expect(items.find(item => item.name === "标题")?.type).toBe("String");
    const broken = items.find(item => item.name === "坏JSON");
    expect(broken?.type).toBeUndefined();
    expect(broken?.example).toBe("{oops");
    expect(items.some(item => item.name === "")).toBe(false);
  });

  it("常量与设置变量同名时保留变量输出节点，常量不与系统变量重复", () => {
    const definition: DfDefinition = {
      nodes: [
        { id: "c1", type: "builtin:const", properties: { name: "total", valueType: "NUMBER", value: "1" } },
        { id: "s1", type: "builtin:setVar", name: "汇总", properties: { assignments: [{ name: "total" }] } },
        { id: "c2", type: "builtin:const", properties: { name: "now", valueType: "STRING", value: "x" } }
      ],
      edges: []
    };
    const items = collectContextVars({ definition, scene: "TASK" });
    expect(items.filter(item => item.name === "total")).toHaveLength(1);
    expect(items.find(item => item.name === "total")?.source).toBe("setVar");
    expect(items.filter(item => item.name === "now")).toHaveLength(1);
    expect(items.find(item => item.name === "now")?.source).toBe("system");
  });

  it("试运行入参与快照合并：同名回填值，快照独有项单列来源", () => {
    const items = collectContextVars({
      definition: emptyDefinition,
      scene: "API",
      testInputs: [{ key: "pageNo" }, { key: "  " }, { key: "total" }],
      runtimeVars: { total: 12, compId: 1, extra: "x" }
    });
    expect(items.find(item => item.name === "pageNo")?.source).toBe("input");
    expect(items.find(item => item.name === "total")?.value).toBe(12);
    expect(items.find(item => item.name === "compId")?.value).toBe(1);
    const extra = items.find(item => item.name === "extra");
    expect(extra?.source).toBe("runtime");
    expect(extra?.value).toBe("x");
    expect(items.filter(item => item.name === "total")).toHaveLength(1);
  });

  it("系统变量优先于同名试运行入参（不产生重复行）", () => {
    const items = collectContextVars({
      definition: emptyDefinition,
      scene: "API",
      testInputs: [{ key: "query" }]
    });
    const matches = items.filter(item => item.name === "query");
    expect(matches).toHaveLength(1);
    expect(matches[0].source).toBe("system");
  });

  it("系统变量与接口入参定义带类型和示例值，节点创建变量未知时留空", () => {
    const definition: DfDefinition = {
      nodes: [{ id: "n1", type: "builtin:setVar", name: "汇总", properties: { assignments: [{ name: "total" }] } }],
      edges: []
    };
    const items = collectContextVars({
      definition,
      scene: "API",
      apiParams: [{ name: "pageNo", location: "QUERY", type: "INTEGER", example: 3 }]
    });
    const now = items.find(item => item.name === "now");
    expect(now?.type).toBe("LocalDateTime");
    expect(now?.example).toBeDefined();
    expect(items.find(item => item.name === "query")?.type).toBe("Map<String, String>");
    expect(items.find(item => item.name === "header")?.type).toBe("Map<String, String>");
    expect(items.find(item => item.name === "jsonBody")?.type).toBe("Map<String, Object> / List<Object>");
    const pageNo = items.find(item => item.name === "pageNo");
    expect(pageNo?.type).toBe("Integer");
    expect(pageNo?.example).toBe(3);
    const total = items.find(item => item.name === "total");
    expect(total?.type).toBeUndefined();
    expect(total?.example).toBeUndefined();
  });

  it("接口入参无示例值时回落默认值，快照值为未知类型变量补类型", () => {
    const items = collectContextVars({
      definition: emptyDefinition,
      scene: "API",
      testInputs: [{ key: "total" }, { key: "first" }],
      apiParams: [{ name: "keyword", location: "BODY", defaultValue: "abc" }],
      runtimeVars: { total: 12, extra: ["a"], flag: true, meta: { a: 1 } }
    });
    expect(items.find(item => item.name === "keyword")?.example).toBe("abc");
    expect(items.find(item => item.name === "total")?.type).toBe("Number");
    expect(items.find(item => item.name === "first")?.type).toBeUndefined();
    expect(items.find(item => item.name === "extra")?.type).toBe("List<Object>");
    expect(items.find(item => item.name === "flag")?.type).toBe("Boolean");
    expect(items.find(item => item.name === "meta")?.type).toBe("Map<String, Object>");
  });

  it("节点预览样例为同名未知变量补类型与示例值，不覆盖已有声明", () => {
    const definition: DfDefinition = {
      nodes: [{ id: "n1", type: "builtin:setVar", name: "汇总", properties: { assignments: [{ name: "total" }, { name: "label" }] } }],
      edges: []
    };
    const items = collectContextVars({
      definition,
      scene: "TASK",
      sampleVars: { total: { type: "BigDecimal", example: 12 }, label: { example: null }, compId: { example: 999 } }
    });
    expect(items.find(item => item.name === "total")?.type).toBe("BigDecimal");
    expect(items.find(item => item.name === "total")?.example).toBe(12);
    expect(items.find(item => item.name === "label")?.type).toBeUndefined();
    expect(items.find(item => item.name === "label")?.example).toBeUndefined();
    const compId = items.find(item => item.name === "compId");
    expect(compId?.type).toBe("Long");
    expect(compId?.example).toBe("100");
  });

  it("后端运行时类型补未知变量，不覆盖系统变量与接口入参声明", () => {
    const definition: DfDefinition = {
      nodes: [{ id: "n1", type: "builtin:setVar", name: "汇总", properties: { assignments: [{ name: "total" }] } }],
      edges: []
    };
    const items = collectContextVars({
      definition,
      scene: "API",
      runtimeVars: { total: 12, query: { pageNo: "1" } },
      varTypes: { total: "BigDecimal", query: "LinkedHashMap", header: "LinkedHashMap" },
      apiParams: [{ name: "count", location: "QUERY", type: "INTEGER" }]
    });
    expect(items.find(item => item.name === "total")?.type).toBe("BigDecimal");
    expect(items.find(item => item.name === "query")?.type).toBe("Map<String, String>");
    expect(items.find(item => item.name === "count")?.type).toBe("Integer");
  });
});

describe("javaTypeOfColumn", () => {
  it("平台语义类型优先映射 Java 类型，AUTO 时按物理类型兜底", () => {
    expect(javaTypeOfColumn({ kind: "ID" })).toBe("Long");
    expect(javaTypeOfColumn({ kind: "INT" })).toBe("Integer");
    expect(javaTypeOfColumn({ kind: "DECIMAL" })).toBe("BigDecimal");
    expect(javaTypeOfColumn({ kind: "DATETIME" })).toBe("LocalDateTime");
    expect(javaTypeOfColumn({ kind: "BOOLEAN" })).toBe("Boolean");
    expect(javaTypeOfColumn({ kind: "AUTO", physicalType: "BIGINT" })).toBe("Long");
    expect(javaTypeOfColumn({ kind: "AUTO", physicalType: "VARCHAR" })).toBe("String");
    expect(javaTypeOfColumn({ kind: "AUTO", physicalType: "TIMESTAMP" })).toBe("LocalDateTime");
    expect(javaTypeOfColumn({ kind: "AUTO", physicalType: "BLOB" })).toBeUndefined();
    expect(javaTypeOfColumn(null)).toBeUndefined();
  });
});
