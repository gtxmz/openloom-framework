/**
 * 明细行分组（父格分组）
 * <p>平台数据只有一级子表，父格以「按字段分组」落地：同一字段值相同的明细连续成组，
 * 组内父格列合并、组尾可加小计。分组键取展示文本，避免 1 与 "1" 被拆成两组。</p>
 */

/** 一个分组（父格组） */
export interface RowGroup {
  /** 分组键（展示文本；空值统一为空串） */
  key: string;
  /** 分组展示文本（与 key 相同，单独保留便于组头渲染时阅读） */
  label: string;
  /** 组内明细行（保持原始顺序） */
  rows: Record<string, any>[];
}

/**
 * 取值的默认展示文本
 * @param value 原始值
 * @returns 展示文本；null/undefined 为空串
 */
const defaultText = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map(item => defaultText(item)).join(",");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

/**
 * 按字段值分组（稳定分桶）
 * <p>分组顺序取字段值在数据中首次出现的顺序；空值单独成一组；不做排序，
 * 避免预览与打印因重排而与业务录入顺序不一致。</p>
 * @param rows 明细数据行
 * @param groupBy 分组字段 key
 * @param format 展示文本格式化（与单元格展示保持一致，缺省直接用 String）
 * @returns 分组列表；rows 为空时返回空数组
 */
export function groupRows(
  rows: Record<string, any>[] | undefined | null,
  groupBy: string,
  format?: (value: unknown) => string
): RowGroup[] {
  if (!Array.isArray(rows) || !rows.length) return [];
  const toLabel = format ?? defaultText;
  const groups = new Map<string, RowGroup>();
  rows.forEach(row => {
    const value = row?.[groupBy];
    const label = toLabel(value);
    const key = label ?? "";
    const existed = groups.get(key);
    if (existed) existed.rows.push(row);
    else groups.set(key, { key, label: key, rows: [row] });
  });
  return Array.from(groups.values());
}

/**
 * 判断分组字段是否可用
 * @param groupBy 分组字段 key
 * @returns 非空返回 true
 */
export function hasGroupBy(groupBy: string | undefined | null): groupBy is string {
  return typeof groupBy === "string" && groupBy.trim().length > 0;
}
