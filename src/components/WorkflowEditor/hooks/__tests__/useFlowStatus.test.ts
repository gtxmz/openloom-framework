/**
 * 在途流程状态着色的判定测试。
 *
 * 钉住「实际走过的边」口径：后端返回激活边（activatedEdgeIds）时以其为准——分叉/汇合/退回重入下
 * 「两端节点都到达」不等于该边走过，未激活的边即使两端到达过也必须置灰。
 * 旧后端未返回该字段时退回「两端节点都到达」推断，自动跳过节点（skipped）仍视为已走路径。
 *
 * 另钉住操作人去重口径：同一人在节点多次操作（保存→作废）在标签与进度中只算一人，
 * 严格按 userId 去重（同名不同人不合并），保留其最近一次操作。
 */
import { describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import type { FlowInstanceStatus, NodeOperator, NodeStatusType } from "../../types";
import { dedupeOperatorsByUser, shouldShowNodeTooltip, useFlowStatus } from "../useFlowStatus";

interface MockEdge {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  properties: Record<string, unknown>;
}

interface MockEdgeModel {
  properties: Record<string, unknown>;
  style: Record<string, unknown>;
}

/** 图数据 mock：setProperties 真实写回节点/边数据，边模型样式可直接读回 */
const createMockLf = (nodeIds: string[], edges: { id: string; sourceNodeId: string; targetNodeId: string }[]) => {
  const nodes = nodeIds.map(id => ({ id, properties: {} as Record<string, unknown> }));
  const edgeData: MockEdge[] = edges.map(e => ({ ...e, properties: {} }));
  const edgeModels = new Map<string, MockEdgeModel>(edges.map(e => [e.id, { properties: {}, style: {} }]));
  const setProperties = vi.fn((id: string, props: Record<string, unknown>) => {
    const data = [...nodes, ...edgeData].find(d => d.id === id);
    if (data) {
      data.properties = { ...data.properties, ...props };
    }
  });
  const lf = {
    getGraphData: () => ({ nodes, edges: edgeData }),
    setProperties,
    graphModel: { getEdgeModelById: (id: string) => edgeModels.get(id) ?? null }
  };
  return { lf, nodes, edgeData, edgeModels };
};

const status = (
  nodeStatuses: { nodeId: string; status: NodeStatusType }[],
  activatedEdgeIds?: string[]
): FlowInstanceStatus => ({
  definitionId: "wf1",
  instanceId: "inst1",
  nodeStatuses,
  ...(activatedEdgeIds ? { activatedEdgeIds } : {})
});

describe("在途流程边高亮", () => {
  it("自动跳过的人工节点两端连线保持已走绿色（开始→人工→结束）", () => {
    const mock = createMockLf(
      ["start", "manual", "end"],
      [
        { id: "e1", sourceNodeId: "start", targetNodeId: "manual" },
        { id: "e2", sourceNodeId: "manual", targetNodeId: "end" }
      ]
    );
    const { applyStatus } = useFlowStatus({ lf: ref(mock.lf as any), flowStatus: ref(null) });
    applyStatus(
      status([
        { nodeId: "start", status: "completed" },
        { nodeId: "manual", status: "skipped" },
        { nodeId: "end", status: "completed" }
      ])
    );

    expect(mock.edgeModels.get("e1")?.style.stroke, "入边（开始→人工）是真实走过的路径，不能因节点自动跳过被置灰").toBe("#67C23A");
    expect(mock.edgeModels.get("e2")?.style.stroke, "出边（人工→结束）同理").toBe("#67C23A");
    expect(mock.edgeData.find(e => e.id === "e1")?.properties._active).toBe(true);
    expect(mock.edgeData.find(e => e.id === "e2")?.properties._active).toBe(true);
    //节点自身仍按跳过态渲染，不因连线高亮被改为完成态
    expect(mock.nodes.find(n => n.id === "manual")?.properties._status).toEqual({ nodeId: "manual", status: "skipped" });
  });

  it("未到达端点（后端不返回→pending）的边仍置灰", () => {
    const mock = createMockLf(
      ["condition", "branchA", "branchB"],
      [
        { id: "e1", sourceNodeId: "condition", targetNodeId: "branchA" },
        { id: "e2", sourceNodeId: "condition", targetNodeId: "branchB" }
      ]
    );
    const { applyStatus } = useFlowStatus({ lf: ref(mock.lf as any), flowStatus: ref(null) });
    // branchB 未到达：后端不返回其状态
    applyStatus(
      status([
        { nodeId: "condition", status: "completed" },
        { nodeId: "branchA", status: "completed" }
      ])
    );

    expect(mock.edgeModels.get("e1")?.style.stroke).toBe("#67C23A");
    expect(mock.edgeModels.get("e2")?.style.stroke, "未走分支的连线必须保持置灰").toBe("#C0C4CC");
    expect(mock.edgeData.find(e => e.id === "e2")?.properties._active).toBe(false);
    expect(mock.nodes.find(n => n.id === "branchB")?.properties._status).toEqual({ nodeId: "branchB", status: "pending" });
  });

  it("clearStatus 移除高亮/置灰描边并复位节点状态", () => {
    const mock = createMockLf(
      ["start", "manual"],
      [{ id: "e1", sourceNodeId: "start", targetNodeId: "manual" }]
    );
    const { applyStatus, clearStatus } = useFlowStatus({ lf: ref(mock.lf as any), flowStatus: ref(null) });
    applyStatus(
      status([
        { nodeId: "start", status: "completed" },
        { nodeId: "manual", status: "skipped" }
      ])
    );
    expect(mock.edgeModels.get("e1")?.style.stroke).toBe("#67C23A");

    clearStatus();

    expect(mock.edgeModels.get("e1")?.style.stroke).toBeUndefined();
    expect(mock.edgeData.find(e => e.id === "e1")?.properties._active).toBe(false);
    expect(mock.nodes.find(n => n.id === "manual")?.properties._status).toBeNull();
  });
});

describe("按后端激活边点亮真实路径", () => {
  it("分叉后两分支节点都到达过，但只走了其中一条：未激活的连线必须置灰", () => {
    const mock = createMockLf(
      ["condition", "manager", "leader"],
      [
        { id: "e-manager", sourceNodeId: "condition", targetNodeId: "manager" },
        { id: "e-leader", sourceNodeId: "condition", targetNodeId: "leader" }
      ]
    );
    const { applyStatus } = useFlowStatus({ lf: ref(mock.lf as any), flowStatus: ref(null) });
    // leader 节点有实例记录（到达过），但令牌从未激活 condition→leader 这条边
    applyStatus(
      status(
        [
          { nodeId: "condition", status: "completed" },
          { nodeId: "manager", status: "completed" },
          { nodeId: "leader", status: "completed" }
        ],
        ["e-manager"]
      )
    );

    expect(mock.edgeModels.get("e-manager")?.style.stroke).toBe("#67C23A");
    expect(mock.edgeModels.get("e-leader")?.style.stroke, "两端节点都到达过不等于该边走过，不能按绿色展示").toBe("#C0C4CC");
    expect(mock.edgeData.find(e => e.id === "e-leader")?.properties._active).toBe(false);
  });

  it("自动跳过节点的两侧连线在激活边口径下仍为绿色", () => {
    const mock = createMockLf(
      ["start", "manual", "end"],
      [
        { id: "e1", sourceNodeId: "start", targetNodeId: "manual" },
        { id: "e2", sourceNodeId: "manual", targetNodeId: "end" }
      ]
    );
    const { applyStatus } = useFlowStatus({ lf: ref(mock.lf as any), flowStatus: ref(null) });
    // 引擎自动跳过时同样沿边推进，激活集合包含两侧连线
    applyStatus(
      status(
        [
          { nodeId: "start", status: "completed" },
          { nodeId: "manual", status: "skipped" },
          { nodeId: "end", status: "completed" }
        ],
        ["e1", "e2"]
      )
    );

    expect(mock.edgeModels.get("e1")?.style.stroke).toBe("#67C23A");
    expect(mock.edgeModels.get("e2")?.style.stroke).toBe("#67C23A");
  });

  it("并行分支各自走过的连线全部点亮，未走分支保持置灰", () => {
    const mock = createMockLf(
      ["parallel", "a", "b", "merge"],
      [
        { id: "e1", sourceNodeId: "parallel", targetNodeId: "a" },
        { id: "e2", sourceNodeId: "parallel", targetNodeId: "b" },
        { id: "e3", sourceNodeId: "a", targetNodeId: "merge" },
        { id: "e4", sourceNodeId: "b", targetNodeId: "merge" }
      ]
    );
    const { applyStatus } = useFlowStatus({ lf: ref(mock.lf as any), flowStatus: ref(null) });
    applyStatus(
      status(
        [
          { nodeId: "parallel", status: "completed" },
          { nodeId: "a", status: "completed" },
          { nodeId: "b", status: "completed" },
          { nodeId: "merge", status: "active" }
        ],
        ["e1", "e2", "e3"]
      )
    );

    expect(mock.edgeModels.get("e1")?.style.stroke).toBe("#67C23A");
    expect(mock.edgeModels.get("e2")?.style.stroke).toBe("#67C23A");
    expect(mock.edgeModels.get("e3")?.style.stroke).toBe("#67C23A");
    expect(mock.edgeModels.get("e4")?.style.stroke, "b 尚未汇入 merge，该边未激活").toBe("#C0C4CC");
  });

  it("退回重入：历史走过的边（含驳回线）留在激活集合内保持点亮", () => {
    const mock = createMockLf(
      ["start", "condition", "approve", "other"],
      [
        { id: "e-submit", sourceNodeId: "start", targetNodeId: "condition" },
        { id: "e-approve", sourceNodeId: "condition", targetNodeId: "approve" },
        { id: "e-reject", sourceNodeId: "approve", targetNodeId: "condition" },
        { id: "e-other", sourceNodeId: "condition", targetNodeId: "other" }
      ]
    );
    // 驳回线在逻辑图上带 isReject 标记，保持自身红色
    mock.edgeModels.get("e-reject")!.properties.isReject = true;
    const { applyStatus } = useFlowStatus({ lf: ref(mock.lf as any), flowStatus: ref(null) });
    // 走过 approve 后被退回，改走 other：激活边累积包含第一轮路径
    applyStatus(
      status(
        [
          { nodeId: "start", status: "completed" },
          { nodeId: "condition", status: "completed" },
          { nodeId: "approve", status: "completed" },
          { nodeId: "other", status: "active" }
        ],
        ["e-submit", "e-approve", "e-reject", "e-other"]
      )
    );

    expect(mock.edgeModels.get("e-approve")?.style.stroke).toBe("#67C23A");
    expect(mock.edgeData.find(e => e.id === "e-reject")?.properties._active).toBe(true);
    expect(mock.edgeModels.get("e-reject")?.style.stroke, "驳回线保持自身红色，不被状态覆盖").toBeUndefined();
  });

  it("激活边为空数组时以字段为准：即使节点都到达，连线全部置灰", () => {
    const mock = createMockLf(
      ["start", "end"],
      [{ id: "e1", sourceNodeId: "start", targetNodeId: "end" }]
    );
    const { applyStatus } = useFlowStatus({ lf: ref(mock.lf as any), flowStatus: ref(null) });
    applyStatus(
      status(
        [
          { nodeId: "start", status: "completed" },
          { nodeId: "end", status: "completed" }
        ],
        []
      )
    );

    expect(mock.edgeModels.get("e1")?.style.stroke).toBe("#C0C4CC");
  });

  it("驳回线不参与路径着色：即使未被激活也保持自身红色，不被置灰", () => {
    const mock = createMockLf(
      ["condition", "approve"],
      [{ id: "e-reject", sourceNodeId: "approve", targetNodeId: "condition" }]
    );
    mock.edgeModels.get("e-reject")!.properties.isReject = true;
    const { applyStatus } = useFlowStatus({ lf: ref(mock.lf as any), flowStatus: ref(null) });
    // 两端节点都到达过，但引擎退回不经连线，激活集合里没有驳回线
    applyStatus(
      status(
        [
          { nodeId: "condition", status: "completed" },
          { nodeId: "approve", status: "completed" }
        ],
        ["e-submit"]
      )
    );

    expect(mock.edgeModels.get("e-reject")?.style.stroke, "驳回线的红色是设计期标注，不能被路径状态覆盖").toBeUndefined();
    expect(mock.edgeData.find(e => e.id === "e-reject")?.properties._active).toBe(false);
  });
});

describe("终态未经过节点悬停提示抑制", () => {
  const pending = { nodeId: "n1", status: "pending" } as const;

  it("流程已结束（终态）且节点未经过：不提示", () => {
    for (const state of ["APPROVED", "VOIDED", "FAILED", "FORCE_FINISHED"]) {
      expect(shouldShowNodeTooltip(pending, state), `终态 ${state} 的未经过节点不应提示"待处理"`).toBe(false);
    }
  });

  it("流程在途（RUNNING/REJECTED）与草稿（DRAFT）仍提示待处理", () => {
    expect(shouldShowNodeTooltip(pending, "RUNNING")).toBe(true);
    expect(shouldShowNodeTooltip(pending, "REJECTED"), "已退回可重新提交，仍属在途").toBe(true);
    expect(shouldShowNodeTooltip(pending, "DRAFT"), "草稿尚未提交，仍属未结束").toBe(true);
  });

  it("终态下已到达节点（完成/进行中/跳过）提示不受影响", () => {
    expect(shouldShowNodeTooltip({ nodeId: "n1", status: "completed" }, "APPROVED")).toBe(true);
    expect(shouldShowNodeTooltip({ nodeId: "n1", status: "active" }, "VOIDED")).toBe(true);
    expect(shouldShowNodeTooltip({ nodeId: "n1", status: "skipped" }, "APPROVED")).toBe(true);
  });

  it("实例状态缺省（旧后端/demo）不做终态抑制，兼容原行为", () => {
    expect(shouldShowNodeTooltip(pending, undefined)).toBe(true);
    expect(shouldShowNodeTooltip(pending, "")).toBe(true);
  });

  it("无节点状态（未附着流程状态）不提示", () => {
    expect(shouldShowNodeTooltip(undefined, "APPROVED")).toBe(false);
    expect(shouldShowNodeTooltip(null, "RUNNING")).toBe(false);
  });
});

describe("操作人按 userId 去重", () => {
  it("同一人多次操作仅保留最近一条（保存→作废）", () => {
    const ops: NodeOperator[] = [
      { userId: "1", userName: "绉晨", action: "save", operateTime: "2026-10-10 13:48:50" },
      { userId: "1", userName: "绉晨", action: "void", comment: "123", operateTime: "2026-10-10 13:49:09" }
    ];
    const result = dedupeOperatorsByUser(ops);
    expect(result).toHaveLength(1);
    expect(result[0].action).toBe("void");
    expect(result[0].comment).toBe("123");
  });

  it("同名不同 userId 不合并（严格按 ID 匹配）", () => {
    const ops: NodeOperator[] = [
      { userId: "1", userName: "张三" },
      { userId: "2", userName: "张三" }
    ];
    expect(dedupeOperatorsByUser(ops)).toHaveLength(2);
  });

  it("多人多次交错时，顺序 = 每人最后一次操作的时间顺序（供取尾部显示最近2人）", () => {
    const ops: NodeOperator[] = [
      { userId: "A", userName: "甲", action: "save" },
      { userId: "B", userName: "乙", action: "approve" },
      { userId: "A", userName: "甲", action: "submit" },
      { userId: "C", userName: "丙", action: "approve" }
    ];
    const result = dedupeOperatorsByUser(ops);
    expect(result.map(op => op.userId)).toEqual(["B", "A", "C"]);
    expect(result[1].action).toBe("submit");
  });

  it("进行中节点：记录与当前轮待办合并时同人保留待办条目（保存不推进完成度计数）", () => {
    const ops: NodeOperator[] = [
      { userId: "1", userName: "乙", action: "save", comment: "先存草稿" },
      { userId: "2", userName: "丙", action: "approve" },
      { userId: "1", userName: "乙" }
    ];
    const result = dedupeOperatorsByUser(ops);
    expect(result.map(op => op.userId), "顺序 = 每人最后条目位置").toEqual(["2", "1"]);
    expect(result[1].action, "后端把当前轮待办人追加在操作记录之后，去重须保留待办态").toBeUndefined();
    expect(result.filter(op => !!op.action), "仅完成审批的人计入已处理").toHaveLength(1);
  });

  it("空列表与缺省返回空数组", () => {
    expect(dedupeOperatorsByUser(undefined)).toEqual([]);
    expect(dedupeOperatorsByUser(null)).toEqual([]);
    expect(dedupeOperatorsByUser([])).toEqual([]);
  });
});
