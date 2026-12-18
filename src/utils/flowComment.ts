/**
 * 移动端处理意见的 HTML 拼装与判空。
 *
 * 移动端只提供纯文本 + 图片输入，落库格式必须与 PC 富文本（wangeditor）同构：
 * 文本逐行 `<p>`、每张图单独一段 `<p><img src="…" alt=""></p>`，两端与后端共用同一套渲染与校验口径。
 * 禁止内联 base64（`data:` 会被后端拒绝）。
 */
import { sanitizeHtml } from "@/utils/sanitizeHtml";
import { normalizeFlowComment } from "@/utils/flowRecord";

/** 文本转义（HTML 特殊字符），保证纯文本输入不会破坏段落结构 */
export function escapeFlowCommentText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** 图片地址是否可安全渲染：仅 http(s) 与站内绝对路径（拒绝 data:/javascript:/协议相对地址） */
function isSafeImageUrl(url: string): boolean {
  return /^https?:\/\//i.test(url) || /^\/(?!\/)/.test(url);
}

/**
 * 纯文本 + 图片地址 → 处理意见 HTML（与 PC 富文本输出同构）。
 *
 * @param text 用户输入的纯文本（保留换行）
 * @param imageUrls 已上传图片的访问地址（顺序即展示顺序）
 * @returns 处理意见 HTML；无文字也无图片时返回空串
 */
export function buildFlowCommentHtml(text: string, imageUrls: readonly string[] = []): string {
  const urls = imageUrls.filter(url => !!url && isSafeImageUrl(url));
  const normalized = (text ?? "").replace(/\r\n?/g, "\n");
  if (!normalized.trim() && !urls.length) return "";
  const parts: string[] = [];
  // 纯空白文本不产生空段落（否则纯图片意见会多出一行占位）
  if (normalized.trim()) {
    for (const line of normalized.split("\n")) {
      parts.push(line.trim() ? `<p>${escapeFlowCommentText(line)}</p>` : "<p><br></p>");
    }
  }
  for (const url of urls) {
    parts.push(`<p><img src="${escapeFlowCommentText(url)}" alt=""></p>`);
  }
  return parts.join("");
}

/**
 * 是否含可见文字（退回/作废的后端校验要求）：去标签并还原常见实体后仍有非空白字符。
 *
 * @param html 处理意见 HTML
 */
export function hasFlowCommentText(html?: string | null): boolean {
  const text = (html ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;?/gi, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .trim();
  return text.length > 0;
}

/** 处理意见是否为空（无文字且无图片/表格等媒体） */
export function isEmptyFlowComment(html?: string | null): boolean {
  return !normalizeFlowComment(html);
}

/**
 * 既有意见的只读渲染：统一走消毒后 v-html；纯文本由调用方按 `isRichRecordComment` 补 `pre-wrap`。
 *
 * @param html 处理意见 HTML 或存量纯文本
 */
export function renderFlowComment(html?: string | null): string {
  return html ? sanitizeHtml(html) : "";
}
