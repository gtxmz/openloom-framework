/**
 * 明细扩展区推导
 * <p>设计器允许把子表字段直接拖进普通单元格，早期模板只写了字段绑定、没有扩展区配置，
 * 打印与预览会只取第一条明细。此模块按「同一子表 + 同一行」聚合明细字段绑定，
 * 推导出等价于单行纵向复制的扩展区；手工配置的扩展区优先，推导结果仅作补充。</p>
 */

import type { PrintCellBinding, PrintExpansion } from "./types";

/** 单元格绑定键解析结果 */
interface BindingPosition {
  /** 工作表 ID */
  sheetId: string;
  /** 行号（0 起） */
  row: number;
  /** 列号（0 起） */
  col: number;
}

/**
 * 解析绑定键
 * @param key 绑定键（`${sheetId}!${row},${col}`）
 * @returns 解析结果；格式不合法时返回 null
 */
function parseBindingKey(key: string): BindingPosition | null {
  // sheetId 本身不含 "!"，但用 lastIndexOf 兼容将来可能出现的复合键
  const separator = key.lastIndexOf("!");
  if (separator <= 0) return null;
  const parts = key.slice(separator + 1).split(",");
  if (parts.length !== 2) return null;
  const row = Number(parts[0]);
  const col = Number(parts[1]);
  if (!Number.isFinite(row) || !Number.isFinite(col) || row < 0 || col < 0) return null;
  return { sheetId: key.slice(0, separator), row, col };
}

/**
 * 取扩展区覆盖的行范围
 * <p>存量模板可能只写 templateRow，缺省时行组即模板单行，与渲染器的缺省口径一致。</p>
 * @param expansion 扩展区配置
 * @returns [起始行, 结束行]（已按大小归一）
 */
function expansionRangeOf(expansion: PrintExpansion): [number, number] {
  const templateRow = Number(expansion.templateRow ?? 0);
  const start = Number(expansion.startRow ?? templateRow);
  const end = Number(expansion.endRow ?? templateRow);
  const first = Number.isFinite(start) ? start : templateRow;
  const last = Number.isFinite(end) ? end : templateRow;
  return [Math.min(first, last), Math.max(first, last)];
}

/**
 * 判断某行是否已被手工配置的扩展区覆盖
 * @param expansions 手工配置的扩展区
 * @param sheetId 工作表 ID
 * @param subCode 子表编码
 * @param row 行号（0 起）
 * @returns 已覆盖返回 true
 */
export function isRowCovered(
  expansions: PrintExpansion[],
  sheetId: string,
  subCode: string,
  row: number
): boolean {
  return (expansions ?? []).some(expansion => {
    if (expansion.sheetId !== sheetId || expansion.subCode !== subCode) return false;
    const [start, end] = expansionRangeOf(expansion);
    return row >= start && row <= end;
  });
}

/**
 * 收集某行上已绑定的明细字段
 * <p>用于自动建扩展区时补齐同行的其它明细列，避免同一行被拆成多个扩展区。</p>
 * @param sheetId 工作表 ID
 * @param row 行号（0 起）
 * @param subCode 子表编码
 * @param bindings 单元格绑定（键 = `${sheetId}!${row},${col}`）
 * @returns 列号（字符串）→ 字段 key
 */
export function collectDetailColumns(
  sheetId: string,
  row: number,
  subCode: string,
  bindings: Record<string, PrintCellBinding>
): Record<string, string> {
  const columns: Record<string, string> = {};
  Object.entries(bindings ?? {}).forEach(([key, binding]) => {
    if (!binding || binding.subCode !== subCode || !binding.fieldKey) return;
    const position = parseBindingKey(key);
    if (!position || position.sheetId !== sheetId || position.row !== row) return;
    columns[String(position.col)] = binding.fieldKey;
  });
  return columns;
}

/**
 * 推导隐式明细扩展区
 * <p>只处理「有明细字段绑定、但该行未被同子表扩展区覆盖」的情况：同一子表在同一行的
 * 绑定字段按列聚合成列映射，生成单行纵向扩展区（表头行 -1，表示不重复表头）。</p>
 * @param sheetId 工作表 ID
 * @param bindings 单元格绑定（键 = `${sheetId}!${row},${col}`）
 * @param expansions 手工配置的扩展区（优先于此处的推导结果）
 * @returns 需要补充的隐式扩展区（可能为空数组）
 */
export function buildImpliedExpansions(
  sheetId: string,
  bindings: Record<string, PrintCellBinding>,
  expansions: PrintExpansion[]
): PrintExpansion[] {
  const groups = new Map<string, PrintExpansion>();
  Object.entries(bindings ?? {}).forEach(([key, binding]) => {
    const subCode = binding?.subCode;
    const fieldKey = binding?.fieldKey;
    if (!subCode || !fieldKey) return;
    const position = parseBindingKey(key);
    if (!position || position.sheetId !== sheetId) return;
    if (isRowCovered(expansions, sheetId, subCode, position.row)) return;
    const groupKey = `${subCode}@${position.row}`;
    const existing = groups.get(groupKey);
    if (existing) {
      existing.columns[String(position.col)] = fieldKey;
      return;
    }
    groups.set(groupKey, {
      // 自动推导的扩展区用 auto: 前缀，便于与手工配置区分
      id: `auto:${sheetId}!${position.row}`,
      sheetId,
      subCode,
      subLabel: "",
      // -1 表示没有表头行：每页不重复表头，整行按明细复制
      headerRow: -1,
      templateRow: position.row,
      columns: { [String(position.col)]: fieldKey },
      direction: "vertical",
      startRow: position.row,
      endRow: position.row,
      columnsPerRow: 1
    });
  });
  return Array.from(groups.values());
}
