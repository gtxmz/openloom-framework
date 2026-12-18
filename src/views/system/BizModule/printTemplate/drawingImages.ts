/**
 * 工作表图片（Univer drawing 插件）解析
 * <p>绘图插件的图片不落 `sheets[sheetId].images`，而是由插件在保存时写进工作簿快照的
 * `resources`：`[{ name: "SHEET_DRAWING_PLUGIN", data: '{"<sheetId>":{"data":{"<drawingId>":ISheetImage},"order":[...]}}' }]`。
 * 打印渲染器不经过 Univer，只能从这里把图片读出来再换算成纸面坐标。</p>
 */

/** 绘图插件在快照 resources 中登记的固定名称 */
export const DRAWING_RESOURCE_NAME = "SHEET_DRAWING_PLUGIN";

/** 单元格锚点（行/列 + 格内像素偏移） */
export interface DrawingAnchor {
  /** 行号（0 起） */
  row: number;
  /** 列号（0 起） */
  column: number;
  /** 行内纵向偏移（px，设计器口径） */
  rowOffset: number;
  /** 列内横向偏移（px，设计器口径） */
  columnOffset: number;
}

/** 打印用图片（已归一为锚点 + 像素尺寸） */
export interface PrintDrawingImage {
  /** 图片标识 */
  id: string;
  /** 所属工作表 */
  sheetId: string;
  /** 图片来源（data URL 或 http(s) URL） */
  source: string;
  /** 锚点：左上角逐行逐列定位 */
  anchor: DrawingAnchor;
  /** 宽（px，设计器口径） */
  width: number;
  /** 高（px，设计器口径） */
  height: number;
  /** 旋转角度（弧度，Univer 口径；0 表示不旋转） */
  angle: number;
}

/** 数值归一：非有限数字回退默认值 */
const toNumber = (value: unknown, fallback = 0): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

/**
 * 解析 resources 里的绘图数据
 * @param data 插件资源 data（JSON 字符串或已解析对象）
 * @returns sheetId → 图片列表；结构不合法时返回空对象
 */
const parseDrawingResource = (data: unknown): Record<string, PrintDrawingImage[]> => {
  const value = typeof data === "string" ? safeParse(data) : data;
  if (!value || typeof value !== "object") return {};
  const images: Record<string, PrintDrawingImage[]> = {};
  Object.entries(value as Record<string, any>).forEach(([sheetId, unit]) => {
    const map = unit?.data;
    if (!map || typeof map !== "object") return;
    const order = Array.isArray(unit?.order) ? (unit.order as string[]) : Object.keys(map);
    order.forEach(id => {
      const image = toPrintableImage(sheetId, String(id), (map as Record<string, any>)[id]);
      if (!image) return;
      (images[sheetId] ??= []).push(image);
    });
  });
  return images;
};

/** JSON 解析（失败返回 null） */
const safeParse = (text: string): any => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/**
 * 单张图片归一化
 * <p>只保留浮于格上的图片（有单元格锚点即可）；缺锚点、缺图源或尺寸非正的一律丢弃，
 * 避免打印出 0×0 的占位块。</p>
 * @param sheetId 工作表 ID
 * @param id 图片标识
 * @param raw 原始 ISheetImage
 * @returns 打印用图片；不可用时为 null
 */
const toPrintableImage = (sheetId: string, id: string, raw: any): PrintDrawingImage | null => {
  if (!raw || typeof raw !== "object") return null;
  const source = typeof raw.source === "string" ? raw.source : "";
  if (!source) return null;
  const from = raw.sheetTransform?.from;
  if (!from) return null;
  const width = toNumber(raw.transform?.width);
  const height = toNumber(raw.transform?.height);
  if (width <= 0 || height <= 0) return null;
  return {
    id,
    sheetId,
    source,
    anchor: {
      row: toNumber(from.row),
      column: toNumber(from.column),
      rowOffset: toNumber(from.rowOffset),
      columnOffset: toNumber(from.columnOffset)
    },
    width,
    height,
    angle: toNumber(raw.transform?.angle)
  };
};

/**
 * 计算图片锚点覆盖的最大行/列
 * <p>渲染器按 maxRow/maxCol 生成输出表格；图片锚在空白行或表格末尾时若不计入范围，
 * 该行不会被渲染，图片在分页阶段找不到落点而被整张丢弃。</p>
 * @param images 工作表图片列表
 * @returns 最大行号与列号（无有效图片时为 -1）
 */
export function measureDrawingExtent(images: PrintDrawingImage[]): { maxRow: number; maxCol: number } {
  let maxRow = -1;
  let maxCol = -1;
  (images ?? []).forEach(image => {
    const row = Math.floor(Number(image.anchor?.row));
    const col = Math.floor(Number(image.anchor?.column));
    if (!Number.isFinite(row) || !Number.isFinite(col) || row < 0 || col < 0) return;
    maxRow = Math.max(maxRow, row);
    maxCol = Math.max(maxCol, col);
  });
  return { maxRow, maxCol };
}

/**
 * 从工作簿快照解析全部图片
 * @param workbook 工作簿快照（`workbook.save()` 的结构）
 * @returns sheetId → 图片列表（按绘图顺序）
 */
export function parseDrawingImages(workbook: any): Record<string, PrintDrawingImage[]> {
  const resources: any[] = Array.isArray(workbook?.resources) ? workbook.resources : [];
  const result: Record<string, PrintDrawingImage[]> = {};
  resources.forEach((resource: any) => {
    const name = String(resource?.name ?? "");
    if (name !== DRAWING_RESOURCE_NAME) return;
    const parsed = parseDrawingResource(resource?.data);
    Object.entries(parsed).forEach(([sheetId, images]) => {
      (result[sheetId] ??= []).push(...images);
    });
  });
  return result;
}
