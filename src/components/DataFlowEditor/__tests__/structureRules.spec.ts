/**
 * 数据处理流结构校验测试：连线端点/端口 → 入出边数 → 无环。
 * 口径与后端 buildPlan 一致；AI 场景与画布校验共用同一纯函数。
 */
import { describe, expect, it } from "vitest";
import { collectStructureIssues } from "../utils/structureRules";
import type { DfDefinition, DfEdgeSpec, DfNodeSpec, DfNodeTypeMeta } from "../types/meta";

/** 节点类型元数据 */
const metaOf = (over: Partial<DfNodeTypeMeta> & Pick<DfNodeTypeMeta, "type">): DfNodeTypeMeta => ({
  displayName: over.type,
  group: "process",
  origin: "builtin",
  inputArity: 1,
  outputArity: 1,
  properties: [],
  ...over
});

/** 节点类型索引 */
const indexOf = (...metas: DfNodeTypeMeta[]): Map<string, DfNodeTypeMeta> =>
  new Map(metas.map(meta => [meta.type, meta]));

const node = (id: string, type: string, name?: string): DfNodeSpec => ({
  id,
  type,
  ...(name ? { name } : {})
});

const edge = (id: string, source: string, target: string, over: Partial<DfEdgeSpec> = {}): DfEdgeSpec => ({
  id,
  source,
  target,
  ...over
});

const definition = (nodes: DfNodeSpec[], edges: DfEdgeSpec[]): DfDefinition => ({ nodes, edges });

const source = metaOf({ type: "test:source", inputArity: 0, outputArity: 1 });
const middle = metaOf({ type: "test:middle", inputArity: 1, outputArity: 1 });
const sink = metaOf({ type: "test:sink", inputArity: 1, outputArity: 0, sink: true });

describe("collectStructureIssues 合法图", () => {
  it("源 → 中间 → 汇聚无问题", () => {
    const issues = collectStructureIssues(
      definition(
        [node("a", "test:source"), node("b", "test:middle"), node("c", "test:sink")],
        [edge("e1", "a", "b"), edge("e2", "b", "c")]
      ),
      indexOf(source, middle, sink)
    );
    expect(issues).toEqual([]);
  });

  it("空图无问题（空流程由调用方另行报错）", () => {
    expect(collectStructureIssues(definition([], []), indexOf(source))).toEqual([]);
  });
});

describe("collectStructureIssues 连线问题", () => {
  it("端点不存在时报连线问题，且该连线不计入任何节点的边数", () => {
    const issues = collectStructureIssues(
      definition([node("a", "test:source"), node("c", "test:sink")], [edge("e1", "a", "ghost")]),
      indexOf(source, sink)
    );
    expect(issues[0]).toEqual({ message: "连线 e1 的端点不存在" });
    // 丢弃的连线不计入边数：上游出边 0 不报超限，下游入边 0 按缺线报出
    expect(issues).toHaveLength(2);
    expect(issues).toContainEqual({ nodeId: "c", message: "节点「c」输入连线数应为 1，实际 0" });
  });

  it("输出端口越界定位到上游节点", () => {
    const issues = collectStructureIssues(
      definition([node("a", "test:source"), node("c", "test:sink")], [edge("e1", "a", "c", { sourcePort: 1 })]),
      indexOf(source, sink)
    );
    expect(issues[0]).toEqual({ message: "连线 e1 的输出端口越界", nodeId: "a" });
    // 越界连线不计入边数：下游入边数为 0，额外报入边数不符
    expect(issues.some(issue => issue.nodeId === "c" && issue.message.includes("输入连线数应为 1"))).toBe(true);
  });

  it("输入端口越界定位到下游节点", () => {
    const issues = collectStructureIssues(
      definition([node("a", "test:source"), node("c", "test:sink")], [edge("e1", "a", "c", { targetPort: 1 })]),
      indexOf(source, sink)
    );
    expect(issues[0]).toEqual({ message: "连线 e1 的输入端口越界", nodeId: "c" });
  });

  it("连线两端有未注册类型时报类型问题且不级联", () => {
    const issues = collectStructureIssues(
      definition([node("a", "test:source"), node("x", "test:unknown")], [edge("e1", "a", "x")]),
      indexOf(source)
    );
    expect(issues).toEqual([{ message: "节点类型未注册：test:source / test:unknown" }]);
  });

  it("未注册类型且无连线的节点不产生结构问题", () => {
    const issues = collectStructureIssues(definition([node("x", "test:unknown")], []), indexOf(source));
    expect(issues).toEqual([]);
  });
});

describe("collectStructureIssues 入出边数", () => {
  it("入边数不符定位到节点并给出实际值", () => {
    const issues = collectStructureIssues(
      definition([node("b", "test:middle"), node("c", "test:sink")], [edge("e1", "b", "c")]),
      indexOf(middle, sink)
    );
    expect(issues).toContainEqual({
      nodeId: "b",
      message: "节点「b」输入连线数应为 1，实际 0"
    });
  });

  it("出边数超过上限时报错", () => {
    const issues = collectStructureIssues(
      definition(
        [node("a", "test:source"), node("c1", "test:sink"), node("c2", "test:sink")],
        [edge("e1", "a", "c1"), edge("e2", "a", "c2")]
      ),
      indexOf(source, sink)
    );
    expect(issues).toContainEqual({
      nodeId: "a",
      message: "节点「a」输出连线数不能超过 1，实际 2"
    });
  });

  it("可复用输出锚点允许多条出边", () => {
    const fanout = metaOf({ type: "test:fanout", inputArity: 0, outputArity: 1, reusableOutputs: true });
    const issues = collectStructureIssues(
      definition(
        [node("a", "test:fanout"), node("c1", "test:sink"), node("c2", "test:sink")],
        [edge("e1", "a", "c1"), edge("e2", "a", "c2")]
      ),
      indexOf(fanout, sink)
    );
    expect(issues).toEqual([]);
  });

  it("可复用输入锚点只要求至少一条入边", () => {
    const join = metaOf({ type: "test:join", inputArity: 2, outputArity: 0, reusableInputs: true, sink: true });
    const one = collectStructureIssues(
      definition([node("a", "test:source"), node("j", "test:join")], [edge("e1", "a", "j")]),
      indexOf(source, join)
    );
    expect(one).toEqual([]);
    const none = collectStructureIssues(
      definition([node("a", "test:source"), node("j", "test:join")], []),
      indexOf(source, join)
    );
    expect(none).toContainEqual({ nodeId: "j", message: "节点「j」至少需要一条输入连线" });
  });

  it("循环容器内部流程未接线的消费节点由「循环项」供线", () => {
    const graph = definition([node("b", "test:middle")], []);
    expect(collectStructureIssues(graph, indexOf(middle), true)).toEqual([]);
    expect(collectStructureIssues(graph, indexOf(middle), false)).toContainEqual({
      nodeId: "b",
      message: "节点「b」输入连线数应为 1，实际 0"
    });
  });
});

describe("collectStructureIssues 环路", () => {
  it("存在环路时报图级问题", () => {
    const issues = collectStructureIssues(
      definition(
        [node("a", "test:middle"), node("b", "test:middle")],
        [edge("e1", "a", "b"), edge("e2", "b", "a")]
      ),
      indexOf(middle)
    );
    expect(issues).toContainEqual({ message: "数据流存在环路，无法执行" });
  });

  it("无效连线不参与判环（端点不存在不误报环路）", () => {
    const issues = collectStructureIssues(
      definition([node("a", "test:source"), node("c", "test:sink")], [edge("e1", "c", "ghost")]),
      indexOf(source, sink)
    );
    expect(issues.some(issue => issue.message.includes("环路"))).toBe(false);
  });
});
