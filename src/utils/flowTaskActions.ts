/**
 * 流程人工节点动作全集（固定顺序）。
 *
 * 顺序即按钮顺序，与 PC `views/system/BizModule/bizFormPage.vue` 的 taskActionItems 保持一致；
 * 本轮仅移动端接入，PC 尚未接入本模块，改动顺序需两边同步。
 */
export type FlowTaskActionKey = "approve" | "reject" | "void" | "save" | "transfer" | "addSign" | "cc";

/** 需要权限位的动作（批准恒可用，无权限位） */
export type FlowTaskActionPerm = Exclude<FlowTaskActionKey, "approve">;

export interface FlowTaskActionDef {
  key: FlowTaskActionKey;
  label: string;
  /** 所需权限位；缺省表示恒可用 */
  perm?: FlowTaskActionPerm;
}

export const FLOW_TASK_ACTION_DEFS: readonly FlowTaskActionDef[] = [
  { key: "approve", label: "批准" },
  { key: "reject", label: "退回", perm: "reject" },
  { key: "void", label: "作废", perm: "void" },
  { key: "save", label: "保存", perm: "save" },
  { key: "transfer", label: "转办", perm: "transfer" },
  { key: "addSign", label: "加签", perm: "addSign" },
  { key: "cc", label: "抄送", perm: "cc" }
];

/**
 * 按权限位过滤出当前任务可用的动作（保持固定顺序）。
 *
 * @param hasPerm 权限位判定（后端 flowData.permissions）
 * @returns 可用动作列表，批准恒在首位
 */
export function buildFlowTaskActions(hasPerm: (perm: string) => boolean): FlowTaskActionDef[] {
  return FLOW_TASK_ACTION_DEFS.filter(def => !def.perm || hasPerm(def.perm));
}
