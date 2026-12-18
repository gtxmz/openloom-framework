import { inject, onActivated, provide, ref, watch, type InjectionKey, type Ref } from "vue";

/**
 * 页面重新可见信号（每个 keep-alive wrapper 实例一份，多页签同时缓存时互不干扰）
 */
export const PAGE_ACTIVATION_KEY: InjectionKey<Ref<number>> = Symbol("openloom:pageActivation");

/**
 * 提供页面重新可见信号：只能在移动端布局中 keep-alive 直接子组件（wrapper）的 setup 内调用。
 *
 * wrapper 同步挂载，首次 activated 必然发生在挂载期（首屏数据由 mounted 负责，此处跳过）；
 * 之后每次从全屏详情页返回或切回底部页签，计数 +1。放在 layout 根会误伤所有缓存页，故下沉到 wrapper。
 *
 * @returns 激活计数（消费端通过 usePageActivation 订阅）
 */
export function providePageActivation(): Ref<number> {
  const tick = ref(0);
  provide(PAGE_ACTIVATION_KEY, tick);
  let firstActivation = true;
  onActivated(() => {
    if (firstActivation) {
      firstActivation = false;
      return;
    }
    tick.value++;
  });
  return tick;
}

/**
 * 订阅页面重新可见信号并在重新可见时执行刷新。
 *
 * 无注入（PC、设计画布、隔离预览）时静默不生效；异步物料收不到挂载那次 activated，
 * 所以不能用组件内自建计数判断首次，统一由 wrapper 的信号兜住。
 *
 * @param onReactivate 页面重新可见时执行的回调
 * @param enabled 是否允许执行（设计态/占位态返回 false）
 */
export function usePageActivation(onReactivate: () => void, enabled: () => boolean = () => true): void {
  const tick = inject(PAGE_ACTIVATION_KEY, null);
  if (!tick) return;
  watch(tick, () => {
    if (enabled()) onReactivate();
  });
}
