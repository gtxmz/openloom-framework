/**
 * 业务字段图片
 * <p>平台的图片/附件字段保存的是文件 ID（单值 ID 或数组字段），不是可直接渲染的地址；
 * 打印模板里用一个专用占位符 `[IMG:字段]`（明细字段写 `[IMG:子表.字段]`）声明「这一格画图片」，
 * 渲染时把文件 ID 换成同源预览地址，按单元格宽度等比缩放后输出 &lt;img&gt;。</p>
 */

/** 业务图片占位符（含 IMG: 前缀的完整占位符） */
const IMAGE_PLACEHOLDER_RE = /^\[IMG:([^\]]+)\]$/;

/** 平台通用的文件预览/下载路径 */
export const FILE_PREVIEW_PATH = "/api/common/file";

/** 图片地址上下文（打印数据的归属信息，用于后端校验文件是否属于该业务数据） */
export interface ImageUrlContext {
  /** 业务数据 ID（主表行 ID） */
  dataId?: string | number;
  /** 数据模型 ID */
  modelId?: string | number;
}

/**
 * 解析业务图片占位符
 * <p>只识别整格文本形式的 `[IMG:xxx]`，与普通字段占位符 `[xxx]` 互不干扰。</p>
 * @param text 单元格文本
 * @returns 字段引用（主表字段 key 或「子表.字段」）；不是图片占位符时返回 null
 */
export function parseImagePlaceholder(text: string): string | null {
  if (!text) return null;
  const match = String(text).trim().match(IMAGE_PLACEHOLDER_RE);
  return match ? match[1].trim() : null;
}

/**
 * 构造图片占位符文本
 * @param fieldRef 字段引用（主表字段 key 或「子表.字段」）
 * @returns 占位符文本
 */
export function buildImagePlaceholder(fieldRef: string): string {
  return `[IMG:${fieldRef}]`;
}

/**
 * 是否像平台文件 ID
 * <p>业务表的文件 ID 是雪花号（长整型）；这里只做宽松判断，避免把明显不是 ID 的文本拼成图片地址。</p>
 * @param value 字段值
 * @returns 是文件 ID 返回 true
 */
function looksLikeFileId(value: string): boolean {
  return /^\d{6,}$/.test(value);
}

/**
 * 构造平台文件预览地址
 * <p>打印 iframe 与宿主同源，Cookie 鉴权可直接生效；上下文参数供后端校验文件归属。</p>
 * @param fileId 文件 ID
 * @param context 数据归属
 * @returns 预览地址
 */
export function buildFilePreviewUrl(fileId: string, context: ImageUrlContext = {}): string {
  const params = new URLSearchParams({ id: fileId, attachment: "false", contextType: "BIZ_DATA" });
  if (context.dataId !== undefined && context.dataId !== null && context.dataId !== "") {
    params.set("contextId", String(context.dataId));
  }
  if (context.modelId !== undefined && context.modelId !== null && context.modelId !== "") {
    params.set("contextModelId", String(context.modelId));
  }
  return `${FILE_PREVIEW_PATH}?${params.toString()}`;
}

/**
 * 把字段值展开成字符串列表
 * <p>支持数组字段（已反序列化的 List）、JSON 数组字符串、以及多文件逗号拼接的存量值。</p>
 * @param value 字段值
 * @returns 非空字符串列表
 */
function collectRawValues(value: unknown): string[] {
  if (value === null || value === undefined || value === "") return [];
  if (Array.isArray(value)) {
    return value.flatMap(item => collectRawValues(item));
  }
  if (typeof value === "object") {
    // 兼容 { id, name } 形态的文件对象
    const id = (value as Record<string, unknown>).id ?? (value as Record<string, unknown>).fileId;
    return id === undefined || id === null ? [] : collectRawValues(id);
  }
  const text = String(value).trim();
  if (!text) return [];
  if (text.startsWith("[") && text.endsWith("]")) {
    try {
      return collectRawValues(JSON.parse(text));
    } catch {
      // 非法 JSON：按普通文本处理
    }
  }
  // 存量多文件值可能用逗号拼接：只有每一段都像文件 ID 时才拆，
  // 否则会把 data URL（base64 里有逗号）与带查询参数的网址切坏
  if (text.includes(",")) {
    const parts = text.split(",").map(part => part.trim()).filter(Boolean);
    if (parts.length > 1 && parts.every(looksLikeFileId)) return parts;
  }
  return [text];
}

/**
 * 收集工作簿里出现的图片字段引用
 * <p>扫描所有工作表的单元格文本，取出 `[IMG:字段]` 里的字段引用；供设计期预览给这些字段
 * 补上模拟图片，避免预览出现空白格。重复引用只返回一次，按首次出现顺序。</p>
 * @param workbook 工作簿快照
 * @returns 字段引用列表（主表字段 key 或「子表.字段」）
 */
export function collectImageFieldRefs(workbook: any): string[] {
  const refs: string[] = [];
  const seen = new Set<string>();
  Object.values(workbook?.sheets ?? {}).forEach((sheet: any) => {
    Object.values(sheet?.cellData ?? {}).forEach((row: any) => {
      Object.values(row ?? {}).forEach((cell: any) => {
        const raw = typeof cell === "object" && cell !== null ? cell.v ?? cell.f : cell;
        if (typeof raw !== "string") return;
        const ref = parseImagePlaceholder(raw);
        if (!ref || seen.has(ref)) return;
        seen.add(ref);
        refs.push(ref);
      });
    });
  });
  return refs;
}

/**
 * 字段值 → 图片地址列表
 * <p>已是 data URL / http(s) / 站内绝对路径的值原样输出（兼容存了完整地址的字段）；
 * 其余按文件 ID 拼同源预览地址。明显不是文件 ID 的值直接丢弃，避免打印出坏图。</p>
 * @param value 字段值（文件 ID、ID 数组或地址）
 * @param context 数据归属
 * @returns 可渲染的图片地址
 */
export function buildImageUrls(value: unknown, context: ImageUrlContext = {}): string[] {
  return collectRawValues(value)
    .map(item => {
      if (/^(data:image\/|https?:\/\/|\/)/i.test(item)) return item;
      return looksLikeFileId(item) ? buildFilePreviewUrl(item, context) : "";
    })
    .filter(Boolean);
}
