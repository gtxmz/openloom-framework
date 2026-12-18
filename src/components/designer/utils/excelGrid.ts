/**
 * 类 Excel 表格容器的结构模型与纯函数。
 *
 * 表格结构整体存于组件的单个属性（props.grid），单元格内容存 schema.slots[cell-<r>-<c>]，
 * 只有合并区左上角的「锚点格」持有内容键；画布拖拽、属性面板、运行态渲染共用本模块，
 * 保证合并合法性、越界裁剪与行列增减的口径唯一。
 */

/** 合并区：r/c 为左上角锚点，rowSpan/colSpan 为跨越行列数（≥1） */
export interface ExcelMergeRange {
  r: number;
  c: number;
  rowSpan: number;
  colSpan: number;
}

/** 矩形选区（含端点，r1≥r0、c1≥c0） */
export interface ExcelRect {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
}

/** 表格结构：列宽与行高均为 px，merges 为互不重叠的合并区 */
export interface ExcelGridConfig {
  cols: number[];
  rows: number[];
  merges: ExcelMergeRange[];
}

/** 锚点格：未被合并覆盖的格，rowSpan/colSpan 为合并跨度 */
export interface ExcelCellAnchor {
  r: number;
  c: number;
  rowSpan: number;
  colSpan: number;
  key: string;
}

/** 单元格布局解析结果 */
export interface ExcelCellLayout {
  anchors: ExcelCellAnchor[];
  /** 被合并覆盖（非锚点）的格键 */
  coveredKeys: Set<string>;
}

/** 行列尺寸限制与默认值 */
export const EXCEL_MIN_SIZE = 24;
export const EXCEL_MAX_SIZE = 2000;
export const EXCEL_MAX_COUNT = 50;
export const EXCEL_DEFAULT_COL_WIDTH = 120;
export const EXCEL_DEFAULT_ROW_HEIGHT = 40;

/** 默认表格：3 列 120px × 3 行 40px */
export const DEFAULT_EXCEL_GRID: ExcelGridConfig = {
  cols: [120, 120, 120],
  rows: [40, 40, 40],
  merges: []
};

/** 单元格槽键（锚点格坐标） */
export function cellKey(r: number, c: number): string {
  return `cell-${r}-${c}`;
}

/** 生成默认尺寸数组 */
export function makeSizes(count: number, size: number): number[] {
  const safeCount = Math.max(1, Math.min(EXCEL_MAX_COUNT, Math.floor(count) || 1));
  return Array.from({ length: safeCount }, () => size);
}

/** 尺寸归一化：非法值回退默认、夹取 [MIN, MAX] 并取整 */
function normalizeSize(value: unknown, fallback: number): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.round(Math.min(EXCEL_MAX_SIZE, Math.max(EXCEL_MIN_SIZE, num)));
}

/** 尺寸数组归一化：截断到上限、至少 1 项 */
function normalizeSizes(values: unknown, fallbackSize: number, fallbackCount: number): number[] {
  const list = Array.isArray(values) ? values : [];
  const sizes = list.slice(0, EXCEL_MAX_COUNT).map(v => normalizeSize(v, fallbackSize));
  if (!sizes.length) return makeSizes(fallbackCount, fallbackSize);
  return sizes;
}

/** 矩形规范化：行列从小到大排序 */
export function normalizeRect(rect: ExcelRect): ExcelRect {
  return {
    r0: Math.min(rect.r0, rect.r1),
    c0: Math.min(rect.c0, rect.c1),
    r1: Math.max(rect.r0, rect.r1),
    c1: Math.max(rect.c0, rect.c1)
  };
}

/** 矩形内全部格键（按行优先） */
export function collectRectCellKeys(rect: ExcelRect): string[] {
  const rect2 = normalizeRect(rect);
  const keys: string[] = [];
  for (let r = rect2.r0; r <= rect2.r1; r++) {
    for (let c = rect2.c0; c <= rect2.c1; c++) keys.push(cellKey(r, c));
  }
  return keys;
}

/**
 * 表格结构归一化：尺寸合法化、合并区剔除越界与互相重叠部分。
 * 按 merges 声明顺序登记占用，后出现的重叠块直接丢弃（保证幂等可用作渲染前兜底）。
 */
export function normalizeExcelGrid(grid?: Partial<ExcelGridConfig> | null): ExcelGridConfig {
  const cols = normalizeSizes(grid?.cols, EXCEL_DEFAULT_COL_WIDTH, 3);
  const rows = normalizeSizes(grid?.rows, EXCEL_DEFAULT_ROW_HEIGHT, 3);
  const rowCount = rows.length;
  const colCount = cols.length;
  const occupied = new Set<string>();
  const merges: ExcelMergeRange[] = [];

  for (const raw of Array.isArray(grid?.merges) ? grid!.merges : []) {
    const r = Math.floor(Number(raw?.r));
    const c = Math.floor(Number(raw?.c));
    const rowSpan = Math.floor(Number(raw?.rowSpan));
    const colSpan = Math.floor(Number(raw?.colSpan));
    if (!Number.isFinite(r) || !Number.isFinite(c) || !Number.isFinite(rowSpan) || !Number.isFinite(colSpan)) continue;
    if (r < 0 || c < 0 || r >= rowCount || c >= colCount) continue;
    // 越界跨度按剩余行列裁剪（减行减列后保留尽可能大的合并区）
    const nextRowSpan = Math.min(rowSpan, rowCount - r);
    const nextColSpan = Math.min(colSpan, colCount - c);
    if (nextRowSpan < 1 || nextColSpan < 1) continue;
    if (nextRowSpan === 1 && nextColSpan === 1) continue;

    const keys = collectRectCellKeys({ r0: r, c0: c, r1: r + nextRowSpan - 1, c1: c + nextColSpan - 1 });
    if (keys.some(key => occupied.has(key))) continue;
    keys.forEach(key => occupied.add(key));
    merges.push({ r, c, rowSpan: nextRowSpan, colSpan: nextColSpan });
  }

  return { cols, rows, merges };
}

/**
 * 解析单元格布局：返回锚点格（含合并跨度）与被覆盖格键。
 * 结果覆盖全部行列格：anchors 与 coveredKeys 合起来恰好是 rowCount × colCount 个唯一格键。
 */
export function resolveExcelCells(grid?: Partial<ExcelGridConfig> | null): ExcelCellLayout {
  const config = normalizeExcelGrid(grid);
  const rowCount = config.rows.length;
  const colCount = config.cols.length;
  const anchorMap = new Map<string, ExcelCellAnchor>();
  for (const merge of config.merges) anchorMap.set(cellKey(merge.r, merge.c), { ...merge, key: cellKey(merge.r, merge.c) });

  const anchors: ExcelCellAnchor[] = [];
  const coveredKeys = new Set<string>();
  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c < colCount; c++) {
      const key = cellKey(r, c);
      const anchor = anchorMap.get(key);
      if (anchor) {
        anchors.push(anchor);
        for (let dr = 1; dr < anchor.rowSpan; dr++) {
          for (let dc = 0; dc < anchor.colSpan; dc++) coveredKeys.add(cellKey(r + dr, c + dc));
        }
        for (let dc = 1; dc < anchor.colSpan; dc++) coveredKeys.add(cellKey(r, c + dc));
        continue;
      }
      if (!coveredKeys.has(key)) anchors.push({ r, c, rowSpan: 1, colSpan: 1, key });
    }
  }
  return { anchors, coveredKeys };
}

/** 合并合法性：越界、与既有合并区部分重叠均不允许（完整包含整块合并区允许） */
export function isRectMergeValid(
  grid: Partial<ExcelGridConfig> | null | undefined,
  rect: ExcelRect
): { ok: boolean; reason?: "outOfRange" | "partialOverlap" } {
  const config = normalizeExcelGrid(grid);
  const { r0, c0, r1, c1 } = normalizeRect(rect);
  if (r0 < 0 || c0 < 0 || r1 >= config.rows.length || c1 >= config.cols.length) {
    return { ok: false, reason: "outOfRange" };
  }
  if (r0 === r1 && c0 === c1) return { ok: false, reason: "outOfRange" };
  for (const merge of config.merges) {
    const mr1 = merge.r + merge.rowSpan - 1;
    const mc1 = merge.c + merge.colSpan - 1;
    const overlaps = !(mr1 < r0 || merge.r > r1 || mc1 < c0 || merge.c > c1);
    if (!overlaps) continue;
    const contained = merge.r >= r0 && mr1 <= r1 && merge.c >= c0 && mc1 <= c1;
    if (!contained) return { ok: false, reason: "partialOverlap" };
  }
  return { ok: true };
}

/**
 * 合并矩形选区：完整包含的既有合并块被吸收，返回新结构（不修改入参）。
 * 调用方负责把被吸收锚点格的单元格内容迁移到新锚点格。
 */
export function mergeCells(grid: Partial<ExcelGridConfig> | null | undefined, rect: ExcelRect): ExcelGridConfig {
  const config = normalizeExcelGrid(grid);
  const { r0, c0, r1, c1 } = normalizeRect(rect);
  if (!isRectMergeValid(config, { r0, c0, r1, c1 }).ok) return config;
  const rest = config.merges.filter(merge => {
    const mr1 = merge.r + merge.rowSpan - 1;
    const mc1 = merge.c + merge.colSpan - 1;
    return mr1 < r0 || merge.r > r1 || mc1 < c0 || merge.c > c1;
  });
  return normalizeExcelGrid({
    cols: config.cols,
    rows: config.rows,
    merges: [...rest, { r: r0, c: c0, rowSpan: r1 - r0 + 1, colSpan: c1 - c0 + 1 }]
  });
}

/** 取消锚点格的合并（内容保留在锚点格） */
export function unmergeCells(grid: Partial<ExcelGridConfig> | null | undefined, r: number, c: number): ExcelGridConfig {
  const config = normalizeExcelGrid(grid);
  return normalizeExcelGrid({
    cols: config.cols,
    rows: config.rows,
    merges: config.merges.filter(merge => !(merge.r === r && merge.c === c))
  });
}

/**
 * 合并时待迁移内容的格键：选区内除新锚点（左上角）外的全部格，按行优先。
 * 既包含普通单格，也包含被吸收合并块的锚点格——范围之外的格保持原样。
 */
export function collectMergeSourceKeys(rect: ExcelRect): string[] {
  const normalized = normalizeRect(rect);
  return collectRectCellKeys(normalized).filter(key => key !== cellKey(normalized.r0, normalized.c0));
}

/** 行列增减结果：被删除的行/列上原有的锚点键，供属性面板判空拦截 */
export interface ExcelResizeResult {
  grid: ExcelGridConfig;
  removedKeys: string[];
}

/**
 * 按目标行数/列数调整表格（只从末尾增删）。
 * 新增行/列使用默认尺寸；减少时合并区按剩余范围裁剪，越界锚点直接移除。
 */
export function resizeExcelGrid(
  grid: Partial<ExcelGridConfig> | null | undefined,
  rowCount: number,
  colCount: number
): ExcelResizeResult {
  const config = normalizeExcelGrid(grid);
  const nextRowCount = Math.max(1, Math.min(EXCEL_MAX_COUNT, Math.floor(rowCount) || 1));
  const nextColCount = Math.max(1, Math.min(EXCEL_MAX_COUNT, Math.floor(colCount) || 1));

  const rows = config.rows.slice(0, nextRowCount);
  while (rows.length < nextRowCount) rows.push(EXCEL_DEFAULT_ROW_HEIGHT);
  const cols = config.cols.slice(0, nextColCount);
  while (cols.length < nextColCount) cols.push(EXCEL_DEFAULT_COL_WIDTH);

  const before = resolveExcelCells(config);
  const removedKeys = before.anchors
    .filter(anchor => anchor.r >= nextRowCount || anchor.c >= nextColCount)
    .map(anchor => anchor.key);

  return {
    grid: normalizeExcelGrid({ cols, rows, merges: config.merges }),
    removedKeys
  };
}

/** 尺寸数组的累计偏移（长度 n+1），用于画布手柄定位 */
export function cumulativeOffsets(sizes: number[]): number[] {
  const offsets = [0];
  for (const size of sizes) offsets.push(offsets[offsets.length - 1] + size);
  return offsets;
}

// ============================================================
// 单元格样式（边框 / 字体 / 背景）
// ============================================================

/** 边框线型（对照 Excel 单元格边框） */
export type ExcelBorderLineStyle = "none" | "solid" | "dashed" | "dotted" | "double";

/** 单边边框：线型 + 粗细（px）+ 颜色；线型 none 表示显式无边框（压制网格线回退） */
export interface ExcelBorderSide {
  style: ExcelBorderLineStyle;
  width: number;
  color: string;
}

/** 单元格四边边框（缺省=未设置，回退网格线） */
export interface ExcelCellBorder {
  top?: ExcelBorderSide;
  right?: ExcelBorderSide;
  bottom?: ExcelBorderSide;
  left?: ExcelBorderSide;
}

/** 单元格字体设置（缺省项继承上层） */
export interface ExcelCellFont {
  size?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
}

/** 单元格级样式：整表默认与单元格覆盖共用同一结构 */
export interface ExcelCellStyle {
  border?: ExcelCellBorder;
  font?: ExcelCellFont;
  background?: string;
  /** 行高适应内容：所在行高随内容自动撑高（设定行高作为最小高度） */
  fitContent?: boolean;
}

/** 按锚点格键（cell-r-c）索引的单元格样式覆盖 */
export type ExcelCellStyleMap = Record<string, ExcelCellStyle>;

/** 某格实际绘制的四边（已做归属移交，相邻格不会重复绘制同一条缝） */
export interface ExcelDrawBorders {
  top?: ExcelBorderSide;
  right?: ExcelBorderSide;
  bottom?: ExcelBorderSide;
  left?: ExcelBorderSide;
}

/** 边框四边名称 */
export const EXCEL_BORDER_SIDES = ["top", "right", "bottom", "left"] as const;
export type ExcelBorderSideName = (typeof EXCEL_BORDER_SIDES)[number];

/** 字号与边框粗细的取值范围 */
export const EXCEL_MIN_FONT_SIZE = 12;
export const EXCEL_MAX_FONT_SIZE = 32;
export const EXCEL_MIN_BORDER_WIDTH = 1;
export const EXCEL_MAX_BORDER_WIDTH = 4;
export const EXCEL_DEFAULT_BORDER_COLOR = "#303133";

/** 边框预设（对照 Excel 边框设置） */
export type ExcelBorderPreset = "none" | "all" | "outline" | "inner" | "innerHorizontal" | "innerVertical";

/** 单边深拷贝 */
function cloneBorderSide(side: ExcelBorderSide): ExcelBorderSide {
  return { style: side.style, width: Number(side.width), color: side.color };
}

function isSameAnchor(a: ExcelCellAnchor | null | undefined, b: ExcelCellAnchor | null | undefined): boolean {
  return !!a && !!b && a.key === b.key;
}

/**
 * 样式合并：override 逐项覆盖 base（边框逐边、字体逐属性、背景整体）。
 * 边框某边显式 style="none" 视作「该缝不画线」，会覆盖下层的设置。
 */
export function mergeExcelCellStyle(
  base?: ExcelCellStyle | null,
  override?: ExcelCellStyle | null
): ExcelCellStyle {
  const result: ExcelCellStyle = {};
  if (base?.background) result.background = base.background;
  if (base?.fitContent) result.fitContent = true;
  if (base?.font) result.font = { ...base.font };
  const border: ExcelCellBorder = {};
  if (base?.border) {
    for (const side of EXCEL_BORDER_SIDES) {
      const value = base.border[side];
      if (value) border[side] = cloneBorderSide(value);
    }
  }
  if (override?.background !== undefined) {
    if (override.background) result.background = override.background;
    else delete result.background;
  }
  if (override?.fitContent !== undefined) {
    if (override.fitContent) result.fitContent = true;
    else delete result.fitContent;
  }
  if (override?.font) {
    const font = { ...(result.font || {}) } as Record<keyof ExcelCellFont, unknown>;
    for (const key of Object.keys(override.font) as (keyof ExcelCellFont)[]) {
      const value = override.font[key];
      if (value === undefined || value === null) continue;
      font[key] = value;
    }
    result.font = font as ExcelCellFont;
  }
  if (override?.border) {
    for (const side of EXCEL_BORDER_SIDES) {
      const value = override.border[side];
      if (value) border[side] = cloneBorderSide(value);
    }
  }
  if (EXCEL_BORDER_SIDES.some(side => border[side])) result.border = border;
  return result;
}

/** 解析某锚点格的有效样式：整表默认 ⊕ 单元格覆盖 */
export function resolveCellStyle(
  tableStyle?: ExcelCellStyle | null,
  cellStyles?: ExcelCellStyleMap | null,
  key?: string
): ExcelCellStyle {
  return mergeExcelCellStyle(tableStyle, key ? cellStyles?.[key] : undefined);
}

/**
 * 每一行是否需要行高适应内容
 *
 * 行高是行的属性：某行内任一锚点格的有效样式声明 fitContent 即整行自适应；
 * 合并块跨到的行一并标记（内容整体撑开）。
 */
export function resolveRowFitFlags(
  grid: Partial<ExcelGridConfig> | null | undefined,
  tableStyle?: ExcelCellStyle | null,
  cellStyles?: ExcelCellStyleMap | null
): boolean[] {
  const config = normalizeExcelGrid(grid);
  const flags: boolean[] = config.rows.map(() => false);
  for (const anchor of resolveExcelCells(config).anchors) {
    if (!resolveCellStyle(tableStyle, cellStyles, anchor.key).fitContent) continue;
    const end = Math.min(flags.length, anchor.r + anchor.rowSpan);
    for (let r = anchor.r; r < end; r++) flags[r] = true;
  }
  return flags;
}

/**
 * 设计态单元格内边距的最小像素值。
 *
 * 单元格被组件占满时，只有内边距这一圈可以点选单元格本身；
 * 设计画布保证这圈不小于 6px，便于选中单元格，运行态仍按配置值渲染。
 */
export const DESIGN_CELL_PADDING_MIN = 6;

/**
 * 把内边距各分量的 px 值抬到不小于 minPx；非 px 分量（如百分比）原样保留。
 * 支持 "4px"、"4px 8px" 这类与 CSS padding 相同的写法，无单位数字按 px 处理。
 */
export function raisePaddingMin(value: string, minPx: number): string {
  const tokens = value.trim().split(/\s+/);
  if (!tokens.length || !tokens[0]) return value;
  return tokens
    .map(token => {
      const match = /^(-?\d+(?:\.\d+)?)(?:px)?$/i.exec(token);
      if (!match) return token;
      return `${Math.max(Number(match[1]), minPx)}px`;
    })
    .join(" ");
}

/**
 * 解析 getComputedStyle(grid).gridTemplateRows 的使用值（如 "40px 120px"）为像素数组。
 *
 * 轨道数与行数不一致、或存在无法解析的轨道（个别浏览器返回 minmax()/repeat() 声明值）时
 * 返回 null，调用方回退到设定行高，避免定位错乱。
 */
export function parseMeasuredRowHeights(
  template: string | null | undefined,
  rowCount: number
): number[] | null {
  if (!template || rowCount <= 0) return null;
  const sizes = template
    .trim()
    .split(/\s+/)
    .map(item => Number.parseFloat(item));
  if (sizes.length !== rowCount || !sizes.every(Number.isFinite)) return null;
  return sizes;
}

/** 接缝样式选取：优先主格自身设置，其次邻格对侧设置，最后回退网格线；显式无边框返回 null */
function resolveEdgeStyle(
  primary?: ExcelBorderSide,
  secondary?: ExcelBorderSide,
  fallback?: ExcelBorderSide | null
): ExcelBorderSide | null {
  const declared = primary ?? secondary;
  if (declared) return declared.style === "none" || !(Number(declared.width) > 0) ? null : declared;
  return fallback && fallback.style !== "none" && Number(fallback.width) > 0 ? fallback : null;
}

/**
 * 计算每个锚点格需要绘制的四边（归属模型）：
 * - 每格只负责自身右边与下边，左/上边移交给左邻/上邻的对应边，相邻缝不会叠粗；
 * - 首行上外框、首列左外框、末行下外框、末列右外框由锚点自身绘制；
 * - 合并块内部的缝不绘制；与邻块的缝取首行/首列的接缝口径；
 * - 未设置的边回退到网格线（fallback 为 null 表示不显示网格线）。
 */
export function resolveCellDrawBorders(
  grid: Partial<ExcelGridConfig> | null | undefined,
  tableStyle?: ExcelCellStyle | null,
  cellStyles?: ExcelCellStyleMap | null,
  fallback?: ExcelBorderSide | null
): Map<string, ExcelDrawBorders> {
  const config = normalizeExcelGrid(grid);
  const rowCount = config.rows.length;
  const colCount = config.cols.length;
  const { anchors } = resolveExcelCells(config);
  const gridFallback = fallback ?? null;

  const anchorOf = new Map<string, ExcelCellAnchor>();
  for (const anchor of anchors) {
    for (let r = anchor.r; r < anchor.r + anchor.rowSpan; r++) {
      for (let c = anchor.c; c < anchor.c + anchor.colSpan; c++) anchorOf.set(cellKey(r, c), anchor);
    }
  }
  const styleOf = new Map<string, ExcelCellStyle>();
  for (const anchor of anchors) styleOf.set(anchor.key, resolveCellStyle(tableStyle, cellStyles, anchor.key));

  const result = new Map<string, ExcelDrawBorders>();
  for (const anchor of anchors) {
    const own = styleOf.get(anchor.key)?.border || {};
    const draw: ExcelDrawBorders = {};
    const rEnd = anchor.r + anchor.rowSpan - 1;
    const cEnd = anchor.c + anchor.colSpan - 1;

    if (anchor.r === 0) {
      const top = resolveEdgeStyle(own.top, undefined, gridFallback);
      if (top) draw.top = top;
    }
    if (anchor.c === 0) {
      const left = resolveEdgeStyle(own.left, undefined, gridFallback);
      if (left) draw.left = left;
    }
    if (rEnd === rowCount - 1) {
      const bottom = resolveEdgeStyle(own.bottom, undefined, gridFallback);
      if (bottom) draw.bottom = bottom;
    }
    if (cEnd === colCount - 1) {
      const right = resolveEdgeStyle(own.right, undefined, gridFallback);
      if (right) draw.right = right;
    }

    if (cEnd < colCount - 1) {
      for (let r = anchor.r; r <= rEnd; r++) {
        const neighbor = anchorOf.get(cellKey(r, cEnd + 1));
        if (!neighbor || isSameAnchor(neighbor, anchor)) continue;
        const right = resolveEdgeStyle(own.right, styleOf.get(neighbor.key)?.border?.left, gridFallback);
        if (right) draw.right = right;
        break;
      }
    }
    if (rEnd < rowCount - 1) {
      for (let c = anchor.c; c <= cEnd; c++) {
        const neighbor = anchorOf.get(cellKey(rEnd + 1, c));
        if (!neighbor || isSameAnchor(neighbor, anchor)) continue;
        const bottom = resolveEdgeStyle(own.bottom, styleOf.get(neighbor.key)?.border?.top, gridFallback);
        if (bottom) draw.bottom = bottom;
        break;
      }
    }

    if (draw.top || draw.right || draw.bottom || draw.left) result.set(anchor.key, draw);
  }
  return result;
}

/**
 * 按预设批量设置矩形区域的边框（对照 Excel 的边框预设），返回新的样式表：
 * - none：清除区域内各边的设置；
 * - all：区域内每个锚点四边全部设为 pen；
 * - outline：仅区域外边界（顶/底/左/右）设为 pen；
 * - inner：区域内部的水平与竖直接缝同时设为 pen（对照 Excel 的「内部」）；
 * - innerHorizontal / innerVertical：仅区域内部的水平/竖直接缝设为 pen。
 * 合并块内部不产生接缝；清除范围为区域内各格所属锚点的四边。
 */
export function applyExcelBorderPreset(
  grid: Partial<ExcelGridConfig> | null | undefined,
  styleMap: ExcelCellStyleMap | null | undefined,
  rect: ExcelRect,
  preset: ExcelBorderPreset,
  pen: ExcelBorderSide
): ExcelCellStyleMap {
  const config = normalizeExcelGrid(grid);
  const { r0, c0, r1, c1 } = normalizeRect(rect);
  const next: ExcelCellStyleMap = { ...(styleMap || {}) };

  const anchorOf = new Map<string, ExcelCellAnchor>();
  for (const anchor of resolveExcelCells(config).anchors) {
    for (let r = anchor.r; r < anchor.r + anchor.rowSpan; r++) {
      for (let c = anchor.c; c < anchor.c + anchor.colSpan; c++) anchorOf.set(cellKey(r, c), anchor);
    }
  }

  const styleKeys = new Set<string>();
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const anchor = anchorOf.get(cellKey(r, c));
      if (anchor) styleKeys.add(anchor.key);
    }
  }

  const writeEdge = (key: string, side: ExcelBorderSideName, value?: ExcelBorderSide): void => {
    const style = mergeExcelCellStyle(next[key], null);
    const border: ExcelCellBorder = { ...(style.border || {}) };
    if (value) border[side] = cloneBorderSide(value);
    else delete border[side];
    if (EXCEL_BORDER_SIDES.some(item => border[item])) style.border = border;
    else delete style.border;
    next[key] = style;
  };

  for (const key of styleKeys) {
    for (const side of EXCEL_BORDER_SIDES) writeEdge(key, side, undefined);
  }

  if (preset === "none") {
    // 显式无线：压制网格线回退
    const blank: ExcelBorderSide = { style: "none", width: 1, color: pen.color };
    for (const key of styleKeys) {
      for (const side of EXCEL_BORDER_SIDES) writeEdge(key, side, blank);
    }
  } else if (preset === "all") {
    for (const key of styleKeys) {
      for (const side of EXCEL_BORDER_SIDES) writeEdge(key, side, pen);
    }
  } else if (preset === "outline") {
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const anchor = anchorOf.get(cellKey(r, c));
        if (!anchor) continue;
        if (r === r0) writeEdge(anchor.key, "top", pen);
        if (r === r1) writeEdge(anchor.key, "bottom", pen);
        if (c === c0) writeEdge(anchor.key, "left", pen);
        if (c === c1) writeEdge(anchor.key, "right", pen);
      }
    }
  } else {
    // inner 同时包含内部横线与内部竖线，两条缝互不重叠
    if (preset === "inner" || preset === "innerHorizontal") {
      for (let r = r0; r < r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const self = anchorOf.get(cellKey(r, c));
          const below = anchorOf.get(cellKey(r + 1, c));
          if (!self || !below || isSameAnchor(self, below)) continue;
          writeEdge(self.key, "bottom", pen);
        }
      }
    }
    if (preset === "inner" || preset === "innerVertical") {
      for (let c = c0; c < c1; c++) {
        for (let r = r0; r <= r1; r++) {
          const self = anchorOf.get(cellKey(r, c));
          const right = anchorOf.get(cellKey(r, c + 1));
          if (!self || !right || isSameAnchor(self, right)) continue;
          writeEdge(self.key, "right", pen);
        }
      }
    }
  }

  for (const key of Object.keys(next)) {
    const style = next[key];
    const hasFont = !!style?.font && Object.keys(style.font).length > 0;
    if (!style || (!style.background && !style.border && !hasFont && !style.fitContent)) delete next[key];
  }
  return next;
}