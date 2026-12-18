/**
 * AI回答内嵌图片标记的还原工具（三端共享单一实现）。
 *
 * <p>与后端 AiImageMarkUtils 同口径（同步维护点）：标记形如 [img:N]，N 为该消息引用配图平铺序（第1张为1），
 * 平铺序 = references 顺序下每篇引用的 images 依次展开。渲染管线 =
 * sanitizeHtml(renderImageMarks(md.render(content), images, buildUrl))，还原在消毒前执行，DOMPurify 兜底。</p>
 *
 * <p>边界口径：</p>
 * <ul>
 * <li>完整标记：序号在 [1, images.length] 内替换为图片；越界（模型幻觉、用户伪造、分块重叠残留）静默删除；</li>
 * <li>数字中断的半截标记：数字后既非数字也非 ] 的形态删除（流式中间态不显示残缺标记）；</li>
 * <li>末尾未成形的标记前缀：[、[i、[im、[img、[img: 到达 HTML 标签或文本末尾时删除；</li>
 * <li>外链图片仅接受 http(s):// 协议，其余协议删除标记不渲染。</li>
 * </ul>
 */

/** 完整标记（捕获序号数字） */
const MARK_PATTERN = /\[img:(\d+)]/g;

/** 数字中断的半截标记（序号数字后既不是数字也不是右方括号） */
const BROKEN_MARK_PATTERN = /\[img:\d+(?![\d\]])/g;

/** 末尾未成形的标记前缀（无序号数字，仅前缀形态到达 HTML 标签或文本末尾） */
const TAIL_PREFIX_PATTERN = /\[i?m?g?:?(?=<|$)/g;

/** 内嵌图片的块级样式（独占一行使前后文字自动换行；v-html 内容不受 scoped 样式约束，用行内样式保证三端视觉一致） */
const INLINE_IMAGE_STYLE = "display:block;max-width:100%;max-height:360px;border-radius:4px;margin:8px 0;";

/**
 * 把 HTML 中的图片标记还原为图片标签（调用方随后仍过 sanitizeHtml 消毒）。
 *
 * @param html 原始 HTML（markdown 渲染产物；null/undefined/空串返回空串）
 * @param images 该消息引用配图的平铺列表（序号 N 对应第 N 张）
 * @param buildUrl 内嵌图片（source=EMBED）的地址构造器
 * @returns 还原后的 HTML
 */
export function renderImageMarks(
  html: string | null | undefined,
  images: AiChatReferenceImage[] | null | undefined,
  buildUrl: (image: AiChatReferenceImage) => string
): string {
  if (!html) return "";
  const list = images || [];
  const replaced = html.replace(MARK_PATTERN, (_match, digits: string) => {
    const index = Number(digits);
    if (!Number.isInteger(index) || index < 1 || index > list.length) return "";
    const image = list[index - 1];
    const src = resolveImageSrc(image, buildUrl);
    if (!src) return "";
    return `<img src="${escapeAttr(src)}" alt="${escapeAttr(image.name || "")}" class="ai-inline-image" style="${INLINE_IMAGE_STYLE}" />`;
  });
  return replaced.replace(BROKEN_MARK_PATTERN, "").replace(TAIL_PREFIX_PATTERN, "");
}

/**
 * 剥离文本中的图片标记（含半截标记，供引用摘要展示使用）。
 *
 * @param text 待处理文本（null/undefined/空串返回空串）
 * @returns 剥离后的文本
 */
export function stripImageMarks(text: string | null | undefined): string {
  if (!text) return "";
  return text.replace(MARK_PATTERN, "").replace(BROKEN_MARK_PATTERN, "").replace(TAIL_PREFIX_PATTERN, "");
}

/**
 * 解析单张引用图片的展示地址：外链仅接受 http(s)://，内嵌图片经构造器读取。
 *
 * @param image 引用配图
 * @param buildUrl 内嵌图片的地址构造器
 * @returns 图片地址（不可展示时返回空串）
 */
function resolveImageSrc(image: AiChatReferenceImage, buildUrl: (image: AiChatReferenceImage) => string): string {
  if (image.source === "URL") {
    return /^https?:\/\//i.test(image.url || "") ? String(image.url) : "";
  }
  if (!image.imageId) return "";
  return buildUrl(image);
}

/**
 * HTML 属性值转义。
 *
 * @param value 原始值
 * @returns 转义后的值
 */
function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/'/g, "&#39;");
}
