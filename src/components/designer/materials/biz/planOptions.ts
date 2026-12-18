/**
 * 查询方案选项行的归一与树操作（PC / 移动端渲染器共用）。
 *
 * 为什么收敛成纯函数：逐级加载的父子合并、全量层级的本地过滤都要在两端各写一遍，
 * 一旦两端口径分叉会出现「PC 能搜到、移动端搜不到」这类难查问题；同时纯函数可直接单测。
 */

/**
 * 归一方案返回的选项行：label 缺失时回落为取值文本，children 递归归一。
 * 返回新对象，不改动入参（响应对象可能被多处复用）。
 *
 * @param rows 方案响应中的选项行
 * @returns 归一后的选项行（含 children 时同结构递归）
 */
export function normalizePlanRows(rows: BizDataLookupItem[] | null | undefined): BizDataLookupItem[] {
  if (!Array.isArray(rows)) return [];
  return rows.map(row => normalizePlanRow(row));
}

/**
 * 归一单行选项
 *
 * @param row 选项行
 * @returns 归一后的新选项行
 */
function normalizePlanRow(row: BizDataLookupItem): BizDataLookupItem {
  const value = row?.value;
  const label = row?.label == null || row.label === "" ? String(value ?? "") : String(row.label);
  const normalized: BizDataLookupItem = { ...row, label, value };
  if (Array.isArray(row?.children)) {
    normalized.children = normalizePlanRows(row.children);
  }
  return normalized;
}

/**
 * 把逐级加载返回的一层子节点挂到指定父节点上（不可变合并，供树组件增量渲染）。
 * 父节点不在当前树中时原样返回——逐级场景下搜索结果可能不带父链，未命中也无需臆造结构。
 *
 * @param rows 当前树
 * @param parentValue 父节点取值
 * @param children 该父节点下的子节点（已归一）
 * @returns 合并后的新树
 */
export function mergePlanChildren(
  rows: BizDataLookupItem[],
  parentValue: string | number,
  children: BizDataLookupItem[]
): BizDataLookupItem[] {
  const key = String(parentValue);
  return rows.map(row => {
    if (String(row?.value) === key) {
      return { ...row, children: normalizePlanRows(children) };
    }
    if (Array.isArray(row?.children) && row.children.length > 0) {
      return { ...row, children: mergePlanChildren(row.children, parentValue, children) };
    }
    return row;
  });
}

/**
 * 转穿梭框数据：穿梭框只有平面两列语义（key/label），层级方案不在其允许范围内，
 * 仍按先序拍平以容忍方案被改成层级后的存量页面。
 *
 * @param rows 选项行（可含 children）
 * @returns 穿梭框数据源
 */
export function toTransferPlanRows(rows: BizDataLookupItem[] | null | undefined): { key: any; label: string }[] {
  const result: { key: any; label: string }[] = [];
  const walk = (list: BizDataLookupItem[]) => {
    for (const row of list) {
      const normalized = row?.label == null || row.label === "" ? String(row?.value ?? "") : String(row.label);
      result.push({ key: row?.value, label: normalized });
      if (Array.isArray(row?.children) && row.children.length > 0) {
        walk(row.children);
      }
    }
  };
  walk(Array.isArray(rows) ? rows : []);
  return result;
}

/**
 * 全量层级的本地关键字过滤（大小写不敏感）。
 * 自身命中的节点整棵保留（便于继续下钻）；仅后代命中的节点保留并裁剪为命中分支。
 *
 * @param rows 整棵树
 * @param keyword 关键字（空串表示不过滤，原样返回）
 * @returns 裁剪后的新树
 */
export function treeNodeMatches(rows: BizDataLookupItem[] | null | undefined, keyword: string): BizDataLookupItem[] {
  const kw = String(keyword ?? "").trim().toLowerCase();
  if (!kw) return Array.isArray(rows) ? rows : [];
  const filter = (list: BizDataLookupItem[]): BizDataLookupItem[] => {
    const kept: BizDataLookupItem[] = [];
    for (const row of list) {
      if (String(row?.label ?? "").toLowerCase().includes(kw)) {
        kept.push(row);
        continue;
      }
      const children = Array.isArray(row?.children) ? filter(row.children) : [];
      if (children.length > 0) {
        kept.push({ ...row, children });
      }
    }
    return kept;
  };
  return filter(Array.isArray(rows) ? rows : []);
}
