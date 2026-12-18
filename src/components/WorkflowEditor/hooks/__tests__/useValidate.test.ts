/**
 * 工作流字段权限的配置期校验测试。
 *
 * 钉住两件容易在重构里悄悄丢掉的事：
 * 1. **数据模型未加载时必须显式说明「校验已跳过」**。原先 dataModel 为空就静默返回空数组，
 *    设计者看到的「无警告」与「校验通过」长得一模一样，而真实原因是模型还没加载完；
 * 2. **派生字段配成只读要单独提示**。派生字段豁免了运行时的越权校验，只读仅禁用控件、
 *    不阻止系统写入联动结果，不提示就会让配置人以为自己的只读设置生效了。
 *
 * 另外把 validateNodeFieldPerm 现有的几条阻断校验各钉一条，防止改动警告逻辑时连带把它们弄丢。
 */
import { describe, expect, it } from "vitest";
import type { ConditionGroup } from "../../../ConditionGroupEditor/types";
import type { DataModel, WorkflowDefinition, WorkflowEdge, WorkflowNode } from "../../types";
import { validateFieldPermWarnings, validatePrevAssigneeWarnings, validateWorkflow } from "../useValidate";

const field = (fieldKey: string, label: string, extra: Partial<DataModel> = {}): DataModel => ({
  id: fieldKey,
  fieldKey,
  label,
  type: "TEXT",
  ...extra
});

/** total 必填、subTotal 派生，两者互不重叠，才能分别验证两条警告 */
const MODEL: DataModel[] = [field("amount", "金额"), field("title", "标题"), field("total", "合计", { required: true }), field("subTotal", "小计", { derived: true })];

/** 只造一个人工节点：pcView/mobileView 必填，缺了会混入无关的阻断错误 */
const manualNode = (properties: Record<string, unknown> = {}): WorkflowNode => ({
  id: "n1",
  type: "manual",
  name: "部门审批",
  x: 0,
  y: 0,
  properties: { pcView: { code: "v_pc" }, mobileView: { code: "v_mobile" }, ...properties }
});

const definition = (nodes: WorkflowNode[]): WorkflowDefinition => ({ id: "wf1", name: "测试流程", version: 1, nodes, edges: [] });

/** 三层嵌套子组：rule.when 本身是第1层，最内层是第4层，超过 MAX_GROUP_DEPTH=3 */
const overDeepGroup: ConditionGroup = {
  logic: "AND",
  groups: [{ logic: "AND", groups: [{ logic: "AND", groups: [{ logic: "AND", items: [{ fieldKey: "title", operator: "eq", value: "x" }] }] }] }]
};

describe("数据模型未加载", () => {
  const empties: [string, DataModel[] | undefined][] = [
    ["undefined", undefined],
    ["空数组", []]
  ];

  it.each(empties)("dataModel 为%s时恰好给出一条模型未加载警告", (_label, dataModel) => {
    //节点上故意配了引用不存在字段的规则：模型已加载时它必然报错，
    //模型未加载时不能悄悄跳过——必须换成一条说明「为什么没校验」的警告
    const node = manualNode({ fieldPerm: { mode: "READONLY", rules: [{ fieldKey: "ghost", perm: "EDITABLE" }] } });
    const warnings = validateFieldPermWarnings(definition([node]), dataModel);
    expect(warnings, "静默返回空数组会让设计者把「没校验」误读成「校验通过」").toHaveLength(1);
    expect(warnings[0]).toContain("数据模型未加载");
  });

  it("validateWorkflow 不把模型未加载当阻断错误，也不做字段权限校验", () => {
    //模型未加载是设计器的加载时序问题，不该让人保存不了流程，故这条只进警告通道
    const node = manualNode({ fieldPerm: { mode: "READONLY", rules: [{ fieldKey: "ghost", perm: "EDITABLE" }] } });
    const errors = validateWorkflow(definition([node]), undefined);
    expect(errors.some(e => e.includes("数据模型未加载"))).toBe(false);
    expect(errors.some(e => e.includes("引用了不存在的字段")), "模型未加载时无从判定字段是否存在，不能凭空报错").toBe(false);
  });
});

describe("validateNodeFieldPerm 的阻断校验（回归钉子）", () => {
  const errorsOf = (fieldPerm: Record<string, unknown> | null) =>
    validateWorkflow(definition([manualNode({ fieldPerm })]), MODEL);

  it("规则引用了不存在的字段", () => {
    const errors = errorsOf({ mode: "READONLY", rules: [{ fieldKey: "ghost", perm: "EDITABLE" }] });
    expect(errors.some(e => e.includes("引用了不存在的字段(ghost)"))).toBe(true);
  });

  it("生效条件自引用目标字段（权限会随自身取值抖动）", () => {
    const errors = errorsOf({
      mode: "READONLY",
      rules: [{ fieldKey: "amount", perm: "EDITABLE", when: { logic: "AND", items: [{ fieldKey: "amount", operator: "gt", value: 1 }] } }]
    });
    expect(errors.some(e => e.includes("权限会随自身取值抖动"))).toBe(true);
  });

  it("算子不适用于字段类型", () => {
    //title 是短文本，白名单里没有「大于」；求值器支持它，但配出来恒不命中
    const errors = errorsOf({
      mode: "READONLY",
      rules: [{ fieldKey: "amount", perm: "EDITABLE", when: { logic: "AND", items: [{ fieldKey: "title", operator: "gt", value: 1 }] } }]
    });
    expect(errors.some(e => e.includes("不适用于"))).toBe(true);
  });

  it("生效条件为空组时恒不命中", () => {
    const errors = errorsOf({ mode: "READONLY", rules: [{ fieldKey: "amount", perm: "EDITABLE", when: { logic: "AND" } }] });
    expect(errors.some(e => e.includes("恒不命中，该规则不会生效"))).toBe(true);
  });

  it("生效条件嵌套超深", () => {
    const errors = errorsOf({ mode: "READONLY", rules: [{ fieldKey: "amount", perm: "EDITABLE", when: overDeepGroup }] });
    expect(errors.some(e => e.includes("嵌套超过"))).toBe(true);
  });

  it("未启用字段权限的节点不产生任何字段权限错误", () => {
    //fieldPerm 为 null 表示节点未启用字段权限、沿用历史「全放开」行为，不能因为模型里有必填/派生字段就报规则缺失
    expect(errorsOf(null).filter(e => e.includes("字段规则"))).toHaveLength(0);
  });
});

describe("validateFieldPermWarnings 的派生字段与必填字段提示", () => {
  const warningsOf = (fieldPerm: Record<string, unknown>) => validateFieldPermWarnings(definition([manualNode({ fieldPerm })]), MODEL);

  it("派生字段只读时提示只读不阻止系统写入", () => {
    const warnings = warningsOf({ mode: "READONLY", rules: [] });
    expect(warnings.some(w => w.includes("派生字段[小计]"))).toBe(true);
  });

  it("派生字段配成可编辑时不提示", () => {
    //配可编辑本来就是无效设置（值由系统算），但它不会误导人以为改动被拦住了，故不占警告名额
    const warnings = warningsOf({ mode: "READONLY", rules: [{ fieldKey: "subTotal", perm: "EDITABLE" }] });
    expect(warnings.filter(w => w.includes("派生字段"))).toHaveLength(0);
  });

  it("必填字段只读时提示可能无人能补填", () => {
    const warnings = warningsOf({ mode: "READONLY", rules: [] });
    expect(warnings.some(w => w.includes("必填字段[合计]"))).toBe(true);
  });

  it("必填字段被规则放开为可编辑时不提示", () => {
    const warnings = warningsOf({ mode: "READONLY", rules: [{ fieldKey: "total", perm: "EDITABLE" }] });
    expect(warnings.filter(w => w.includes("必填字段"))).toHaveLength(0);
  });

  it("模型里没有必填与派生字段时不逐节点扫描", () => {
    const plain = [field("amount", "金额")];
    expect(validateFieldPermWarnings(definition([manualNode({ fieldPerm: { mode: "READONLY" } })]), plain)).toHaveLength(0);
  });
});

/** 子表模型：detail 为整表，qty 必填列、price 普通列 */
const SUB_MODEL: DataModel[] = [
  ...MODEL,
  field("detail", "明细", {
    type: "TEXT",
    subTable: true,
    relation: "ONE_TO_MANY",
    children: [field("qty", "数量", { required: true }), field("price", "单价")]
  })
];

describe("四档权限与角色条件的阻断校验", () => {
  const errorsOf = (fieldPerm: Record<string, unknown>, roleCodes?: ReadonlySet<string> | null) =>
    validateWorkflow(definition([manualNode({ fieldPerm })]), SUB_MODEL, { roleCodes });

  it("四档权限取值均合法", () => {
    ["REQUIRED", "EDITABLE", "READONLY", "HIDDEN"].forEach(perm => {
      const errors = errorsOf({ mode: "READONLY", rules: [{ fieldKey: "amount", perm }] });
      expect(errors.filter(e => e.includes("权限取值非法")), `${perm} 不应被判非法`).toHaveLength(0);
    });
  });

  it("非法权限取值报错", () => {
    const errors = errorsOf({ mode: "READONLY", rules: [{ fieldKey: "amount", perm: "WRITE" }] });
    expect(errors.some(e => e.includes("权限取值非法(WRITE)"))).toBe(true);
  });

  it("子表列用 code$列 寻址，列不存在时报错", () => {
    expect(errorsOf({ mode: "READONLY", rules: [{ fieldKey: "detail$qty", perm: "HIDDEN" }] }).filter(e => e.includes("不存在")).length).toBe(0);
    expect(
      errorsOf({ mode: "READONLY", rules: [{ fieldKey: "detail$ghost", perm: "HIDDEN" }] }).some(e =>
        e.includes("引用了不存在的字段(detail$ghost)")
      )
    ).toBe(true);
  });

  it("非子表整表配置行权限时报错", () => {
    const errors = errorsOf({ mode: "READONLY", rules: [{ fieldKey: "amount", perm: "EDITABLE", rowPerm: { create: true } }] });
    expect(errors.some(e => e.includes("行权限只对子表整表生效"))).toBe(true);
  });

  it("子表整表配置行权限合法", () => {
    const errors = errorsOf({
      mode: "READONLY",
      rules: [{ fieldKey: "detail", perm: "EDITABLE", rowPerm: { create: true, update: false, delete: false } }]
    });
    expect(errors.filter(e => e.includes("行权限")).length).toBe(0);
  });

  it("角色条件未选择角色时报错", () => {
    const errors = errorsOf({
      mode: "READONLY",
      rules: [
        { fieldKey: "amount", perm: "HIDDEN", when: { logic: "AND", roleItems: [{ operator: "in", roleCodes: [] }] } }
      ]
    });
    expect(errors.some(e => e.includes("未选择角色"))).toBe(true);
  });

  it("角色已删除/禁用（不在可用列表）时阻断保存", () => {
    const validRoleCodes = new Set(["r1"]);
    const errors = errorsOf(
      {
        mode: "READONLY",
        rules: [
          {
            fieldKey: "amount",
            perm: "HIDDEN",
            when: { logic: "AND", roleItems: [{ operator: "in", roleCodes: ["r1", "deleted-role"] }] }
          }
        ]
      },
      validRoleCodes
    );
    expect(errors.some(e => e.includes("deleted-role"))).toBe(true);
  });

  it("角色列表未加载（null）时跳过角色有效性校验", () => {
    const errors = errorsOf(
      {
        mode: "READONLY",
        rules: [
          { fieldKey: "amount", perm: "HIDDEN", when: { logic: "AND", roleItems: [{ operator: "in", roleCodes: ["ghost"] }] } }
        ]
      },
      null
    );
    expect(errors.filter(e => e.includes("角色编码")).length).toBe(0);
  });

  it("角色条件算子非法时报错", () => {
    const errors = errorsOf({
      mode: "READONLY",
      rules: [
        { fieldKey: "amount", perm: "HIDDEN", when: { logic: "AND", roleItems: [{ operator: "eq", roleCodes: ["r1"] }] } }
      ]
    });
    expect(errors.some(e => e.includes("角色算子非法(eq)"))).toBe(true);
  });

  it("规则条件与字段条件同口径校验（自引用/空组）", () => {
    const selfRef = errorsOf({
      mode: "READONLY",
      rules: [
        {
          fieldKey: "amount",
          perm: "HIDDEN",
          when: {
            logic: "AND",
            items: [{ fieldKey: "amount", operator: "gt", value: 1 }],
            roleItems: [{ operator: "in", roleCodes: ["r1"] }]
          }
        }
      ]
    });
    expect(selfRef.some(e => e.includes("权限会随自身取值抖动"))).toBe(true);
    const empty = errorsOf({ mode: "READONLY", rules: [{ fieldKey: "amount", perm: "HIDDEN", when: { logic: "AND" } }] });
    expect(empty.some(e => e.includes("恒不命中"))).toBe(true);
  });

  it("开始节点的字段权限同样阻断校验", () => {
    const startNode: WorkflowNode = {
      id: "s1",
      type: "start",
      name: "发起",
      x: 0,
      y: 0,
      properties: { pcView: { code: "v_pc" }, fieldPerm: { mode: "READONLY", rules: [{ fieldKey: "ghost", perm: "EDITABLE" }] } }
    };
    const errors = validateWorkflow(definition([startNode]), SUB_MODEL);
    expect(errors.some(e => e.includes("开始节点[发起]第1条字段规则引用了不存在的字段(ghost)"))).toBe(true);
  });
});

describe("四档权限的角色条件与子表警告", () => {
  const warningsOf = (fieldPerm: Record<string, unknown>) =>
    validateFieldPermWarnings(definition([manualNode({ fieldPerm })]), SUB_MODEL);

  it("必填空被带角色条件的可写规则放宽时不再警告「无人能补填」", () => {
    const warnings = warningsOf({
      mode: "READONLY",
      rules: [
        {
          fieldKey: "total",
          perm: "EDITABLE",
          when: { logic: "AND", roleItems: [{ operator: "in", roleCodes: ["r1"] }] }
        }
      ]
    });
    expect(warnings.filter(w => w.includes("必填字段[合计]"))).toHaveLength(0);
  });

  it("所有规则均隐藏时仍按只读警告", () => {
    const warnings = warningsOf({
      mode: "READONLY",
      rules: [
        { fieldKey: "total", perm: "HIDDEN", when: { logic: "AND", roleItems: [{ operator: "in", roleCodes: ["r1"] }] } }
      ]
    });
    expect(warnings.some(w => w.includes("必填字段[合计]"))).toBe(true);
  });

  it("子表必填列只读/隐藏时提示无人能补填", () => {
    const warnings = warningsOf({ mode: "READONLY", rules: [] });
    expect(warnings.some(w => w.includes("子表必填列[明细.数量]"))).toBe(true);
  });

  it("子表整表可编辑时列继承可写，不误报必填列警告", () => {
    const warnings = warningsOf({ mode: "READONLY", rules: [{ fieldKey: "detail", perm: "EDITABLE" }] });
    expect(warnings.filter(w => w.includes("子表必填列"))).toHaveLength(0);
  });

  it("整表只读但勾选行权限时提示不会生效", () => {
    const warnings = warningsOf({
      mode: "EDITABLE",
      rules: [{ fieldKey: "detail", perm: "READONLY", rowPerm: { create: true, update: true, delete: true } }]
    });
    expect(warnings.some(w => w.includes("行权限仍勾选，实际不会生效"))).toBe(true);
  });

  it("开始节点的字段权限同样产生警告", () => {
    const startNode: WorkflowNode = {
      id: "s1",
      type: "start",
      name: "发起",
      x: 0,
      y: 0,
      properties: { pcView: { code: "v_pc" }, fieldPerm: { mode: "READONLY" } }
    };
    const warnings = validateFieldPermWarnings(definition([startNode]), SUB_MODEL);
    expect(warnings.some(w => w.includes("开始节点[发起]的必填字段[合计]"))).toBe(true);
  });
});

/**
 * 开始节点视图校验的回归钉子：PC视图必填（承载新增/流程编辑表单界面）、移动视图可选。
 * 方向错哪边都不行——PC视图放开会让存量式流程新增时报错被拖到运行期；移动视图误报必填会把「回落PC」的合法配置拦在保存外。
 */
describe("开始节点视图校验", () => {
  const startNode = (properties: Record<string, unknown> = {}): WorkflowNode => ({
    id: "s1",
    type: "start",
    name: "发起",
    x: 0,
    y: 0,
    properties: { ...properties }
  });
  const errorsOf = (properties: Record<string, unknown>) => validateWorkflow(definition([startNode(properties)]));

  it("未配置PC视图时报错", () => {
    expect(errorsOf({}).some(e => e.includes("开始节点[发起]未配置PC视图"))).toBe(true);
  });

  it("仅配PC视图即通过（移动视图可选，为空时移动端回落PC视图）", () => {
    const viewErrors = errorsOf({ pcView: { code: "v_pc" } }).filter(e => e.includes("PC视图") || e.includes("移动视图"));
    expect(viewErrors, "移动视图不配是合法配置（移动端回落PC视图），误报必填会拦下合法保存").toHaveLength(0);
  });

  it("旧格式视图ID字符串视为已配置，空白字符串视为未配置", () => {
    expect(errorsOf({ pcView: "1234567890" }).filter(e => e.includes("PC视图"))).toHaveLength(0);
    expect(errorsOf({ pcView: "  " }).some(e => e.includes("未配置PC视图"))).toBe(true);
  });
});

/** 子流程节点校验的回归钉子：子流程/执行方式/固定人员发起人三项缺一都应在保存与发布前报出 */
describe("子流程节点校验", () => {
  const subNode = (properties: Record<string, unknown> = {}): WorkflowNode => ({
    id: "sp1",
    type: "subprocess",
    name: "子流程",
    x: 0,
    y: 0,
    properties: { definitionId: "wf-child", mode: "sync", initiatorType: "parentInitiator", ...properties }
  });
  const errorsOf = (properties: Record<string, unknown>) => validateWorkflow(definition([subNode(properties)]));

  it("未选择子流程时报错", () => {
    expect(errorsOf({ definitionId: "" }).some(e => e.includes("未选择关联的子流程"))).toBe(true);
  });

  it("执行方式取值非法时报错", () => {
    expect(errorsOf({ mode: "later" }).some(e => e.includes("执行方式取值非法"))).toBe(true);
  });

  it("固定人员发起人未选人时报错", () => {
    expect(errorsOf({ initiatorType: "fixed", initiatorAccount: "" }).some(e => e.includes("未选择具体人员"))).toBe(true);
  });

  it("配置齐全时不产生子流程相关错误", () => {
    expect(errorsOf({ initiatorType: "fixed", initiatorAccount: "u1" }).filter(e => e.includes("子流程节点"))).toHaveLength(0);
  });
});

/**
 * 「由上一节点指定人员」预警的回归钉子：判断标准是「prev 节点是否存在提交探测到不了的入边方向」——
 * 上游是聚合/等待事件/子流程等不可预测节点时必警示（沿该路径到达不弹窗，只能按「未匹配到人员」策略处理），
 * 而上游为人工/开始节点、或条件/并行等可穿透节点能追溯到触发点时不应误报。
 */
describe("validatePrevAssigneeWarnings 的不可预测上游提示", () => {
  const wfNode = (id: string, type: WorkflowNode["type"], properties: Record<string, unknown> = {}): WorkflowNode => ({
    id,
    type,
    name: id,
    x: 0,
    y: 0,
    properties
  });
  const edge = (sourceNodeId: string, targetNodeId: string): WorkflowEdge => ({
    id: `${sourceNodeId}->${targetNodeId}`,
    sourceNodeId,
    targetNodeId
  });
  const warningsOf = (nodes: WorkflowNode[], edges: WorkflowEdge[]) =>
    validatePrevAssigneeWarnings({ id: "wf1", name: "t", version: 1, nodes, edges });
  const prev = (id: string) => wfNode(id, "manual", { assigneeType: "prev" });

  it("上游为开始/人工节点（探测触发点）时提交探测可直达，不提示", () => {
    //发起探测从开始节点出边出发、提交探测从人工节点出发，两者都能一步走到本节点
    expect(warningsOf([wfNode("s", "start"), prev("n")], [edge("s", "n")])).toHaveLength(0);
    expect(warningsOf([wfNode("m", "manual", { assigneeType: "level" }), prev("n")], [edge("m", "n")])).toHaveLength(0);
  });

  it.each(["merge", "waitEvent", "subprocess"])("上游为%s时提示可能无法预先指定", type => {
    //探测推进在这些节点处停止；沿该方向到达时不会弹窗，只能按「未匹配到人员」策略处理
    const warnings = warningsOf(
      [wfNode("m", "manual", { assigneeType: "level" }), wfNode("x", type as WorkflowNode["type"]), prev("n")],
      [edge("m", "x"), edge("x", "n")]
    );
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("不可预测的入边路径");
  });

  it("中间隔着条件/并行等可穿透节点时，能追溯到触发点则不提示", () => {
    //人工/开始节点的探测会穿过条件/并行节点继续推进，本节点在可预测路径上
    const warnings = warningsOf([wfNode("s", "start"), wfNode("c", "condition"), prev("n")], [edge("s", "c"), edge("c", "n")]);
    expect(warnings).toHaveLength(0);
  });

  it("可穿透节点的上游被停止类型截断时提示", () => {
    //条件节点本身不拦探测，但其上游是聚合——探测到聚合就停了，追溯不到触发点
    const warnings = warningsOf(
      [wfNode("s", "start"), wfNode("m", "manual", { assigneeType: "level" }), wfNode("mg", "merge"), wfNode("c", "condition"), prev("n")],
      [edge("s", "m"), edge("m", "mg"), edge("mg", "c"), edge("c", "n")]
    );
    expect(warnings).toHaveLength(1);
  });

  it("无 prev 人工节点时不逐节点扫描", () => {
    const nodes = [wfNode("s", "start"), wfNode("m", "manual", { assigneeType: "custom" })];
    expect(warningsOf(nodes, [edge("s", "m")])).toHaveLength(0);
  });
});

/**
 * 驳回线端点校验的回归钉子：引擎的退回目标只可能是人工节点
 * （开始节点禁止入边、条件路由不承载待办），设计器必须与引擎口径一致，
 * 否则会存下一条永不生效、退回时必报错的驳回线。
 */
describe("驳回线端点校验", () => {
  const wfNode = (id: string, type: WorkflowNode["type"], name: string, properties: Record<string, unknown> = {}): WorkflowNode => ({
    id,
    type,
    name,
    x: 0,
    y: 0,
    properties
  });
  const edge = (sourceNodeId: string, targetNodeId: string, isReject = false): WorkflowEdge => ({
    id: `${sourceNodeId}->${targetNodeId}:${isReject ? "reject" : "normal"}`,
    sourceNodeId,
    targetNodeId,
    isReject
  });
  const errorsOf = (nodes: WorkflowNode[], edges: WorkflowEdge[]) => validateWorkflow({ id: "wf1", name: "t", version: 1, nodes, edges });
  const nodes4 = () => [
    wfNode("s", "start", "开始"),
    wfNode("c", "condition", "条件路由"),
    wfNode("a", "manual", "组长审批", { pcView: { code: "v_pc" } }),
    wfNode("m", "manual", "主管审批", { pcView: { code: "v_pc" }, rejectStrategies: ["specified"] }),
    wfNode("e", "end", "归档")
  ];

  it("驳回线连到条件路由被拦截", () => {
    const errors = errorsOf(nodes4(), [edge("s", "c"), edge("c", "m"), edge("m", "e"), edge("m", "c", true)]);
    expect(errors.some(e => e.includes("驳回线只能连接到人工审批节点"))).toBe(true);
  });

  it("条件路由连出的驳回线被拦截", () => {
    const errors = errorsOf(nodes4(), [edge("s", "c"), edge("c", "m"), edge("m", "e"), edge("c", "a", true)]);
    expect(errors.some(e => e.includes("不是人工审批节点，连出的连线不能被设置为驳回线"))).toBe(true);
  });

  it("人工节点之间的驳回线不报端点错误", () => {
    const errors = errorsOf(nodes4(), [edge("s", "c"), edge("c", "m"), edge("m", "a", true), edge("a", "e")]);
    expect(errors.filter(e => e.includes("驳回线"))).toHaveLength(0);
  });
});

/**
 * 驳回策略多选的一致性钉子：策略与驳回线必须互相印证，超时自动驳回必须保证唯一目标
 * （超时无人选择，多候选在运行时会直接报错）。
 */
describe("驳回策略多选校验", () => {
  const mNode = (id: string, name: string, properties: Record<string, unknown> = {}): WorkflowNode => ({
    id,
    type: "manual",
    name,
    x: 0,
    y: 0,
    properties: { pcView: { code: "v_pc" }, mobileView: { code: "v_mobile" }, ...properties }
  });
  const plainNode = (id: string, type: WorkflowNode["type"], name: string): WorkflowNode => ({ id, type, name, x: 0, y: 0, properties: {} });
  const link = (sourceNodeId: string, targetNodeId: string, isReject = false): WorkflowEdge => ({
    id: `${sourceNodeId}->${targetNodeId}:${isReject ? "reject" : "normal"}`,
    sourceNodeId,
    targetNodeId,
    isReject
  });
  /** 基础链路：开始 → 组长 → 主管（被测节点）→ 归档 */
  const nodesOf = (managerProps: Record<string, unknown>) => [
    plainNode("s", "start", "开始"),
    mNode("a", "组长审批"),
    mNode("m", "主管审批", managerProps),
    plainNode("e", "end", "归档")
  ];
  const edgesOf = () => [link("s", "a"), link("a", "m"), link("m", "e")];
  const errorsOf = (nodes: WorkflowNode[], edges: WorkflowEdge[]) =>
    validateWorkflow({ id: "wf1", name: "驳回策略流程", version: 1, nodes, edges });
  const rejectErrors = (errors: string[]) => errors.filter(e => e.includes("驳回"));

  it("有驳回线但策略不含指定节点：驳回线不会生效", () => {
    const errors = errorsOf(nodesOf({ permissions: ["reject"], rejectStrategies: ["prev"] }), [...edgesOf(), link("m", "a", true)]);
    expect(errors.some(e => e.includes("驳回线不会生效"))).toBe(true);
  });

  it("未配置策略按上一节点处理：有驳回线仍提示未生效", () => {
    const errors = errorsOf(nodesOf({ permissions: ["reject"] }), [...edgesOf(), link("m", "a", true)]);
    expect(errors.some(e => e.includes("驳回线不会生效"))).toBe(true);
  });

  it("策略含指定节点但未画驳回线：提示补线", () => {
    const errors = errorsOf(nodesOf({ permissions: ["reject"], rejectStrategies: ["specified"] }), edgesOf());
    expect(errors.some(e => e.includes("未绘制驳回线"))).toBe(true);
  });

  it("勾选退回权限但一个策略都没选：阻断发布", () => {
    const errors = errorsOf(nodesOf({ permissions: ["reject"], rejectStrategies: [] }), edgesOf());
    expect(errors.some(e => e.includes("请至少选择一种驳回策略"))).toBe(true);
  });

  it("上一节点+发起人+指定节点组合且驳回线有效：不报驳回错误", () => {
    const errors = errorsOf(
      nodesOf({ permissions: ["reject"], rejectStrategies: ["prev", "initiator", "specified"] }),
      [...edgesOf(), link("m", "a", true)]
    );
    expect(rejectErrors(errors)).toHaveLength(0);
  });

  describe("超时自动驳回要求唯一目标", () => {
    const timeout = { hours: 24, action: "auto_reject" };

    it("仅上一节点：放行", () => {
      const errors = errorsOf(nodesOf({ timeout, permissions: ["reject"], rejectStrategies: ["prev"] }), edgesOf());
      expect(errors.some(e => e.includes("退回目标必须唯一"))).toBe(false);
    });

    it("仅发起人：放行", () => {
      const errors = errorsOf(nodesOf({ timeout, permissions: ["reject"], rejectStrategies: ["initiator"] }), edgesOf());
      expect(errors.some(e => e.includes("退回目标必须唯一"))).toBe(false);
    });

    it("仅指定节点且恰好一条驳回线：放行", () => {
      const errors = errorsOf(
        nodesOf({ timeout, permissions: ["reject"], rejectStrategies: ["specified"] }),
        [...edgesOf(), link("m", "a", true)]
      );
      expect(errors.some(e => e.includes("退回目标必须唯一"))).toBe(false);
    });

    it("指定节点连出两条驳回线：阻断", () => {
      const nodes = [...nodesOf({ timeout, permissions: ["reject"], rejectStrategies: ["specified"] }), mNode("b", "财务审批")];
      const errors = errorsOf(nodes, [...edgesOf(), link("m", "a", true), link("m", "b", true)]);
      expect(errors.some(e => e.includes("退回目标必须唯一"))).toBe(true);
    });

    it("上一节点+发起人组合：阻断", () => {
      const errors = errorsOf(nodesOf({ timeout, permissions: ["reject"], rejectStrategies: ["prev", "initiator"] }), edgesOf());
      expect(errors.some(e => e.includes("退回目标必须唯一"))).toBe(true);
    });

    it("上一节点+指定节点组合：阻断", () => {
      const errors = errorsOf(
        nodesOf({ timeout, permissions: ["reject"], rejectStrategies: ["prev", "specified"] }),
        [...edgesOf(), link("m", "a", true)]
      );
      expect(errors.some(e => e.includes("退回目标必须唯一"))).toBe(true);
    });

    it("超时动作为仅提醒：多策略组合不报唯一目标错误", () => {
      const errors = errorsOf(
        nodesOf({ timeout: { hours: 24, action: "notify" }, permissions: ["reject"], rejectStrategies: ["prev", "initiator"] }),
        edgesOf()
      );
      expect(errors.some(e => e.includes("退回目标必须唯一"))).toBe(false);
    });
  });
});
