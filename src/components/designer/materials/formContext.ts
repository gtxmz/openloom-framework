import type { InjectionKey, ComputedRef } from "vue";

/**
 * 表单级禁用状态注入 key（PC 与移动端共用）。
 *
 * 表单容器的 disabled 走框架级联，组件层拿不到，需由容器 provide、字段渲染器 inject；
 * 只读占位清理（applyLockedPlaceholder）也依赖它判定锁定态。
 */
export const FORM_DISABLED_KEY: InjectionKey<ComputedRef<boolean>> = Symbol("form-disabled");
