import DOMPurify from "dompurify";

/**
 * 内容型字段统一消毒（前端渲染收口）。
 *
 * <p>与后端 ContentSanitizer（同步维护点A）同口径：写入端「保存即净化」后，本工具在渲染前再做一层收口，
 * 兜住未经过写入净化路径的内容（存量数据、第三方注入、api.setValue 事件脚本动态注入）。
 * 收紧/放宽消毒口径（标签、属性、协议、style 模式）时必须同步修改后端 ContentSanitizer，
 * 否则同一内容在写入态与渲染态两套标准下行为不一致。</p>
 *
 * <p>口径说明：</p>
 * <ul>
 * <li>基线 = DOMPurify 默认白名单（天然移除 script/iframe/object/embed、on* 事件属性、javascript:/vbscript: 协议、
 * style 标签），再显式禁 form/svg/math 标签与后端 jsoup 白名单对齐；</li>
 * <li>style 属性内容用后端同款 DANGEROUS_STYLE 正则二级收口（url()/expression()/position:fixed 等整属性删除）；</li>
 * <li>媒体标签（img/video/audio/source）的 data: 内联资源为 DOMPurify 默认放行项，渲染端保留：
 * 后端写入端会删 data:，此处保留是为存量内联图片（base64）不回退显示，且 data: 在媒体标签上无脚本执行面；</li>
 * <li>a[target] 由 ADD_ATTR 补回（DOMPurify 默认移除），与后端放行的 a[target,rel] 对齐。</li>
 * </ul>
 */

/** 显式禁止清单：前四项 DOMPurify 默认已移除，列出固化口径；form/svg/math 为默认放行项，必须显式禁 */
const FORBID_TAGS = ["script", "style", "iframe", "object", "embed", "form", "svg", "math"];

/** DOMPurify 默认移除 target，补回（与后端放行 a[target,rel] 对齐） */
const ADD_ATTR = ["target"];

/** style 属性二级收口：命中任一模式即删除整个 style 属性（与后端 ContentSanitizer.DANGEROUS_STYLE 同款） */
const DANGEROUS_STYLE =
  /url\s*\(|expression\s*\(|javascript\s*:|vbscript\s*:|@import|behavior\s*:|-moz-binding|position\s*:\s*(?:fixed|absolute)/i;

DOMPurify.addHook("afterSanitizeAttributes", node => {
  const style = node.getAttribute("style");
  if (style && DANGEROUS_STYLE.test(style)) {
    node.removeAttribute("style");
  }
});

/**
 * 消毒 HTML 内容后返回可安全 v-html 渲染的字符串。
 *
 * @param html 原始 HTML（null/undefined/空串返回空串）
 * @returns 净化后的 HTML
 */
export function sanitizeHtml(html: string | null | undefined): string {
  if (!html) return "";
  return DOMPurify.sanitize(html, { FORBID_TAGS, ADD_ATTR });
}
