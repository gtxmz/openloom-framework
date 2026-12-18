/**
 * 业务列表查询条件合并工具
 *
 * 业务列表的查询条件有两个来源：属性面板配置的「查询字段」经 buildFilters 产出，
 * 以及外部控件通过导出函数 setQueryParams 注入。注入条件独立下发（请求体 injectedFilters），
 * 由后端与筛选条件按同字段覆盖合并（脚本方案下后端还会逐行二次校验），前端只负责按字段累积覆盖。
 * 纯函数：不改入参，返回新数组。
 */

/**
 * 按字段合并覆盖：同名 field 替换其整体条件（保持该字段首次出现的位置），不同名追加。
 *
 * @param current  已注入的条件
 * @param incoming 本次注入的条件；非数组时视为无有效注入
 * @returns 合并后的新数组；缺 field 的项被丢弃
 */
export function upsertInjectedFilters(current: BizDataFilter[], incoming: BizDataFilter[]): BizDataFilter[] {
  const merged = [...current];
  if (!Array.isArray(incoming)) return merged;
  const index = new Map(merged.map((f, i) => [f.field, i]));
  for (const item of incoming) {
    if (!item?.field) continue;
    const at = index.get(item.field);
    if (at === undefined) {
      index.set(item.field, merged.length);
      merged.push(item);
    } else {
      merged[at] = item;
    }
  }
  return merged;
}
