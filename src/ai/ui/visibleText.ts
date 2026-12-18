/** 零宽字符（不可见但会让 trim() 判为非空） */
const INVISIBLE_CHARS = /[\u200B-\u200D\u2060\uFEFF]/g
/** HTML 注释（Markdown 渲染后不显示任何文字） */
const HTML_COMMENT = /<!--[\s\S]*?-->/g

/**
 * 是否包含可见文字
 * <p>先剔除零宽字符与 HTML 注释再 trim，避免模型只输出不可见内容时仍渲染空框。</p>
 */
export function hasVisibleText(text?: string | null): boolean {
  if (!text) return false
  return text.replace(INVISIBLE_CHARS, '').replace(HTML_COMMENT, '').trim().length > 0
}
