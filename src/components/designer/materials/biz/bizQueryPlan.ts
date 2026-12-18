/**
 * 业务查询方案的前端契约收敛（业务列表与远程选择器共用）。
 *
 * 为什么单独抽文件：能力判定、总数语义与分页总数换算在 PC/移动两端都要用，
 * 收敛成纯函数既能保证两端口径一致，也能脱离组件单测（totalMode 的三态很容易被写成两套分支）。
 */

/**
 * 选择器方案单页条数：查询方案走服务端/内存分页，页大小由前端指定、后端按上下限夹取。
 * 通用选择器与全部选项组件共用同一口径，避免同一方案在不同组件里页大小不一致。
 */
export const LOOKUP_OPTION_PAGE_SIZE = 20;

/**
 * 能力判定：能力清单为 null 表示「未声明」（不限制），空数组表示「声明了但一个都不支持」。
 *
 * @param capabilities 响应携带的能力键数组；null/undefined 视为未声明
 * @param capability 待判定的能力键
 * @returns 该能力是否可用
 */
export function planAllows(
  capabilities: BizQueryCapability[] | null | undefined,
  capability: BizQueryCapability
): boolean {
  if (capabilities == null) return true;
  return capabilities.includes(capability);
}

/**
 * 从分页响应提取能力声明：只有数组才视为「已声明」，其余（字段缺失/非数组）一律视为未声明。
 *
 * @param capabilities 响应中的 capabilities 原始值
 * @returns 能力键数组或 null
 */
export function normalizeCapabilities(capabilities: unknown): BizQueryCapability[] | null {
  return Array.isArray(capabilities) ? (capabilities as BizQueryCapability[]) : null;
}

/**
 * 生效能力集：未配置查询方案时恒为 null（等价接入方案前的不限制行为），
 * 配置了方案但响应尚未携带声明时同样为 null（首个响应前不限制，声明到达后按声明收窄）。
 *
 * @param planId 查询方案ID（空表示未接入方案）
 * @param capabilities 响应携带的能力声明
 * @returns 交给 planAllows 判定的能力集
 */
export function resolveEffectiveCapabilities(
  planId: string | null | undefined,
  capabilities: BizQueryCapability[] | null | undefined
): BizQueryCapability[] | null {
  return planId ? capabilities ?? null : null;
}

/**
 * 分页总数换算：UNKNOWN 时后端不返回可信总数，原样传 0 会让 ElPagination 只渲染一页、无法继续翻页，
 * 因此用「已加载行数」作下界（满页时再留一页余量）保证下一页入口存在，真实总数以实际返回为准。
 *
 * @param totalMode 响应总数语义（缺省按精确）
 * @param total 后端返回的总数
 * @param pageNum 当前页码（从 1 开始）
 * @param pageSize 每页条数
 * @param rowCount 本页返回的行数
 * @returns 交给分页组件的 total
 */
export function resolvePageTotal(
  totalMode: BizQueryTotalMode | undefined,
  total: number | undefined,
  pageNum: number,
  pageSize: number,
  rowCount: number
): number {
  const reported = Number.isFinite(Number(total)) ? Number(total) : 0;
  if (totalMode !== "UNKNOWN" || rowCount <= 0) return reported;
  const loadedBefore = (Math.max(Number(pageNum) || 1, 1) - 1) * (Number(pageSize) || 0);
  const nextPageHint = rowCount >= pageSize ? 1 : 0;
  return Math.max(reported, loadedBefore + rowCount + nextPageHint);
}

/**
 * 总数语义文案：EXACT 无提示（分页自带的「共 N 条」即准确值），其余给出一句话口径说明。
 *
 * @param totalMode 响应总数语义
 * @param total 后端返回的总数
 * @returns 提示文案（EXACT/缺省返回空串）
 */
export function describeTotal(totalMode: BizQueryTotalMode | undefined, total: number | undefined): string {
  if (totalMode === "ESTIMATED") return `总数约为 ${Number(total) || 0} 条（估算）`;
  if (totalMode === "UNKNOWN") return "总数未知（—），翻页以实际返回为准";
  return "";
}

/**
 * 选择器是否还有下一页：EXACT 用总数判断；ESTIMATED/UNKNOWN 的总数不可信（可能偏小/缺失），
 * 改用「本页是否满页」判断，避免总数偏小导致提前截断后续数据。
 *
 * @param totalMode 响应总数语义
 * @param total 后端返回的总数
 * @param loadedCount 已加载的累计行数
 * @param lastPageCount 最近一页返回的行数
 * @param pageSize 每页条数
 * @returns 是否还可以继续加载
 */
export function resolveLookupHasMore(
  totalMode: BizQueryTotalMode | undefined,
  total: number | undefined,
  loadedCount: number,
  lastPageCount: number,
  pageSize: number
): boolean {
  if (totalMode === "ESTIMATED" || totalMode === "UNKNOWN") return lastPageCount >= pageSize;
  return lastPageCount > 0 && loadedCount < (Number(total) || 0);
}
