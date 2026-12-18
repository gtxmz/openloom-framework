import { getCurrentInstance } from "vue";
import { useUploadContext, type UploadContext } from "@/components/designer/hooks/useUploadContext";
import { getSharePageId } from "@/utils/shareContext";

export const CONTEXT_TYPE_HEADER = "contextType";
export const CONTEXT_ID_HEADER = "contextId";
export const CONTEXT_MODEL_ID_HEADER = "contextModelId";

export type FileContextHeaders = Record<string, string>;

export interface FileContextAxiosOptions {
  headers: FileContextHeaders;
}

/**
 * 读取当前注入的上传上下文，并转换为 axios 请求头。
 * <p>内部使用 inject，仅可在 setup 同步阶段调用；事件/异步回调请改用 {@link buildFileContextHeaders}。</p>
 * 不在受控上传环境中时返回 undefined。
 */
export function getFileContextHeaders(): FileContextAxiosOptions | undefined {
  warnOutsideSetup("getFileContextHeaders");
  const ctx = useUploadContext();
  if (!ctx) return undefined;
  return { headers: buildHeaders(ctx) };
}

/**
 * 把当前上传上下文追加到文件预览/下载 URL 的查询参数中（含分享页ID）。
 * <p>内部使用 inject，仅可在 setup 同步阶段调用；事件/异步回调请改用 {@link buildFileUrl}。</p>
 * 不在受控上传环境中时原样返回 URL。
 */
export function appendFileContextToUrl(url: string): string {
  warnOutsideSetup("appendFileContextToUrl");
  const ctx = useUploadContext();
  return buildFileUrl(url, ctx);
}

/**
 * 构造带文件上下文与分享标识的 URL。
 */
export function buildFileUrl(url: string, ctx: UploadContext | null): string {
  if (!ctx) return appendSharePageId(url);
  const u = new URL(url, window.location.href);
  u.searchParams.set(CONTEXT_TYPE_HEADER, ctx.type);
  u.searchParams.set(CONTEXT_ID_HEADER, ctx.id);
  if (ctx.modelId) {
    u.searchParams.set(CONTEXT_MODEL_ID_HEADER, ctx.modelId);
  }
  return appendSharePageId(u.toString());
}

/**
 * 为 axios 上传/删除/文件名查询请求合并文件上下文请求头。
 * <p>内部使用 inject，仅可在 setup 同步阶段调用；事件/异步回调请改用 {@link buildFileContextHeaders}。</p>
 * 不在受控上传环境中时返回 undefined（调用方可据此阻断上传）。
 */
export function mergeFileContextHeaders(
  baseHeaders?: Record<string, string>
): FileContextAxiosOptions | undefined {
  warnOutsideSetup("mergeFileContextHeaders");
  return buildFileContextHeaders(useUploadContext(), baseHeaders);
}

/**
 * 按给定上下文构造 axios 请求头，可在事件/异步回调中安全使用（不依赖 inject）。
 * 上下文为空时返回 undefined。
 */
export function buildFileContextHeaders(
  ctx: UploadContext | null,
  baseHeaders?: Record<string, string>
): FileContextAxiosOptions | undefined {
  if (!ctx) return undefined;
  return { headers: { ...baseHeaders, ...buildHeaders(ctx) } };
}

function buildHeaders(ctx: UploadContext): FileContextHeaders {
  const headers: FileContextHeaders = {
    [CONTEXT_TYPE_HEADER]: ctx.type,
    [CONTEXT_ID_HEADER]: ctx.id
  };
  if (ctx.modelId) {
    headers[CONTEXT_MODEL_ID_HEADER] = ctx.modelId;
  }
  return headers;
}

/** 运行期护栏：在 setup 之外调用 inject 类工具会静默拿不到上下文，dev 下给出显眼警告 */
function warnOutsideSetup(fnName: string) {
  if (import.meta.env.DEV && !getCurrentInstance()) {
    console.warn(
      `[fileContext] ${fnName}() 在 setup 同步阶段之外调用，inject 已失效，将读不到上传上下文；事件回调请改用 buildFileContextHeaders(ctx) / buildFileUrl(url, ctx)。`
    );
  }
}

function appendSharePageId(url: string): string {
  const pageId = getSharePageId();
  if (!pageId) return url;
  const u = new URL(url, window.location.href);
  u.searchParams.set("sharePageId", pageId);
  return u.toString();
}
