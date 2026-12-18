import { onBeforeUnmount, ref, type Ref } from "vue";
import type LogicFlow from "@logicflow/core";

/** 左键拖动进入平移的位移阈值（px）：未超过阈值视为点击，超过后才平移并抑制随后产生的 click */
const DRAG_THRESHOLD = 4;

/** 不参与画布平移的目标区域（浮动工具条、滚动条滑块） */
const EXCLUDE_SELECTOR = ".canvas-toolbar,.wf-scrollbar";

interface UseCanvasPanOptions {
  /** LogicFlow 实例 */
  lf: Ref<LogicFlow | null>;
  /** LogicFlow 容器元素 */
  containerRef: Ref<HTMLElement | null>;
  /** 是否只读模式：左键拖动平移仅在只读模式 + 拖动模式激活时生效（中键拖动不受限） */
  readonly: boolean;
}

/**
 * 画布拖动平移：
 * - 中键拖拽（编辑/只读统一）：按下即平移；
 * - 左键拖拽（仅只读 + 拖动模式激活）：位移超过阈值才进入平移，并一次性抑制本次手势
 *   产生的 click，避免平移后误触发节点点选/空白点击；无位移的点击仍透传给画布；
 * - 平移统一走 transformModel.translate，与滚动条/滚轮共享同一坐标体系。
 */
export const useCanvasPan = (options: UseCanvasPanOptions) => {
  const { lf, containerRef, readonly } = options;

  /** 拖动模式开关（由只读态浮动工具条的「拖动」按钮切换） */
  const dragMode = ref(false);
  /** 是否正在拖动平移（驱动手型光标 grab/grabbing） */
  const panning = ref(false);

  /** 事件解绑函数集合（setup 时收集，卸载时统一执行） */
  const cleanups: Array<() => void> = [];

  // 手势状态（无需响应式）
  let panButton = -1; // -1=无手势，0=左键，1=中键
  let moved = false; // 左键是否已超过阈值进入平移
  let suppressNextClick = false; // 平移后拦截一次 click（一次性）
  let startX = 0;
  let startY = 0;
  let lastX = 0;
  let lastY = 0;

  /** 切换拖动模式（仅只读态可用） */
  const toggleDragMode = () => {
    if (readonly) {
      dragMode.value = !dragMode.value;
    }
  };

  /** 复位拖动模式（只读态切换、属性抽屉打开时调用） */
  const resetDragMode = () => {
    dragMode.value = false;
  };

  const onPointerMove = (ev: PointerEvent) => {
    const instance = lf.value;
    if (panButton === -1 || !instance) return;
    // 左键：未超过阈值视为点击，不平移也不抑制 click
    if (panButton === 0 && !moved) {
      if (Math.abs(ev.clientX - startX) < DRAG_THRESHOLD && Math.abs(ev.clientY - startY) < DRAG_THRESHOLD) {
        return;
      }
      moved = true;
      panning.value = true;
      // 平移手势的 down/up 可能落在同一元素上并补发 click，一次性拦截避免误点选
      suppressNextClick = true;
    }
    // 拖动期间阻止浏览器默认的文本选择
    ev.preventDefault();
    instance.graphModel.transformModel.translate(ev.clientX - lastX, ev.clientY - lastY);
    lastX = ev.clientX;
    lastY = ev.clientY;
  };

  const onPointerEnd = () => {
    if (panButton === -1) return;
    panButton = -1;
    moved = false;
    panning.value = false;
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerup", onPointerEnd);
    document.removeEventListener("pointercancel", onPointerEnd);
  };

  const onPointerDown = (ev: PointerEvent) => {
    // 触摸手势由 useCanvasTouchGestures 接管：触摸 pointer 的 button 同样为 0，
    // 若不在此排除，开启拖动模式后单指拖动会被双重平移
    if (ev.pointerType === "touch") return;
    // 新手势起点复位一次性 click 抑制（若上次平移后未产生 click 而残留，在此清理）
    suppressNextClick = false;
    const isMiddle = ev.button === 1;
    const isLeft = ev.button === 0 && readonly && dragMode.value;
    if (!isMiddle && !isLeft) return;
    const target = ev.target as Element | null;
    // 浮动工具条按钮、滚动条滑块上的按下不触发平移
    if (target?.closest?.(EXCLUDE_SELECTOR)) return;

    if (isMiddle) {
      ev.preventDefault();
      // 中键按下即进入平移（无阈值），光标立即反馈
      panning.value = true;
    }
    panButton = ev.button;
    moved = false;
    startX = lastX = ev.clientX;
    startY = lastY = ev.clientY;
    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onPointerEnd);
    document.addEventListener("pointercancel", onPointerEnd);
  };

  /** 平移手势后的一次性 click 拦截（capture 阶段先于 LogicFlow 的点击处理） */
  const onCaptureClick = (ev: MouseEvent) => {
    if (!suppressNextClick) return;
    const container = containerRef.value;
    const target = ev.target as Node | null;
    // 非画布内的 click 不可能来自本次平移手势（如 up 落在画布外），复位残留并放行
    if (!container || !target || !container.contains(target)) {
      suppressNextClick = false;
      return;
    }
    suppressNextClick = false;
    ev.preventDefault();
    ev.stopPropagation();
  };

  /** 在 LogicFlow 实例初始化完成后调用 */
  const setup = () => {
    const container = containerRef.value;
    if (!container) return;
    container.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("click", onCaptureClick, true);
    cleanups.push(() => {
      container.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("click", onCaptureClick, true);
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onPointerEnd);
      document.removeEventListener("pointercancel", onPointerEnd);
    });
  };

  onBeforeUnmount(() => {
    cleanups.forEach(fn => fn());
    cleanups.length = 0;
  });

  return { dragMode, panning, toggleDragMode, resetDragMode, setup };
};
