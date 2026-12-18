/**
 * 流程实例状态展示映射（与后端 FlowConst.INSTANCE_* 状态码一致）
 * 流转记录、流程干预、业务列表流程状态列、流程中心共用
 */
export const FLOW_STATE_MAP: Record<string, { label: string; type: "primary" | "success" | "warning" | "danger" | "info" }> = {
  DRAFT: { label: "草稿", type: "info" },
  RUNNING: { label: "进行中", type: "primary" },
  APPROVED: { label: "已通过", type: "success" },
  REJECTED: { label: "已退回", type: "warning" },
  VOIDED: { label: "已作废", type: "info" },
  FAILED: { label: "流程异常", type: "danger" },
  FORCE_FINISHED: { label: "强制结束", type: "danger" }
};

/** 状态码转中文标签（未知状态原样返回，空值返回空串） */
export function flowStateLabel(state?: string | null): string {
  if (!state) return "";
  return FLOW_STATE_MAP[state]?.label ?? state;
}

/** 流程状态下拉选项（查询参数栏/枚举列共用） */
export const FLOW_STATE_OPTIONS = Object.entries(FLOW_STATE_MAP).map(([value, v]) => ({ label: v.label, value }));

/** 流程实例展示名：业务名-工作流名称（缺一侧只显另一侧，全缺返回空串） */
export function flowInstanceDisplayName(businessName?: string | null, workflowName?: string | null): string {
  return [businessName, workflowName].filter(Boolean).join("-");
}

/**
 * 活跃流程实例状态（与后端 FlowConst.INSTANCE_ALIVE_STATES 同口径）：
 * 进行中/已退回待重提交期间不允许对同一数据再发起修改流程或直改
 */
export const FLOW_ALIVE_STATES = ["RUNNING", "REJECTED"];

/** 是否为活跃流程状态（进行中/已退回待重提交） */
export function isFlowAliveState(state?: string | null): boolean {
  return !!state && FLOW_ALIVE_STATES.includes(state);
}

/** 是否为草稿流程实例（已保存未提交：实例停在开始节点，发起人持有待办任务） */
export function isFlowDraft(state?: string | null): boolean {
  return state === "DRAFT";
}

/** 开始节点删除策略：always=任何情况可删 / draftOnly=退回后不可删（默认）/ never=任何情况都不可删 */
export type FlowDeletePolicy = "always" | "draftOnly" | "never";

/**
 * 归一删除策略：仅认 always / never，其余（缺省、旧数据、非法值）一律按退回后不可删
 *
 * @param value 流程定义中的原始值
 * @returns 归一后的删除策略
 */
export function resolveFlowDeletePolicy(value?: unknown): FlowDeletePolicy {
  return value === "always" || value === "never" ? value : "draftOnly";
}

/**
 * 开始节点任务当前是否可删（与后端 FlowEngineService.canCancelInstance 同源）：
 * 草稿态排除 never；退回态仅 always 放行；运行中等其余状态一律不可删
 *
 * @param state 流程实例状态
 * @param policy 开始节点删除策略（可传原始值，内部归一）
 * @returns true=显示删除入口
 */
export function canDeleteStartTask(state?: string | null, policy?: unknown): boolean {
  const normalized = resolveFlowDeletePolicy(policy);
  if (state === "DRAFT") return normalized !== "never";
  return state === "REJECTED" && normalized === "always";
}
