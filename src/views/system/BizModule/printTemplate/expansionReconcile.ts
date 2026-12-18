/**
 * 打印模板结构对账：以单元格占位符文本为唯一事实源，重建绑定并收缩明细扩展区
 * <p>设计器里绑定与扩展区是独立于表格内容的配置。用户清空单元格、删除整行或撤销重做后，
 * 若这些配置不跟着收敛，就会出现「单元格已经空了、明细还在展开、箭头还挂着」的残留。
 * 这里把「文本在则绑定在、文本没了则绑定与扩展区一并消失」定为对账口径。</p>
 */
import type { PrintCellBinding, PrintExpansion } from "./types";

/** 坐标 → 文本的映射（key = `${row},${col}`） */
export type CellTextMap = Record<string, string>;

/** 坐标上的绑定（row/col 已拆解） */
interface CoordBinding {
  /** 行号 */
  row: number;
  /** 列号 */
  col: number;
  /** 单元格绑定 */
  binding: PrintCellBinding;
}

/**
 * 解析占位符文本为字段绑定
 * <p>支持 `[fieldKey]`（主表字段）与 `[subCode.fieldKey]`（子表字段），以及带 `IMG:` 前缀的
 * 图片显示形式（`[IMG:fieldKey]` / `[IMG:subCode.fieldKey]`）；按最后一个点拆分，
 * 兼容子表编码本身含点的情况。文本不是「单个占位符」时返回 null。</p>
 * @param text 单元格文本
 * @param resolveLabel 字段展示名解析（缺省回退为字段 key）
 * @returns 字段绑定；非占位符返回 null
 */
export const parsePlaceholderBinding = (
  text: string,
  resolveLabel?: (subCode: string | undefined, fieldKey: string) => string
): PrintCellBinding | null => {
  const trimmed = String(text ?? "").trim();
  const matched = /^\[([^[\]]+)\]$/.exec(trimmed);
  if (!matched) return null;
  // 图片显示前缀只影响渲染方式，字段归属与普通占位符一致；不剥离会把字段名当成 `IMG:xxx`，
  // 明细列在结构对账时匹配不到绑定而被移除
  const inner = matched[1].trim().replace(/^IMG:/i, "").trim();
  if (!inner) return null;
  const dot = inner.lastIndexOf(".");
  const subCode = dot > 0 ? inner.slice(0, dot) : undefined;
  const fieldKey = dot > 0 ? inner.slice(dot + 1) : inner;
  if (!fieldKey) return null;
  const label = resolveLabel?.(subCode, fieldKey) ?? fieldKey;
  return subCode ? { fieldKey, label, subCode } : { fieldKey, label };
};

/**
 * 从单元格文本重建某工作表的绑定
 * @param sheetId 工作表 ID
 * @param texts 坐标 → 文本（坐标形如 `行,列`）
 * @param resolveLabel 字段展示名解析
 * @returns 绑定表（key = `${sheetId}!${行},${列}`）
 */
export const collectPlaceholderBindings = (
  sheetId: string,
  texts: CellTextMap,
  resolveLabel?: (subCode: string | undefined, fieldKey: string) => string
): Record<string, PrintCellBinding> => {
  const result: Record<string, PrintCellBinding> = {};
  Object.entries(texts).forEach(([coord, text]) => {
    const binding = parsePlaceholderBinding(text, resolveLabel);
    if (binding) result[`${sheetId}!${coord}`] = binding;
  });
  return result;
};

/**
 * 解析坐标绑定表（过滤非法坐标，便于后续按列查找）
 * @param coordBindings 坐标 → 绑定（坐标形如 `行,列`）
 * @returns 拆解后的绑定列表
 */
const toCoordBindings = (coordBindings: Record<string, PrintCellBinding>): CoordBinding[] => {
  const list: CoordBinding[] = [];
  Object.entries(coordBindings).forEach(([coord, binding]) => {
    const [row, col] = coord.split(",").map(Number);
    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0) return;
    list.push({ row, col, binding });
  });
  return list;
};

/**
 * 按当前绑定收缩扩展区并校正行号
 * <p>规则：某列在表内已无对应绑定 → 移除该列；列全失效 → 删除整个扩展区；
 * 模板行号按「命中行 − 旧行组内任意行」的位移众数整体平移（删行 / 插行后自动校正），
 * 再裁剪到实际绑定范围，多行行组不会被压成一行；表头行按同一位移同步平移。</p>
 * @param expansions 当前扩展区
 * @param sheetId 工作表 ID
 * @param coordBindings 该工作表当前绑定（坐标形如 `行,列`）
 * @returns 收缩后的扩展区
 */
export const reconcileExpansions = (
  expansions: PrintExpansion[],
  sheetId: string,
  coordBindings: Record<string, PrintCellBinding>
): PrintExpansion[] => {
  const byCoord = toCoordBindings(coordBindings);
  const result: PrintExpansion[] = [];
  expansions.forEach(expansion => {
    if (expansion.sheetId !== sheetId) {
      result.push(expansion);
      return;
    }
    const oldStart = Number(expansion.startRow ?? expansion.templateRow ?? 0);
    const oldEnd = Math.max(oldStart, Number(expansion.endRow ?? expansion.templateRow ?? oldStart));
    const kept: Record<string, string> = {};
    const hitsByColumn: number[][] = [];
    Object.entries(expansion.columns ?? {}).forEach(([colKey, fieldKey]) => {
      const col = Number(colKey);
      if (!Number.isInteger(col)) return;
      const hits = byCoord
        .filter(
          item =>
            item.col === col &&
            item.binding.fieldKey === fieldKey &&
            String(item.binding.subCode ?? "") === String(expansion.subCode ?? "")
        )
        .map(item => item.row)
        .sort((a, b) => a - b);
      if (!hits.length) return;
      kept[colKey] = fieldKey;
      hitsByColumn.push(hits);
    });
    if (!hitsByColumn.length) return;
    const allHits = hitsByColumn.flat();
    // 位移量取众数：命中行与旧行组内每一行做差，出现最多者即整体平移量
    const deltaCount = new Map<number, number>();
    hitsByColumn.forEach(hits =>
      hits.forEach(row => {
        for (let old = oldStart; old <= oldEnd; old++) {
          const delta = row - old;
          deltaCount.set(delta, (deltaCount.get(delta) ?? 0) + 1);
        }
      })
    );
    let delta = 0;
    let best = -1;
    deltaCount.forEach((count, value) => {
      if (count > best || (count === best && Math.abs(value) < Math.abs(delta))) {
        best = count;
        delta = value;
      }
    });
    const minHit = Math.min(...allHits);
    const maxHit = Math.max(...allHits);
    let start = oldStart + delta;
    let end = oldEnd + delta;
    // 裁剪到实际绑定范围；平移结果完全错位时退回绑定自身范围
    if (start > maxHit || end < minHit) {
      start = minHit;
      end = maxHit;
    } else {
      start = Math.max(start, minHit);
      end = Math.min(end, maxHit);
    }
    if (start > end) {
      start = minHit;
      end = maxHit;
    }
    const next: PrintExpansion = {
      ...expansion,
      columns: kept,
      templateRow: start,
      startRow: start,
      endRow: end
    };
    if (Number.isInteger(expansion.headerRow) && Number(expansion.headerRow) >= 0) {
      next.headerRow = Number(expansion.headerRow) + delta;
    }
    result.push(next);
  });
  return result;
};
