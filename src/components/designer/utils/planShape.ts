/**
 * 查询方案「选项形状」匹配（设计态属性面板用）。
 *
 * 为什么单独抽纯函数：方案形状判定要同时被方案下拉控件与物料声明断言使用，
 * 抽出来后既能脱离组件单测，也能保证「空值按 FLAT + PAGED」的缺省口径只有一处。
 */

/** 归一后的方案形状：空值与未知值一律按存量口径（平面 + 关键字分页）解释 */
export interface PlanShape {
  /** 选项数据格式 */
  format: BizQueryOptionFormat;
  /** 选项加载方式 */
  loadMode: BizQueryOptionLoadMode;
}

/** 组件对方案形状的要求：字段缺省表示不限制该维度 */
export interface PlanShapeRequirement {
  /** 要求的数据格式 */
  format?: BizQueryOptionFormat;
  /** 允许的加载方式（缺省不限制） */
  loadModes?: BizQueryOptionLoadMode[];
}

/** 方案行上的形状字段（列表接口与详情接口同构） */
interface PlanShapeSource {
  optionFormat?: string;
  optionLoadMode?: string;
}

/**
 * 归一化方案形状
 *
 * @param plan 方案行（可空；空时返回缺省形状）
 * @returns 均转大写的合法形状值
 */
export function normalizePlanShape(plan?: PlanShapeSource | null): PlanShape {
  const format = String(plan?.optionFormat ?? "").toUpperCase();
  const loadMode = String(plan?.optionLoadMode ?? "").toUpperCase();
  return {
    format: format === "TREE" ? "TREE" : "FLAT",
    loadMode: loadMode === "FULL" ? "FULL" : loadMode === "LAZY" ? "LAZY" : "PAGED"
  };
}

/**
 * 方案形状是否满足组件要求
 *
 * @param plan 方案行（可空；空时按缺省形状比较）
 * @param requirement 组件声明的要求（为空表示不限制）
 * @returns true 表示可以选择该方案
 */
export function planMatchesComponent(
  plan: PlanShapeSource | null | undefined,
  requirement: PlanShapeRequirement | undefined
): boolean {
  if (!requirement) return true;
  const shape = normalizePlanShape(plan);
  if (requirement.format && shape.format !== requirement.format) return false;
  if (requirement.loadModes && requirement.loadModes.length > 0 && !requirement.loadModes.includes(shape.loadMode)) {
    return false;
  }
  return true;
}

/**
 * 形状不匹配原因文案（属性面板内联错误用）
 *
 * @param plan 方案行
 * @param requirement 组件声明的要求
 * @returns 不匹配原因；匹配或无要求时返回空串
 */
export function describePlanMismatch(
  plan: PlanShapeSource | null | undefined,
  requirement: PlanShapeRequirement | undefined
): string {
  if (planMatchesComponent(plan, requirement)) return "";
  const shape = normalizePlanShape(plan);
  const formatText = shape.format === "TREE" ? "层级" : "平面";
  const loadText = shape.loadMode === "PAGED" ? "关键字分页" : shape.loadMode === "FULL" ? "一次全量" : "逐级加载";
  const requiredFormat = requirement?.format === "TREE" ? "层级" : requirement?.format === "FLAT" ? "平面" : "";
  if (requiredFormat && shape.format !== requirement!.format) {
    return `方案为${formatText}数据，当前组件需要${requiredFormat}数据`;
  }
  return `方案为${loadText}，当前组件不支持该加载方式`;
}
