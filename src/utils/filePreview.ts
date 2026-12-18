import http from "@/api/index";
import { buildFileContextHeaders } from "@/utils/fileContext";
import type { UploadContext } from "@/components/designer/hooks/useUploadContext";

/** 预览承载端：PC 用 pdf 模式（可选中文字），移动端用图片模式（不依赖浏览器 PDF 能力） */
export type PreviewPlatform = "pc" | "mobile";

/** 预览未启用时的统一提示文案 */
export const PREVIEW_DISABLED_TIP = "文件在线预览未启用，请联系管理员配置预览服务";

let enabledPromise: Promise<boolean> | null = null;

/**
 * 查询文件在线预览是否已启用，模块级缓存，同一页面多个上传组件只发一次请求。
 * 请求失败不缓存结果，下次调用会重试，避免配置补齐后仍被判为未启用。
 */
export function isPreviewEnabled(): Promise<boolean> {
  if (!enabledPromise) {
    enabledPromise = http
      .post<boolean>("/common/previewConfig")
      .then(res => ((res as any)?.data ?? res) === true)
      .catch(() => {
        enabledPromise = null;
        return false;
      });
  }
  return enabledPromise;
}

/**
 * 向后端签发文件的在线预览地址，并按承载端追加 Office 渲染模式。
 * 权限校验由后端在签发前完成，前端不自行拼接源地址与 Base64。
 *
 * @param id 文件ID
 * @param ctx 文件上下文，为空时后端会拒绝
 * @param platform 承载端，决定 officePreviewType 取 pdf 还是 image
 */
export async function fetchPreviewUrl(
  id: string,
  ctx: UploadContext | null,
  platform: PreviewPlatform
): Promise<string> {
  const res = await http.post<string>("/common/previewUrl", { id }, buildFileContextHeaders(ctx));
  const url = ((res as any)?.data ?? res) as string;
  if (!url) throw new Error("未获取到文件预览地址");
  // 后端返回的地址已含 ?url=<双重编码后的源地址>，此处直接追加，避免 URL 对象重新编码破坏 Base64
  return `${url}${url.includes("?") ? "&" : "?"}officePreviewType=${platform === "mobile" ? "image" : "pdf"}`;
}