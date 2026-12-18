import type { DataModel, WorkflowDefinition, WorkflowEdge, WorkflowNode } from "../types";
import { isSystemFieldKey } from "../types";
import type { ConditionFieldOption, ConditionGroup, FieldPermConfig, FieldPermRule } from "../../ConditionGroupEditor/types";
import { COLUMN_KEY_SEPARATOR, MAX_GROUP_DEPTH, isWritable } from "../../ConditionGroupEditor/evaluate";
import { fieldTypeLabel, isOperatorAllowed, operatorMeta } from "../../ConditionGroupEditor/operators";

/** 字段权限合法取值（与后端 FlowNodeProps 枚举逐字一致） */
const FIELD_PERM_VALUES = new Set(["REQUIRED", "EDITABLE", "READONLY", "HIDDEN"]);

/** 条件组内角色条件的合法算子（与后端 FieldPermEvaluator 逐字一致） */
const ROLE_CONDITION_OPERATORS = new Set(["in", "notIn", "includesAll"]);

/** 视图绑定是否有效（新格式 {code, version} / 旧格式 视图ID字符串） */
const isValidView = (v: unknown) => !!v && (typeof v === "string" ? !!String(v).trim() : !!(v as { code?: string }).code);

/**
 * 校验可用的组织业务键集合（工作流内角色/岗位/部门按编码、人员按账号引用）。
 *
 * 各维度为 null/undefined 表示该维度数据未加载成功，跳过有效性校验（仅做形态校验），
 * 避免把未知数据当成无效引用而阻断保存。
 */
export interface OrgRefSets {
  /** 可用角色编码集合 */
  roleCodes?: ReadonlySet<string> | null;
  /** 可用岗位编码集合 */
  postCodes?: ReadonlySet<string> | null;
  /** 可用部门编码集合 */
  deptCodes?: ReadonlySet<string> | null;
  /** 可用人员账号集合（账号忽略大小写，集合内应为大写） */
  accounts?: ReadonlySet<string> | null;
}

/**
 * 校验工作流定义
 * @param dataModel 数据模型字段列表，用于字段权限校验；未提供时跳过该项校验
 * @param orgRefs 组织业务键集合（角色/岗位/部门编码、人员账号），用于引用有效性校验；
 *                未加载的维度跳过该项
 * @returns 错误信息数组，空数组表示校验通过
 */
export const validateWorkflow = (
  data: WorkflowDefinition,
  dataModel?: DataModel[],
  orgRefs?: OrgRefSets | null
): string[] => {
  const errors: string[] = [];
  const { nodes, edges } = data;

  if (!nodes || nodes.length === 0) {
    errors.push("流程中没有任何节点");
    return errors;
  }

  // 1. 开始节点校验
  const startNodes = nodes.filter(n => n.type === "start");
  if (startNodes.length === 0) {
    errors.push("缺少开始节点");
  } else if (startNodes.length > 1) {
    errors.push(`存在 ${startNodes.length} 个开始节点，只能有1个`);
  }

  // 2. 结束节点校验
  const endNodes = nodes.filter(n => n.type === "end");
  if (endNodes.length === 0) {
    errors.push("缺少归档节点");
  }

  // 3. 开始节点不能有入边
  startNodes.forEach(node => {
    const hasIncoming = edges.some(e => e.targetNodeId === node.id);
    if (hasIncoming) {
      errors.push(`开始节点[${node.name}]不能有入边`);
    }
  });

  // 4. 结束节点不能有出边
  endNodes.forEach(node => {
    const hasOutgoing = edges.some(e => e.sourceNodeId === node.id);
    if (hasOutgoing) {
      errors.push(`归档节点[${node.name}]不能有出边`);
    }
  });

  // 4.5 作废节点校验：不能有出边，必须有入边
  const voidNodes = nodes.filter(n => n.type === "void");
  voidNodes.forEach(node => {
    const hasOutgoing = edges.some(e => e.sourceNodeId === node.id);
    if (hasOutgoing) {
      errors.push(`作废节点[${node.name}]不能有出边`);
    }
    const hasIncoming = edges.some(e => e.targetNodeId === node.id);
    if (!hasIncoming) {
      errors.push(`作废节点[${node.name}]必须有入边`);
    }
  });

  // 5. 开始节点必须有出边
  startNodes.forEach(node => {
    const hasOutgoing = edges.some(e => e.sourceNodeId === node.id);
    if (!hasOutgoing) {
      errors.push(`开始节点[${node.name}]必须有出边`);
    }
  });

  // 6. 结束节点必须有入边
  endNodes.forEach(node => {
    const hasIncoming = edges.some(e => e.targetNodeId === node.id);
    if (!hasIncoming) {
      errors.push(`归档节点[${node.name}]必须有入边`);
    }
  });

  // 7. 非开始/结束/作废/备注节点必须有入边和出边
  nodes
    .filter(n => n.type !== "start" && n.type !== "end" && n.type !== "void" && n.type !== "annotation")
    .forEach(node => {
      const hasIncoming = edges.some(e => e.targetNodeId === node.id);
      const hasOutgoing = edges.some(e => e.sourceNodeId === node.id);
      if (!hasIncoming && !hasOutgoing) {
        errors.push(`节点[${node.name}]是孤立节点，没有连线`);
      } else if (!hasIncoming) {
        errors.push(`节点[${node.name}]缺少入边`);
      } else if (!hasOutgoing) {
        errors.push(`节点[${node.name}]缺少出边`);
      }
    });

  // 8. 边的节点引用有效性
  const nodeIds = new Set(nodes.map(n => n.id));
  edges.forEach(edge => {
    if (!nodeIds.has(edge.sourceNodeId)) {
      errors.push(`存在无效的连线：源节点不存在`);
    }
    if (!nodeIds.has(edge.targetNodeId)) {
      errors.push(`存在无效的连线：目标节点不存在`);
    }
  });

  // 8.5 禁止节点自连
  edges.forEach(edge => {
    if (edge.sourceNodeId === edge.targetNodeId) {
      const node = nodes.find(n => n.id === edge.sourceNodeId);
      errors.push(`节点[${node?.name || edge.sourceNodeId}]存在自连接，不允许节点连接自身`);
    }
  });

  // 8.6 两节点间同类型连线不能重复（普通连线/驳回线各自最多1条）
  const edgePairMap = new Map<string, number>();
  edges.forEach(edge => {
    if (edge.sourceNodeId === edge.targetNodeId) return; // 自连已由 8.5 检测
    const type = edge.isReject ? "reject" : "normal";
    const key = `${edge.sourceNodeId}->${edge.targetNodeId}:${type}`;
    edgePairMap.set(key, (edgePairMap.get(key) || 0) + 1);
  });
  edgePairMap.forEach((count, key) => {
    if (count > 1) {
      const [pair, type] = key.split(":");
      const [sourceId, targetId] = pair.split("->");
      const source = nodes.find(n => n.id === sourceId);
      const target = nodes.find(n => n.id === targetId);
      const typeLabel = type === "reject" ? "驳回线" : "连线";
      errors.push(
        `节点[${source?.name || sourceId}]到节点[${target?.name || targetId}]之间存在${count}条${typeLabel}，同类型连线只能有1条`
      );
    }
  });

  // 9. 从开始节点的可达性检查
  if (startNodes.length === 1) {
    const reachable = getReachableNodes(startNodes[0].id, edges);
    const unreachableNodes = nodes.filter(n => n.id !== startNodes[0].id && !reachable.has(n.id));
    if (unreachableNodes.length > 0) {
      const names = unreachableNodes.map(n => n.name).join("、");
      errors.push(`以下节点从开始节点不可达：${names}`);
    }
  }

  // 10. 并行路由度数校验：只允许1条入边（纯 fork 语义）
  const parallelNodes = nodes.filter(n => n.type === "parallel");
  parallelNodes.forEach(node => {
    const incomingCount = edges.filter(e => e.targetNodeId === node.id).length;
    if (incomingCount > 1) {
      errors.push(`并行路由[${node.name}]只能有1条入边，当前有${incomingCount}条，如需先汇聚请使用聚合路由`);
    }
  });

  // 11. 聚合路由度数校验：只允许1条出边（纯 join 语义）
  const mergeNodes = nodes.filter(n => n.type === "merge");
  mergeNodes.forEach(node => {
    const outgoingCount = edges.filter(e => e.sourceNodeId === node.id).length;
    if (outgoingCount > 1) {
      errors.push(`聚合路由[${node.name}]只能有1条出边，当前有${outgoingCount}条，如需分叉请接并行路由或条件路由`);
    }
  });

  // 12. 驳回校验：人工节点驳回策略与驳回线的一致性
  const manualNodes = nodes.filter(n => n.type === "manual");
  manualNodes.forEach(node => {
    const outgoingRejectEdges = edges.filter(e => e.sourceNodeId === node.id && e.isReject);
    // 驳回策略为多选（与后端 FlowNodeProps.Manual.rejectStrategies 同口径），缺省按 prev 处理
    const rejectStrategies: string[] = Array.isArray(node.properties?.rejectStrategies)
      ? node.properties.rejectStrategies
      : ["prev"];
    const permissions: string[] = node.properties?.permissions || [];
    // 12a. 勾选了退回权限但一个策略都没选
    if (permissions.includes("reject") && rejectStrategies.length === 0) {
      errors.push(`人工节点[${node.name}]请至少选择一种驳回策略`);
    }
    // 12b. 有驳回线但策略不含“指定节点”，驳回线不会生效
    if (outgoingRejectEdges.length > 0 && !rejectStrategies.includes("specified")) {
      errors.push(`人工节点[${node.name}]有驳回线但驳回策略未勾选“指定节点”，驳回线不会生效`);
    }
    // 12c. 策略含“指定节点”且勾选了退回权限，但没有驳回线
    if (rejectStrategies.includes("specified") && permissions.includes("reject") && outgoingRejectEdges.length === 0) {
      errors.push(`人工节点[${node.name}]驳回策略含“指定节点”，但未绘制驳回线，请从该节点连出一条驳回线`);
    }
    // 12d. 超时动作为自动驳回时退回目标必须唯一（超时无人选择目标，多候选会在运行时直接报错）：
    // 只允许「上一节点」「发起人」二选一，或仅「指定节点」且恰好一条驳回线
    const timeoutAction = node.properties?.timeout?.action;
    if (timeoutAction === "auto_reject" && permissions.includes("reject") && rejectStrategies.length > 0) {
      const uniqueTarget =
        rejectStrategies.length === 1 &&
        (rejectStrategies[0] === "prev" ||
          rejectStrategies[0] === "initiator" ||
          (rejectStrategies[0] === "specified" && outgoingRejectEdges.length === 1));
      if (!uniqueTarget) {
        errors.push(
          `人工节点[${node.name}]超时操作为自动驳回：退回目标必须唯一，请只选择“上一节点”或“发起人”，或只勾选“指定节点”并恰好连一条驳回线`
        );
      }
    }
  });

  // 12e. 驳回线端点校验：仅允许人工审批节点之间，开始节点连出的线、连接到作废节点/结束节点的线不能被设置为驳回线
  edges.forEach(edge => {
    if (!edge.isReject) return;
    const source = nodes.find(n => n.id === edge.sourceNodeId);
    if (source?.type === "start") {
      errors.push(`开始节点[${source.name}]连出的连线不能被设置为驳回线`);
    } else if (source && source.type !== "manual") {
      errors.push(`节点[${source.name}]不是人工审批节点，连出的连线不能被设置为驳回线`);
    }
    const target = nodes.find(n => n.id === edge.targetNodeId);
    if (target?.type === "void") {
      errors.push(`连接到作废节点[${target.name}]的连线不能被设置为驳回线`);
    } else if (target?.type === "end") {
      errors.push(`连接到归档节点[${target.name}]的连线不能被设置为驳回线`);
    } else if (target && target.type !== "manual") {
      errors.push(`驳回线只能连接到人工审批节点，节点[${target.name}]不能作为驳回目标`);
    }
  });

  // 13. 条件路由节点校验：悬空引用检查、分支覆盖度检查
  const conditionNodes = nodes.filter(n => n.type === "condition");
  conditionNodes.forEach(node => {
    const conditions: { id: string; label: string; expression: string; edgeId: string }[] = node.properties?.conditions || [];
    const defaultEdgeId: string | undefined = node.properties?.defaultEdgeId;
    const edgeIds = new Set(edges.map(e => e.id));

    // 13a. 条件分支引用的出边必须存在（悬空引用检查）
    conditions.forEach((cond, idx) => {
      if (cond.edgeId && !edgeIds.has(cond.edgeId)) {
        errors.push(`条件路由[${node.name}]的第${idx + 1}个条件分支引用了不存在的连线(${cond.edgeId})，请重新选择分支`);
      }
      if (!cond.edgeId) {
        errors.push(`条件路由[${node.name}]的第${idx + 1}个条件分支未选择目标连线`);
      }
    });

    // 13b. 默认分支引用的出边必须存在
    if (defaultEdgeId && !edgeIds.has(defaultEdgeId)) {
      errors.push(`条件路由[${node.name}]的默认分支引用了不存在的连线(${defaultEdgeId})，请重新选择`);
    }

    // 13c. 条件节点的出边必须被某个条件分支或默认分支覆盖
    const outgoingEdges = edges.filter(e => e.sourceNodeId === node.id);
    const coveredEdgeIds = new Set([...conditions.map(c => c.edgeId).filter(Boolean), ...(defaultEdgeId ? [defaultEdgeId] : [])]);
    outgoingEdges.forEach(edge => {
      if (!coveredEdgeIds.has(edge.id)) {
        errors.push(`条件路由[${node.name}]的出边[${edge.id}]未被任何条件分支或默认分支覆盖`);
      }
    });

    // 13d. 条件分支不能指向同一条边（互斥性检查）
    const edgeUsage = conditions.filter(c => c.edgeId).map(c => c.edgeId);
    const duplicates = edgeUsage.filter((id, idx) => edgeUsage.indexOf(id) !== idx);
    if (duplicates.length > 0) {
      errors.push(`条件路由[${node.name}]有多个条件分支指向同一条连线，条件应互斥`);
    }

    // 13e. 条件节点至少有2条出边
    if (outgoingEdges.length < 2) {
      errors.push(`条件路由[${node.name}]至少需要2条出边，当前只有${outgoingEdges.length}条`);
    }
  });

  // 14. 人工节点操作权限逻辑校验
  manualNodes.forEach(node => {
    const permissions: string[] = node.properties?.permissions || [];
    const approvalMode = node.properties?.approvalMode || "and";
    // 加签权限仅在审批方式为会签时生效
    if (permissions.includes("addSign") && approvalMode !== "and") {
      errors.push(`人工节点[${node.name}]勾选了“加签”权限，但审批方式不是会签，加签权限无效`);
    }
    // 作废权限与作废节点连接一致性校验
    const hasVoidEdge = edges.some(e => {
      if (e.sourceNodeId !== node.id) return false;
      const target = nodes.find(n => n.id === e.targetNodeId);
      return target?.type === "void";
    });
    if (permissions.includes("void") && !hasVoidEdge) {
      errors.push(`人工节点[${node.name}]勾选了“作废”权限，但未连接作废节点，作废权限无效`);
    }
    if (!permissions.includes("void") && hasVoidEdge) {
      errors.push(`人工节点[${node.name}]已连接作废节点，但未勾选“作废”权限，作废节点不会生效`);
    }
  });

  // 15. 等待事件节点校验：事件名称不可为空
  const waitEventNodes = nodes.filter(n => n.type === "waitEvent");
  waitEventNodes.forEach(node => {
    const eventName = node.properties?.eventName;
    if (!eventName || !String(eventName).trim()) {
      errors.push(`等待事件节点[${node.name}]未配置事件名称，事件名称不可为空`);
    }
  });

  // 15.5 子流程节点校验：必须选择子流程、执行方式合法、固定人员发起人必须选人
  const subprocessNodes = nodes.filter(n => n.type === "subprocess");
  subprocessNodes.forEach(node => {
    const nodeProps = node.properties || {};
    if (!nodeProps.definitionId || !String(nodeProps.definitionId).trim()) {
      errors.push(`子流程节点[${node.name}]未选择关联的子流程`);
    }
    const mode = nodeProps.mode ?? "sync";
    if (mode !== "sync" && mode !== "async") {
      errors.push(`子流程节点[${node.name}]的执行方式取值非法(${mode})`);
    }
    const initiatorType = nodeProps.initiatorType ?? "parentInitiator";
    if (!["parentInitiator", "prevOperator", "fixed"].includes(initiatorType)) {
      errors.push(`子流程节点[${node.name}]的发起人取值非法(${initiatorType})`);
    }
    if (initiatorType === "fixed") {
      const initiatorAccount = String(nodeProps.initiatorAccount || "").trim();
      if (!initiatorAccount) {
        errors.push(`子流程节点[${node.name}]发起人为“固定人员”，但未选择具体人员`);
      } else if (orgRefs?.accounts && !orgRefs.accounts.has(initiatorAccount.toUpperCase())) {
        errors.push(`子流程节点[${node.name}]的固定发起人账号(${initiatorAccount})在当前环境不存在，请重新选择`);
      }
    }
  });

  // 15.6 组织引用校验：人工节点自定义审批人、抄送节点抄送人、上一节点指定人员范围
  // 工作流只存业务键（角色/岗位/部门编码、人员账号）：形态非法或当前环境不存在直接阻断保存，
  // 旧版框架包写入的组织ID会在这里被判为不可用引用
  const orgDimensions: { prop: string; label: string; valid?: ReadonlySet<string> | null; upper?: boolean }[] = [
    { prop: "roleCodes", label: "角色", valid: orgRefs?.roleCodes },
    { prop: "postCodes", label: "岗位", valid: orgRefs?.postCodes },
    { prop: "deptCodes", label: "部门", valid: orgRefs?.deptCodes },
    { prop: "accounts", label: "人员账号", valid: orgRefs?.accounts, upper: true }
  ];
  const validateOrgRefGroup = (config: Record<string, unknown> | null | undefined, label: string) => {
    if (!config) return;
    for (const dim of orgDimensions) {
      const raw = config[dim.prop];
      if (raw === undefined || raw === null) continue;
      if (!Array.isArray(raw)) {
        errors.push(`${label}的${dim.label}引用格式非法，应为编码/账号数组，请重新配置`);
        continue;
      }
      const values = raw.map(v => String(v ?? "").trim());
      if (values.some(v => !v)) {
        errors.push(`${label}的${dim.label}引用包含空值，请重新选择`);
        continue;
      }
      if (dim.valid) {
        const validSet = dim.valid;
        const invalid = values.filter(v => !validSet.has(dim.upper ? v.toUpperCase() : v));
        if (invalid.length > 0) {
          errors.push(`${label}引用了当前环境不存在的${dim.label}(${invalid.join("、")})，请重新选择`);
        }
      }
    }
  };
  manualNodes.forEach(node => {
    validateOrgRefGroup(node.properties?.customAssignees, `人工节点[${node.name}]的自定义审批人`);
    validateOrgRefGroup(node.properties?.prevAssigneeScope, `人工节点[${node.name}]的上一节点指定人员范围`);
  });
  nodes
    .filter(n => n.type === "cc")
    .forEach(node => validateOrgRefGroup(node.properties?.customRecipients, `抄送节点[${node.name}]的抄送人`));

  // 16. 人工节点视图校验：PC视图和移动视图均为必填（新格式 {code, version} / 旧格式 视图ID字符串）
  manualNodes.forEach(node => {
    if (!isValidView(node.properties?.pcView)) {
      errors.push(`人工节点[${node.name}]未配置PC视图，PC视图为必填项`);
    }
    if (!isValidView(node.properties?.mobileView)) {
      errors.push(`人工节点[${node.name}]未配置移动视图，移动视图为必填项`);
    }
    // 审批人来源为“模型字段”时，必须选择具体的模型字段
    const assigneeType = node.properties?.assigneeType;
    const modelFieldId = node.properties?.modelFieldId;
    if (assigneeType === "model" && (!modelFieldId || !String(modelFieldId).trim())) {
      errors.push(`人工节点[${node.name}]审批人来源为“模型字段”，但未选择具体的模型字段`);
    }
    // 逐级审批：仅“上级”来源可用，目标等级必须为大于 0 的整数
    if (node.properties?.levelAscend) {
      const threshold = node.properties?.levelAscendThreshold;
      if (assigneeType !== "level") {
        errors.push(`人工节点[${node.name}]开启了“逐级审批”，但审批人来源不是“上级”`);
      } else if (!Number.isInteger(threshold) || threshold < 1) {
        errors.push(`人工节点[${node.name}]开启了“逐级审批”，但目标等级不是大于 0 的整数`);
      }
    }
  });

  // 16.1 开始节点视图校验：PC视图必填（承载新增/流程编辑表单界面）；移动视图可选（为空时移动端回落PC视图）
  startNodes.forEach(node => {
    if (!isValidView(node.properties?.pcView)) {
      errors.push(`开始节点[${node.name}]未配置PC视图，PC视图为必填项`);
    }
  });

  // 17. 字段权限校验（人工节点 + 开始节点；未启用 fieldPerm 的节点保持历史「全部可编辑」行为，无需校验）
  if (dataModel && dataModel.length > 0) {
    nodes
      .filter(n => n.type === "manual" || n.type === "start")
      .forEach(node => validateNodeFieldPerm(node, dataModel, orgRefs?.roleCodes, errors));
  }

  return errors;
};

/**
 * 字段权限的非阻断警告：必填/派生字段在本节点只读或隐藏、子表行权限在整表只读时无效。
 *
 * 与 validateWorkflow 分开返回，是因为「必填 + 只读」在字段已由前序节点或发起人填好时是完全合法的配置，
 * 阻断保存会误伤；这里只在工具栏校验与流程发布时提示，由设计者自行判断。
 */
export const validateFieldPermWarnings = (data: WorkflowDefinition, dataModel?: DataModel[]): string[] => {
  const warnings: string[] = [];
  if (!dataModel || dataModel.length === 0) {
    //模型未加载时字段权限的阻断校验（悬空引用/算子不适用/自引用抖动）与本函数的警告会一并被跳过，
    //不显式说明就会让设计者把「没校验」误读成「校验通过」
    warnings.push("数据模型未加载，字段权限相关校验已跳过，请重新打开流程设计器后再校验");
    return warnings;
  }

  data.nodes
    .filter(n => n.type === "manual" || n.type === "start")
    .forEach(node => {
      const perm: FieldPermConfig | undefined = node.properties?.fieldPerm;
      if (!perm) return;
      const rules = perm.rules ?? [];
      const nodeLabel = node.type === "start" ? "开始节点" : "人工节点";

      /**
       * 静态判定：条件规则能否命中取决于运行时数据，存在可写规则即视为可能可写；无规则时继承上层结果。
       * 角色条件与字段条件一样隐含在规则 when 里，静态阶段不做区分。
       */
      const ruleWritable = (key: string, inherited: boolean) => {
        if (rules.some(r => r.fieldKey === key && isWritable(r.perm))) return true;
        if (rules.some(r => r.fieldKey === key && !isWritable(r.perm))) return false;
        return inherited;
      };
      const tableWritable = (tableKey: string) => ruleWritable(tableKey, perm.mode === "EDITABLE");
      const columnWritable = (tableKey: string, columnKey: string) =>
        ruleWritable(`${tableKey}${COLUMN_KEY_SEPARATOR}${columnKey}`, tableWritable(tableKey));

      for (const model of dataModel) {
        //系统维护字段服务端管理、表单不采集，其 required 标记对配置者无意义，不参与警告
        if (model.refAttr || isSystemFieldKey(model.fieldKey)) continue;
        if (model.subTable) {
          if (model.required && !tableWritable(model.fieldKey)) {
            warnings.push(
              `${nodeLabel}[${node.name}]的子表[${model.label}]整表必填，但配置为只读/隐藏且无更宽覆盖，流程中将无人能补录明细`
            );
          }
          for (const column of model.children ?? []) {
            if (column.refAttr || isSystemFieldKey(column.fieldKey)) continue;
            const writable = columnWritable(model.fieldKey, column.fieldKey);
            if (column.required && !writable) {
              warnings.push(
                `${nodeLabel}[${node.name}]的子表必填列[${model.label}.${column.label}]为只读/隐藏，若前序节点未填好，流程中将无人能补填`
              );
            }
            //派生字段豁免后端的越权校验，只读/隐藏仅影响控件，不阻止联动结果落库
            if (column.derived && !writable) {
              warnings.push(
                `${nodeLabel}[${node.name}]的派生列[${model.label}.${column.label}]为只读/隐藏，但派生字段的改动不受字段权限校验，只读不阻止系统写入联动结果`
              );
            }
          }
        } else {
          const writable = ruleWritable(model.fieldKey, perm.mode === "EDITABLE");
          if (model.required && !writable) {
            warnings.push(
              `${nodeLabel}[${node.name}]的必填字段[${model.label}]为只读/隐藏，若前序节点未填好，流程中将无人能补填`
            );
          }
          if (model.derived && !writable) {
            warnings.push(
              `${nodeLabel}[${node.name}]的派生字段[${model.label}]为只读/隐藏，但派生字段的改动不受字段权限校验，只读不阻止系统写入联动结果`
            );
          }
        }
      }

      //行权限误配：整表只读/隐藏时，配置的增删改行权限不会生效
      const checkRowPerm = (rule: FieldPermRule, where: string) => {
        if (isWritable(rule.perm) || !rule.rowPerm) return;
        if (!rule.rowPerm.create && !rule.rowPerm.update && !rule.rowPerm.delete) return;
        const model = dataModel.find(m => m.subTable && m.fieldKey === rule.fieldKey);
        if (!model) return;
        warnings.push(
          `${nodeLabel}[${node.name}]的${where}将子表[${model.label}]整表设为只读/隐藏，但其行权限仍勾选，实际不会生效`
        );
      };
      rules.forEach((rule, idx) => checkRowPerm(rule, `第${idx + 1}条规则`));
    });

  return warnings;
};

/** 提交探测推进的停止类型：到达这些节点后探测不再向后推进（不可预测处不弹「指定人员」弹窗） */
const PROBE_STOP_TYPES = new Set(["merge", "waitEvent", "subprocess", "end", "void"]);

/**
 * 「由上一节点指定人员」的非阻断警告：人工节点配置了该来源，但存在提交探测无法到达的入边路径
 * （上游被聚合/等待事件/子流程等不可预测节点截断）时，沿该路径到达无从弹窗预先指定人员，
 * 运行时只能按「未匹配到人员」配置处理。与 validateWorkflow 分开返回的理由同 validateFieldPermWarnings。
 * @param data 工作流定义
 * @returns 警告信息数组，空数组表示无警告
 */
export const validatePrevAssigneeWarnings = (data: WorkflowDefinition): string[] => {
  const warnings: string[] = [];
  const { nodes, edges } = data;
  const prevNodes = nodes.filter(n => n.type === "manual" && n.properties?.assigneeType === "prev");
  if (prevNodes.length === 0) return warnings;

  //探测访问集：所有能被「某触发点（开始/人工节点）提交后探测」推进到达的节点
  const reachable = new Set<string>();
  const queue: string[] = [];
  nodes
    .filter(n => n.type === "start" || n.type === "manual")
    .forEach(n => edges.filter(e => e.sourceNodeId === n.id).forEach(e => queue.push(e.targetNodeId)));
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (reachable.has(id)) continue;
    reachable.add(id);
    const node = nodes.find(n => n.id === id);
    //人工节点与停止类型到达即止（人工节点自身作为触发点，其出边目标已在初始化时入队）
    if (!node || node.type === "manual" || PROBE_STOP_TYPES.has(node.type)) continue;
    edges.filter(e => e.sourceNodeId === id).forEach(e => queue.push(e.targetNodeId));
  }

  prevNodes.forEach(node => {
    const hasUnpredictableIn = edges
      .filter(e => e.targetNodeId === node.id)
      .some(e => {
        const source = nodes.find(n => n.id === e.sourceNodeId);
        if (!source) return false;
        //触发点提交时直接探测其出边，可直达本节点
        if (source.type === "start" || source.type === "manual") return false;
        //停止类型上游，或探测到达不了的中间节点：该方向到达时不会弹窗
        return PROBE_STOP_TYPES.has(source.type) || !reachable.has(source.id);
      });
    if (hasUnpredictableIn) {
      warnings.push(
        `人工节点[${node.name}]由上一节点指定人员，但存在不可预测的入边路径（上游为聚合/等待事件/子流程等），` +
          `沿该路径到达时不会弹窗指定人员，将按「未匹配到人员」配置处理`
      );
    }
  });

  return warnings;
};

/** 权限目标字段引用：整表可配行权限，子表列只可配字段级权限 */
interface PermFieldRef {
  label: string;
  table: boolean;
  column: boolean;
}

/** 构造权限目标字段引用表：主表字段 + 子表整表 + 子表列（`子模型code$列fieldKey`） */
const buildPermFieldRefs = (dataModel: DataModel[]): Map<string, PermFieldRef> => {
  const refs = new Map<string, PermFieldRef>();
  for (const model of dataModel) {
    if (model.refAttr || isSystemFieldKey(model.fieldKey)) continue;
    refs.set(model.fieldKey, { label: model.label, table: !!model.subTable, column: false });
    if (model.subTable) {
      for (const column of model.children ?? []) {
        if (column.refAttr || isSystemFieldKey(column.fieldKey)) continue;
        refs.set(`${model.fieldKey}${COLUMN_KEY_SEPARATOR}${column.fieldKey}`, {
          label: `${model.label}.${column.label}`,
          table: false,
          column: true
        });
      }
    }
  }
  return refs;
};

/** 校验单个人工/开始节点的字段权限配置（单一规则列表，角色条件写在规则条件里） */
const validateNodeFieldPerm = (
  node: WorkflowNode,
  dataModel: DataModel[],
  validRoleCodes: ReadonlySet<string> | null | undefined,
  errors: string[]
) => {
  const perm: FieldPermConfig | undefined = node.properties?.fieldPerm;
  if (!perm) return;

  const nodeLabel = node.type === "start" ? "开始节点" : "人工节点";
  const fieldRefs = buildPermFieldRefs(dataModel);
  //条件求值上下文只有主表字段与子表整表；子表列不进条件（引用会恒不命中）
  const conditionFields = new Map<string, DataModel>(
    dataModel
      .filter(m => !m.refAttr && !isSystemFieldKey(m.fieldKey))
      .map(m => [m.fieldKey, m] as [string, DataModel])
  );

  const validateRule = (rule: FieldPermRule, label: string) => {
    if (!rule.fieldKey) {
      errors.push(`${label}未选择字段`);
      return;
    }
    const ref = fieldRefs.get(rule.fieldKey);
    if (!ref) {
      errors.push(`${label}引用了不存在的字段(${rule.fieldKey})，请重新选择`);
      return;
    }
    if (!FIELD_PERM_VALUES.has(rule.perm)) {
      errors.push(`${label}的权限取值非法(${rule.perm})，只能为“必填/可编辑/只读/隐藏”`);
    }
    if (rule.rowPerm) {
      if (!ref.table) {
        errors.push(`${label}配置了行权限，但目标字段[${ref.label}]不是子表整表，行权限只对子表整表生效`);
      } else {
        (["create", "update", "delete"] as const).forEach(key => {
          const value = rule.rowPerm?.[key];
          if (value !== undefined && typeof value !== "boolean") {
            errors.push(`${label}的行权限[${key}]取值非法，只能为布尔值`);
          }
        });
      }
    }
    if (rule.when) {
      validateConditionGroup(rule.when, rule.fieldKey, conditionFields, validRoleCodes, `${label}的生效条件`, 1, errors);
    }
  };

  (perm.rules ?? []).forEach((rule, idx) => {
    validateRule(rule, `${nodeLabel}[${node.name}]第${idx + 1}条字段规则`);
  });
};

/**
 * 递归校验条件组：自引用、空组、嵌套超深、字段悬空引用、算子与字段类型不兼容、角色条件合法性
 */
const validateConditionGroup = (
  group: ConditionGroup,
  targetFieldKey: string,
  fieldByKey: Map<string, DataModel>,
  validRoleCodes: ReadonlySet<string> | null | undefined,
  path: string,
  depth: number,
  errors: string[]
) => {
  if (depth > MAX_GROUP_DEPTH) {
    errors.push(`${path}嵌套超过 ${MAX_GROUP_DEPTH} 层，超出部分求值时恒不命中`);
    return;
  }
  const items = group.items ?? [];
  const roleItems = group.roleItems ?? [];
  const groups = group.groups ?? [];
  if (items.length === 0 && roleItems.length === 0 && groups.length === 0) {
    errors.push(`${path}为空，求值时恒不命中，该规则不会生效`);
    return;
  }

  items.forEach((item, idx) => {
    const label = `${path}第${idx + 1}个条件`;
    if (!item.fieldKey) {
      errors.push(`${label}未选择字段`);
      return;
    }
    //自引用会让权限随自身取值抖动：改值→权限变→控件禁用→值改不回去
    if (item.fieldKey === targetFieldKey) {
      const target = fieldByKey.get(targetFieldKey);
      errors.push(`${label}引用了本规则的目标字段[${target?.label || targetFieldKey}]，权限会随自身取值抖动`);
      return;
    }
    const field = fieldByKey.get(item.fieldKey);
    if (!field) {
      errors.push(`${label}引用了不存在的字段(${item.fieldKey})，请重新选择`);
      return;
    }
    const option: ConditionFieldOption = {
      fieldKey: field.fieldKey,
      label: field.label,
      type: field.type,
      dictId: field.dictId,
      subTable: !!field.subTable
    };
    if (!isOperatorAllowed(option, item.operator)) {
      errors.push(
        `${label}的算子[${operatorMeta(item.operator).label}]不适用于[${field.label}](${fieldTypeLabel(option)})，求值时恒不命中，请重新选择`
      );
    }
  });

  roleItems.forEach((roleItem, idx) => {
    if (!roleItem) return;
    const label = `${path}第${idx + 1}个角色条件`;
    if (!ROLE_CONDITION_OPERATORS.has(roleItem.operator)) {
      errors.push(`${label}的角色算子非法(${roleItem.operator})，只能为“包含任一/不包含任一/包含全部”`);
      return;
    }
    const roleCodes = roleItem.roleCodes ?? [];
    if (roleCodes.length === 0) {
      errors.push(`${label}未选择角色`);
      return;
    }
    //角色列表未加载（undefined/null）时跳过有效性校验，避免把未知当无效
    if (validRoleCodes) {
      const invalid = roleCodes.filter(code => !validRoleCodes.has(code));
      if (invalid.length > 0) {
        errors.push(`${label}引用了当前环境不存在的角色编码(${invalid.join("、")})，请重新选择`);
      }
    }
  });

  groups.forEach((sub, idx) =>
    validateConditionGroup(
      sub,
      targetFieldKey,
      fieldByKey,
      validRoleCodes,
      `${path}第${idx + 1}个条件组`,
      depth + 1,
      errors
    )
  );
};

/** BFS 获取从指定节点出发可达的所有节点 */
const getReachableNodes = (startId: string, edges: WorkflowEdge[]): Set<string> => {
  const reachable = new Set<string>();
  const queue: string[] = [startId];
  reachable.add(startId);

  while (queue.length > 0) {
    const current = queue.shift()!;
    const outEdges = edges.filter(e => e.sourceNodeId === current);
    for (const edge of outEdges) {
      if (!reachable.has(edge.targetNodeId)) {
        reachable.add(edge.targetNodeId);
        queue.push(edge.targetNodeId);
      }
    }
  }

  return reachable;
};
