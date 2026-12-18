import { nextTick, onBeforeUnmount, onMounted, watch, type Ref } from "vue";

/** 单个需要按宽度自适应的文本元素 */
export interface FitTextTarget {
  /** 文本元素（被 v-if 移除时可为空，测量时自动跳过） */
  el: Ref<HTMLElement | undefined>;
  /** 缩放下限（px），低于该值仍放不下时由省略号兜底 */
  minSize?: number;
}

/**
 * @description 文本宽度超出容器时按比例缩小字号，空间恢复后回到样式基准字号。
 * 基准字号仍由样式中的高度自适应规则给出，宽度缩放只在其基础上继续缩小
 * @param container 容器元素（监听其宽度变化触发重算）
 * @param targets 需要自适应的文本元素集合
 * @param deps 文本内容或布局状态变化时触发重算的依赖
 */
export const useAutoFitText = (container: Ref<HTMLElement | undefined>, targets: FitTextTarget[], deps: () => unknown) => {
  let observer: ResizeObserver | undefined;
  let lastWidth = 0;

  const fit = () => {
    targets.forEach(({ el, minSize = 10 }) => {
      const node = el.value;
      if (!node || node.clientWidth === 0) return;
      // 先复位到样式基准字号，再按自然宽度与可用宽度之比缩放（避免累计缩小）
      node.style.fontSize = "";
      const base = Number.parseFloat(getComputedStyle(node).fontSize);
      if (!Number.isFinite(base) || base <= 0) return;
      const available = node.clientWidth;
      const natural = node.scrollWidth;
      if (natural <= available) return;
      node.style.fontSize = `${Math.max((base * available) / natural, minSize)}px`;
    });
  };

  onMounted(() => {
    nextTick(fit);
    const node = container.value;
    if (!node) return;
    lastWidth = node.clientWidth;
    observer = new ResizeObserver(() => {
      const width = node.clientWidth;
      // 只响应宽度变化：字号调整引起的高度变化不再触发重算
      if (Math.abs(width - lastWidth) < 0.5) return;
      lastWidth = width;
      fit();
    });
    observer.observe(node);
  });

  watch(deps, () => nextTick(fit), { flush: "post" });

  onBeforeUnmount(() => observer?.disconnect());
};
