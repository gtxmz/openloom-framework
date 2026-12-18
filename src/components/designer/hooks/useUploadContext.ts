import { computed, inject, provide, unref, type InjectionKey, type App, type ComputedRef, type Ref } from "vue";

/**
 * 上传组件业务上下文类型。
 * <p>工作流视图以流程实例为入口，实际文件归属由后端反查数据行；
 * 普通动态页面（含匿名分享页）以页面ID为入口。</p>
 */
export type UploadContextType = "FLOW" | "BIZ_DATA" | "BIZ_DATA_DRAFT" | "PAGE";

export interface UploadContext {
  type: UploadContextType;
  id: string;
  modelId?: string;
  /** 只读上下文：可预览/下载，禁止上传与删除（业务列表单元格按行注入时使用） */
  readonly?: boolean;
}

export const UPLOAD_CONTEXT_KEY: InjectionKey<UploadContext | Ref<UploadContext | null> | null> = Symbol("uploadContext");

/**
 * 在当前组件提供上传上下文，供下层 upload / imageUpload 组件读取。
 * 可传入响应式对象，子组件会自动解包。
 */
export function provideUploadContext(ctx: UploadContext | Ref<UploadContext | null> | null) {
  provide(UPLOAD_CONTEXT_KEY, ctx);
}

/**
 * 读取上层提供的上传上下文快照（仅在 setup 同步阶段调用有效）。
 * <p>事件回调、异步回调中 inject 已失效，请改用 {@link useUploadContextRef} 在 setup 期取引用、回调期读 .value。</p>
 */
export function useUploadContext(): UploadContext | null {
  return useUploadContextRef().value;
}

/**
 * 在 setup 期读取上传上下文并保留响应式引用，供事件回调、异步回调读取。
 * <p>inject 只在 setup/render 阶段有效；本函数只在该阶段调用一次，返回的 computed 可在任意时机读取。</p>
 */
export function useUploadContextRef(): ComputedRef<UploadContext | null> {
  const injected = inject(UPLOAD_CONTEXT_KEY, null);
  return computed(() => unref(injected) ?? null);
}

/**
 * 应用级安装：在全局 app 上提供默认 null，避免组件未命中 provide 时报 injection 警告。
 */
export function installUploadContextDefault(app: App) {
  app.provide(UPLOAD_CONTEXT_KEY, null);
}
