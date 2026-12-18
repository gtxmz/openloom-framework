import { computed, inject, isRef, type ComputedRef, type InjectionKey, type Ref } from "vue";

/**
 * 运行时动态页面 ID 注入键
 * 由动态页面壳（框架运行时壳 DynamicPage.vue、业务侧自建动态页壳）provide，
 * 供 AI 助手等需要动态页面上下文的运行时组件消费；
 * 设计画布 / 预览弹窗 / demo 壳等无真实动态页面上下文的场景不提供，
 * 消费端 inject 必须带默认值（防设计画布 injection 警告）
 */
export const DYNAMIC_PAGE_ID_KEY: InjectionKey<Ref<string | null> | string | null> = Symbol("dynamicPageId");

/**
 * 获取当前运行时动态页面 ID（统一转字符串，无运行时上下文时返回 null）
 * 须在 setup 中调用
 */
export function useDynamicPageId(): ComputedRef<string | null> {
  const raw = inject(DYNAMIC_PAGE_ID_KEY, null);
  return computed(() => {
    const value = isRef(raw) ? raw.value : raw;
    return value == null || value === "" ? null : String(value);
  });
}
