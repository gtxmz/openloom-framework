/**
 * 打印模板图片资源处理
 * <p>模板以 base64 存图（快照 resources 与版本快照都会各存一份），单图过大会把模板 JSON 撑大，
 * 因此在插入前统一缩放并压缩：超过最大边长按比例缩放，统一转 JPEG（带透明通道的图保留 PNG）。</p>
 */

/** 图片允许的最大边长（px）：按屏幕 96dpi 口径，800px 打印到 A4 整宽仍清晰 */
export const IMAGE_MAX_SIDE = 800;

/** 压缩后的目标质量（仅 JPEG） */
export const IMAGE_QUALITY = 0.85;

/** 单张图片的 data URL 体积上限（字节），超过则继续降质 */
export const IMAGE_MAX_BYTES = 1.5 * 1024 * 1024;

/** 图片尺寸 */
export interface ImageSize {
  /** 宽（px） */
  width: number;
  /** 高（px） */
  height: number;
}

/** 插入后的图片资源 */
export interface PreparedImage extends ImageSize {
  /** data URL（base64） */
  dataUrl: string;
  /** 原始文件名（仅日志与提示用） */
  name: string;
}

/**
 * 按最长边等比缩放
 * <p>小于上限时原样返回，不放大，避免小图被插值糊化。</p>
 * @param width 原始宽
 * @param height 原始高
 * @param maxSide 最长边上限
 * @returns 缩放后的尺寸（取整，最小 1px）
 */
export function fitImageSize(width: number, height: number, maxSide = IMAGE_MAX_SIDE): ImageSize {
  const safeWidth = Math.max(1, Math.round(width) || 1);
  const safeHeight = Math.max(1, Math.round(height) || 1);
  const longest = Math.max(safeWidth, safeHeight);
  if (longest <= maxSide) return { width: safeWidth, height: safeHeight };
  const ratio = maxSide / longest;
  return {
    width: Math.max(1, Math.round(safeWidth * ratio)),
    height: Math.max(1, Math.round(safeHeight * ratio))
  };
}

/**
 * 估算 data URL 的二进制体积
 * <p>base64 每 4 个字符编码 3 字节，末尾可能有 1~2 个填充字符，这里按填充位扣减。</p>
 * @param dataUrl data URL 或纯 base64
 * @returns 估算字节数
 */
export function estimateDataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.includes(",") ? dataUrl.slice(dataUrl.indexOf(",") + 1) : dataUrl;
  if (!base64) return 0;
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

/** 读取文件为 data URL */
const readFileAsDataUrl = (file: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("读取图片失败"));
    reader.readAsDataURL(file);
  });

/** 加载图片元素 */
const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("图片解析失败"));
    image.src = src;
  });

/**
 * 把画布内容压到体积上限内
 * <p>先按质量 0.85 输出 JPEG，仍超限则逐级降质（最低 0.5）；仍超限则按 0.8 比例继续缩小边长。</p>
 * @param canvas 源画布
 * @param name 文件名
 * @returns 压缩后的资源
 */
const compressCanvas = async (canvas: HTMLCanvasElement, name: string): Promise<PreparedImage> => {
  let quality = IMAGE_QUALITY;
  let dataUrl = canvas.toDataURL("image/jpeg", quality);
  while (estimateDataUrlBytes(dataUrl) > IMAGE_MAX_BYTES && quality > 0.5) {
    quality = Math.max(0.5, quality - 0.1);
    dataUrl = canvas.toDataURL("image/jpeg", quality);
  }
  let workCanvas = canvas;
  while (estimateDataUrlBytes(dataUrl) > IMAGE_MAX_BYTES && workCanvas.width > 120) {
    const nextWidth = Math.max(120, Math.round(workCanvas.width * 0.8));
    const nextHeight = Math.max(1, Math.round((nextWidth / workCanvas.width) * workCanvas.height));
    const scaled = document.createElement("canvas");
    scaled.width = nextWidth;
    scaled.height = nextHeight;
    scaled.getContext("2d")?.drawImage(workCanvas, 0, 0, nextWidth, nextHeight);
    workCanvas = scaled;
    dataUrl = workCanvas.toDataURL("image/jpeg", 0.8);
  }
  return { dataUrl, width: workCanvas.width, height: workCanvas.height, name };
};

/**
 * 读取并压缩本地图片文件
 * <p>PNG 先原样输出一次：文件本身不超限就保留透明通道；超限再走 JPEG 压缩。</p>
 * @param file 用户选择的图片文件
 * @returns 可直接写入模板的图片资源
 */
export async function prepareImageFile(file: File): Promise<PreparedImage> {
  const raw = await readFileAsDataUrl(file);
  const image = await loadImage(raw);
  const size = fitImageSize(image.naturalWidth || image.width, image.naturalHeight || image.height);
  if (size.width === (image.naturalWidth || image.width) && estimateDataUrlBytes(raw) <= IMAGE_MAX_BYTES) {
    return { dataUrl: raw, width: size.width, height: size.height, name: file.name };
  }
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) return { dataUrl: raw, width: size.width, height: size.height, name: file.name };
  // JPEG 没有 alpha 通道：先铺白底，避免透明区压成黑块
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, size.width, size.height);
  context.drawImage(image, 0, 0, size.width, size.height);
  return compressCanvas(canvas, file.name);
}

/**
 * 校验图片文件类型
 * @param file 用户选择的文件
 * @returns 是图片返回 true
 */
export function isImageFile(file: File): boolean {
  return file.type.startsWith("image/");
}
