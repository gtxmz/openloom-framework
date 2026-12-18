/**
 * 数据流属性规则本地执行器测试：用例来自同目录 property-rules-cases.json —— 前后端共享的唯一真源，
 * 由 scripts/sync-property-rules-cases.mjs 从 core/src/test/resources/dataflow/property-rules-cases.json 复制而来。
 * 前端执行器若与后端语义漂移，这里的用例会直接失败。
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { collectGraphIssues, collectNodeIssues, effectiveInputCount } from "../utils/propertyRules";
import type { DfDefinition, DfNodeTypeMeta, DfPropertyField } from "../types/meta";

interface FixtureCase {
  name: string;
  schema: DfPropertyField[];
  properties: Record<string, any>;
  expect: { ok: boolean; message?: string };
}

interface Fixture {
  version: number;
  nodeName: string;
  cases: FixtureCase[];
}

const fixtureUrl = new URL("./property-rules-cases.json", import.meta.url);
const hashUrl = new URL("./property-rules-cases.sha256", import.meta.url);
const fixtureText = readFileSync(fileURLToPath(fixtureUrl), "utf8").replace(/\r\n?/g, "\n");
const fixture = JSON.parse(fixtureText) as Fixture;

const metaOf = (schema: DfPropertyField[]): DfNodeTypeMeta => ({
  type: "test:node",
  displayName: "测试节点",
  group: "read",
  origin: "builtin",
  inputArity: 1,
  outputArity: 1,
  properties: schema
});

describe("共享用例集完整性", () => {
  it("副本与已提交哈希一致（未被单独改动）", () => {
    const expected = readFileSync(fileURLToPath(hashUrl), "utf8").trim();
    const actual = createHash("sha256").update(fixtureText).digest("hex");
    expect(actual, "副本被改动过；请执行 node scripts/sync-property-rules-cases.mjs --update").toBe(expected);
  });

  it("用例集非空且带版本号", () => {
    expect(fixture.version).toBeGreaterThan(0);
    expect(fixture.cases.length).toBeGreaterThan(0);
  });
});

describe.each(fixture.cases)("属性规则 [$name]", c => {
  const issues = collectNodeIssues(
    { id: "n1", type: "test:node", name: fixture.nodeName, properties: c.properties },
    metaOf(c.schema)
  );

  if (c.expect.ok) {
    it("通过（与后端一致）", () => {
      expect(issues).toEqual([]);
    });
  } else {
    it("报错文案与后端一致", () => {
      expect(issues[0]?.message).toBe(c.expect.message);
    });
  }
});

describe("图级规则（与后端 DefinitionValidator 同口径）", () => {
  const constNode = (id: string, name: string) => ({
    id,
    type: "builtin:const",
    properties: { name, valueType: "STRING", value: "x" }
  });
  const apiOut = (id: string) => ({ id, type: "builtin:apiOut", properties: {} });

  it("常量重名报错", () => {
    const definition: DfDefinition = { nodes: [constNode("c1", "v"), constNode("c2", "v"), apiOut("o1")], edges: [] };
    expect(collectGraphIssues(definition, "API")[0]).toEqual({ message: "常量名称[v]重复定义", nodeId: "c2" });
  });

  it("API 场景缺少接口输出报错", () => {
    const definition: DfDefinition = { nodes: [constNode("c1", "v")], edges: [] };
    expect(collectGraphIssues(definition, "API")[0].message).toBe("数据处理流缺少「接口输出」节点，无法定义接口返回内容");
  });

  it("API 场景多个接口输出报错", () => {
    const definition: DfDefinition = { nodes: [apiOut("o1"), apiOut("o2")], edges: [] };
    expect(collectGraphIssues(definition, "API")[0].message).toBe("数据处理流存在多个「接口输出」节点，只允许一个");
  });

  it("接口输出非末端报错", () => {
    const definition: DfDefinition = {
      nodes: [apiOut("o1"), constNode("c1", "v")],
      edges: [{ id: "e1", source: "o1", target: "c1" }]
    };
    expect(collectGraphIssues(definition, "API")[0].message).toBe("「接口输出」节点必须是末端节点，不能再连接下游");
  });

  it("定时任务禁止接口输出", () => {
    const definition: DfDefinition = { nodes: [apiOut("o1")], edges: [] };
    expect(collectGraphIssues(definition, "TASK")[0].message).toBe("定时任务的数据处理流不能包含「接口输出」节点");
  });
});

describe("条件分支出线规则（与后端 DefinitionValidator 同口径）", () => {
  const branch = (id: string) => ({ id, type: "builtin:conditionBranch", properties: {} });
  const target = (id: string) => ({ id, type: "builtin:const", properties: {} });
  const edge = (id: string, properties?: Record<string, any>) => ({
    id,
    source: "b1",
    target: `t-${id}`,
    ...(properties ? { properties } : {})
  });
  const graph = (outEdges: any[]): DfDefinition => ({
    nodes: [branch("b1"), ...outEdges.map(item => target(item.target))],
    edges: outEdges
  });

  it("没有出线报错", () => {
    const definition: DfDefinition = { nodes: [branch("b1")], edges: [] };
    expect(collectGraphIssues(definition, "TASK")[0]).toEqual({
      message: "条件分支「b1」至少需要连接一条出线",
      nodeId: "b1"
    });
  });

  it("缺少默认线报错", () => {
    const definition = graph([edge("e1", { condition: "level > 1" })]);
    expect(collectGraphIssues(definition, "TASK")[0].message).toBe(
      "条件分支「b1」必须指定且仅指定一条默认连线（当前 0 条）"
    );
  });

  it("多条默认线报错", () => {
    const definition = graph([edge("e1", { default: true }), edge("e2", { default: true })]);
    expect(collectGraphIssues(definition, "TASK")[0].message).toBe(
      "条件分支「b1」必须指定且仅指定一条默认连线（当前 2 条）"
    );
  });

  it("默认线再配条件报错", () => {
    const definition = graph([edge("e1", { default: true, condition: "level > 1" })]);
    expect(collectGraphIssues(definition, "TASK")[0].message).toBe(
      "条件分支「b1」的默认连线不能再配置条件"
    );
  });

  it("非默认线缺条件报错", () => {
    const definition = graph([edge("e1", { default: true }), edge("e2", {})]);
    expect(collectGraphIssues(definition, "TASK")[0].message).toBe(
      "条件分支「b1」的非默认连线必须配置条件"
    );
  });

  it("一条默认 + 一条有条件通过", () => {
    const definition = graph([edge("e1", { default: true }), edge("e2", { condition: "level > 1" })]);
    expect(collectGraphIssues(definition, "TASK")).toEqual([]);
  });
});

describe("流程分组新控件（与后端 SchemaRuleValidator 同口径）", () => {
  const issuesOf = (type: string, label: string, value: any) =>
    collectNodeIssues(
      { id: "n1", type: "test:node", name: "测试节点", properties: { value } },
      metaOf([{ name: "value", label, type } as DfPropertyField])
    );
  const firstMessage = (type: string, label: string, value: any) => issuesOf(type, label, value)[0]?.message;

  it("assignee-list 合法对象通过", () => {
    expect(issuesOf("assignee-list", "接收人", { matchMode: "OR", users: [1], depts: ["2"] })).toEqual([]);
  });

  it("assignee-list 匹配方式非法", () => {
    expect(firstMessage("assignee-list", "接收人", { matchMode: "XOR", users: [1] })).toBe(
      "节点「测试节点」接收人的匹配方式仅支持 OR/AND"
    );
  });

  it("assignee-list 非对象报错", () => {
    expect(firstMessage("assignee-list", "接收人", [1])).toBe("节点「测试节点」接收人必须是对象");
  });

  it("assignee-list 接收目标非标识清单", () => {
    expect(firstMessage("assignee-list", "接收人", { users: { id: 1 } })).toBe(
      "节点「测试节点」接收人的 users 必须为标识清单"
    );
  });

  it("assignee-list 字符串非 JSON", () => {
    expect(firstMessage("assignee-list", "接收人", "{oops")).toBe("节点「测试节点」接收人不是合法 JSON");
  });

  it("channel-select 有 channelId 通过", () => {
    expect(issuesOf("channel-select", "发送渠道", { channelId: 1 })).toEqual([]);
  });

  it("channel-select 缺少 channelId", () => {
    expect(firstMessage("channel-select", "发送渠道", { name: "测试渠道" })).toBe(
      "节点「测试节点」发送渠道配置格式错误：缺少 channelId"
    );
  });

  it("subflow 有节点通过", () => {
    expect(issuesOf("subflow", "内部流程", { nodes: [{ id: "n1", type: "builtin:dbRead" }] })).toEqual([]);
  });

  it("subflow 节点为空报错", () => {
    expect(firstMessage("subflow", "内部流程", { nodes: [] })).toBe(
      "节点「测试节点」内部流程为空，请先编辑内部流程"
    );
  });

  it("subflow 字符串非 JSON", () => {
    expect(firstMessage("subflow", "内部流程", "not-json")).toBe("节点「测试节点」内部流程不是合法 JSON");
  });
});

describe("子图入线口径（与后端 LoopSubFlowAugmenter 同源）", () => {
  const metaOfArity = (inputArity: number) => ({ inputArity });

  it("子图单入节点未接线视同循环项供线", () => {
    expect(effectiveInputCount(0, metaOfArity(1), true)).toBe(1);
  });

  it("顶层画布未接线不豁免", () => {
    expect(effectiveInputCount(0, metaOfArity(1), false)).toBe(0);
  });

  it("子图双入节点只补一条，仍不足", () => {
    expect(effectiveInputCount(0, metaOfArity(2), true)).toBe(1);
  });

  it("已有入线不再叠加", () => {
    expect(effectiveInputCount(1, metaOfArity(1), true)).toBe(1);
    expect(effectiveInputCount(2, metaOfArity(2), true)).toBe(2);
  });

  it("无输入节点不受影响", () => {
    expect(effectiveInputCount(0, metaOfArity(0), true)).toBe(0);
  });
});


