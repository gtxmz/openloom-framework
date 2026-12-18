/**
 * 复制文本到剪贴板（代码块只读层与编辑层共用）
 *
 * <p>优先 async Clipboard API；非安全上下文、旧 WebView 或权限被拒时降级
 * `execCommand("copy")`，结果统一返回布尔值，由调用方原地反馈。</p>
 */
export async function copyText(text: string): Promise<boolean> {
  const value = text ?? "";
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // 权限被拒或非安全上下文，继续走降级分支
  }
  return fallbackCopy(value);
}

function fallbackCopy(value: string): boolean {
  if (typeof document === "undefined") return false;
  const textarea = document.createElement("textarea");
  try {
    textarea.value = value;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "0";
    textarea.style.left = "0";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, value.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    textarea.remove();
    return false;
  }
}
