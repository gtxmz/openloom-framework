/**
 * 「由上一节点指定人员」人员范围提示文案。
 *
 * 提示始终展示（只要节点配置了角色/岗位/部门范围），节点开关只决定是否列出具体范围：
 * 开启=列出具体角色/岗位/部门名称，关闭=仅提示存在人员限定、不暴露明细。
 * 选人筛选与后端范围校验与此文案无关，无论开关如何都强制执行。
 */

/** 范围结构（与探测下发的 FlowPrevAssigneeScope 一致） */
export interface PrevScopeShape {
  roleIds?: string[];
  postIds?: string[];
  deptIds?: string[];
}

/** 生成提示所需的最小入参（探测结果项） */
export interface PrevScopeTipInput {
  scope?: PrevScopeShape | null;
  prevScopeTip?: boolean;
  scopeRoleNames?: string[];
  scopePostNames?: string[];
  scopeDeptNames?: string[];
}

/** 不列明细时的通用提示 */
export const PREV_SCOPE_TIP_GENERIC = "仅可选择符合该节点人员范围的人员（角色/岗位/部门取交集，岗位/部门含下级）";

/**
 * 是否配置了人员范围（角色/岗位/部门三组至少一组非空）
 *
 * @param scope 范围配置
 * @returns true=有限定；false=不限制（不展示提示）
 */
export function hasPrevScope(scope?: PrevScopeShape | null): boolean {
  return !!scope && !!(scope.roleIds?.length || scope.postIds?.length || scope.deptIds?.length);
}

/**
 * 拼一组维度名称（无名称时不列出：ID 存在但名称缺失视为已失效）
 *
 * @param label 维度名（角色/岗位/部门）
 * @param names 名称列表
 * @returns 形如 角色「A、B」；无名称返回空串
 */
function scopePart(label: string, names?: string[]): string {
  return names?.length ? `${label}「${names.join("、")}」` : "";
}

/**
 * 选人弹窗的人员范围提示文案
 *
 * @param item 探测结果项（scope + 开关 + 名称明细）
 * @returns 提示文案；未配置范围时返回空串（不展示提示）
 */
export function formatPrevScopeTip(item: PrevScopeTipInput): string {
  if (!hasPrevScope(item.scope)) return "";
  if (!item.prevScopeTip) return PREV_SCOPE_TIP_GENERIC;
  const parts = [
    scopePart("角色", item.scopeRoleNames),
    scopePart("岗位", item.scopePostNames),
    scopePart("部门", item.scopeDeptNames),
  ].filter(Boolean);
  if (!parts.length) return PREV_SCOPE_TIP_GENERIC;
  return `仅可选择：${parts.join("；")}（取交集，岗位/部门含下级）`;
}
