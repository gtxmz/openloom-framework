import { onBeforeUnmount, type Ref } from "vue";
import type LogicFlow from "@logicflow/core";

/**
 * 触摸手势的拖动判定阈值（px）：
 * 单指位移小于该值视为点击，不拦截原生 click，保证 LogicFlow 的 node:click 正常触发。
 */
export const TOUCH_DRAG_THRESHOLD = 4;

/** 屏幕坐标点 */
export interface TouchPoint {
  x: number;
  y: number;
}

/** 两点距离 */
export const touchDistance = (a: TouchPoint, b: TouchPoint): number => Math.hypot(a.x - b.x, a.y - b.y);

/** 两点中点（捏合缩放的锚点） */
export const touchMidpoint = (a: TouchPoint, b: TouchPoint): TouchPoint => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2
});

/** 位移是否已达拖动阈值（任一轴超阈值即视为拖动） */
export const isDragStarted = (start: TouchPoint, current: TouchPoint, threshold = TOUCH_DRAG_THRESHOLD): boolean =>
  Math.abs(current.x - start.x) >= threshold || Math.abs(current.y - start.y) >= threshold;

/**
 * 捏合缩放的目标比例：当前比例 × 两指距离变化比，并钳制在 LogicFlow 的缩放区间内。
 *
 * <p>LogicFlow 的 zoom 参数是「绝对比例」而非倍数，故此处直接算出目标值；
 * 超出区间时钳制到边界，避免 zoom 内部直接放弃本次缩放导致手势空转。</p>
 */
export const pinchTargetScale = (currentScale: number, ratio: number, minZoom: number, maxZoom: number): number =>
  Math.min(maxZoom, Math.max(minZoom, currentScale * ratio));

interface UseCanvasTouchGesturesOptions {
  /** LogicFlow 实例 */
  lf: Ref<LogicFlow | null>;
  /** LogicFlow 容器元素（手势与坐标换算的基准） */
  containerRef: Ref<HTMLElement | null>;
  /** 是否启用：只在只读查看 + 显式开启触摸手势时生效 */
  enabled: () => boolean;
}

/**
 * 只读画布的触摸手势：单指拖动平移、双指捏合缩放。
 *
 * <p>实现要点：</p>
 * <ul>
 *   <li>单指位移未达阈值时不拦截任何事件，让浏览器合成 click 由 LogicFlow 触发节点点选；</li>
 *   <li>超过阈值后按屏幕像素增量调用 transformModel.translate，并抑制本次手势结束时的一次 click；</li>
 *   <li>双指先按中点位移平移，再以中点为锚、传入「绝对比例」调用 transformModel.zoom，
 *       与 fitView 的坐标口径保持一致；</li>
 *   <li>单指手势不 setPointerCapture：capture 会把 click 目标改到容器，破坏节点命中。</li>
 * </ul>
 */
export const useCanvasTouchGestures = (options: UseCanvasTouchGesturesOptions) => {
  const { lf, containerRef, enabled } = options;

  /** 当前按下的触点（pointerId → 容器内坐标） */
  const pointers = new Map<number, TouchPoint>();
  let mode: "none" | "pan" | "pinch" = "none";
  let start: TouchPoint = { x: 0, y: 0 };
  let last: TouchPoint = { x: 0, y: 0 };
  /** 是否已进入平移（超过阈值） */
  let dragging = false;
  /** 本次手势出现过双指：结束后一律抑制点击 */
  let multiTouched = false;
  /** 一次性 click 抑制（拖动后浏览器仍可能补发 click） */
  let suppressNextClick = false;
  /** 上一帧的双指快照 */
  let pinchPrev = { distance: 0, mid: { x: 0, y: 0 } };
  let moveBound = false;

  /** 相对容器左上角的坐标 */
  const localOf = (ev: PointerEvent): TouchPoint => {
    const rect = containerRef.value?.getBoundingClientRect();
    return { x: ev.clientX - (rect?.left ?? 0), y: ev.clientY - (rect?.top ?? 0) };
  };

  /** 取前两个触点（三指及以上只响应前两指） */
  const activePair = (): [TouchPoint, TouchPoint] | null => {
    const list = Array.from(pointers.values());
    return list.length >= 2 ? [list[0], list[1]] : null;
  };

  const snapshotPair = () => {
    const pair = activePair();
    if (!pair) return { distance: 0, mid: { x: 0, y: 0 } };
    return { distance: touchDistance(pair[0], pair[1]), mid: touchMidpoint(pair[0], pair[1]) };
  };

  const onPointerMove = (ev: PointerEvent) => {
    if (!pointers.has(ev.pointerId)) return;
    const instance = lf.value;
    if (!instance) return;
    const transform = instance.graphModel.transformModel;
    const point = localOf(ev);
    pointers.set(ev.pointerId, point);

    if (mode === "pan") {
      if (!dragging) {
        if (!isDragStarted(start, point)) return;
        dragging = true;
        suppressNextClick = true;
      }
      ev.preventDefault();
      transform.translate(point.x - last.x, point.y - last.y);
      last = point;
      return;
    }

    if (mode === "pinch") {
      const next = snapshotPair();
      if (!next.distance || pinchPrev.distance <= 0) {
        pinchPrev = next;
        return;
      }
      ev.preventDefault();
      // 先跟手中点位移，再以中点为锚缩放，避免捏合时画面漂移
      transform.translate(next.mid.x - pinchPrev.mid.x, next.mid.y - pinchPrev.mid.y);
      const target = pinchTargetScale(
        transform.SCALE_X,
        next.distance / pinchPrev.distance,
        transform.MINI_SCALE_SIZE,
        transform.MAX_SCALE_SIZE
      );
      transform.zoom(target, [next.mid.x, next.mid.y]);
      pinchPrev = next;
    }
  };

  const unbindMove = () => {
    if (!moveBound) return;
    moveBound = false;
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerup", onPointerUp);
    document.removeEventListener("pointercancel", onPointerCancel);
  };

  const onPointerEnd = () => {
    if (pointers.size === 0) {
      if (multiTouched) suppressNextClick = true;
      mode = "none";
      dragging = false;
      multiTouched = false;
      pinchPrev = { distance: 0, mid: { x: 0, y: 0 } };
      unbindMove();
      return;
    }
    if (pointers.size === 1) {
      // 双指抬起一指：转回单指并以剩余触点重置基准，避免误判为点击或产生跳变
      const [remaining] = Array.from(pointers.values());
      mode = "pan";
      dragging = false;
      multiTouched = true;
      start = { ...remaining };
      last = { ...remaining };
      return;
    }
    mode = "pinch";
    pinchPrev = snapshotPair();
  };

  function onPointerUp(ev: PointerEvent) {
    if (!pointers.has(ev.pointerId)) return;
    pointers.delete(ev.pointerId);
    onPointerEnd();
  }

  function onPointerCancel(ev: PointerEvent) {
    if (!pointers.has(ev.pointerId)) return;
    pointers.delete(ev.pointerId);
    onPointerEnd();
  }

  /** 拖动/捏合后的一次性 click 拦截（capture 阶段先于 LogicFlow 的节点点击处理） */
  const onCaptureClick = (ev: MouseEvent) => {
    if (!suppressNextClick) return;
    const container = containerRef.value;
    const target = ev.target as Node | null;
    if (!container || !target || !container.contains(target)) {
      suppressNextClick = false;
      return;
    }
    suppressNextClick = false;
    ev.preventDefault();
    ev.stopPropagation();
  };

  const onPointerDown = (ev: PointerEvent) => {
    if (!enabled() || ev.pointerType !== "touch") return;
    suppressNextClick = false;
    pointers.set(ev.pointerId, localOf(ev));

    if (pointers.size === 1) {
      mode = "pan";
      dragging = false;
      multiTouched = false;
      start = localOf(ev);
      last = { ...start };
    } else if (pointers.size === 2) {
      mode = "pinch";
      multiTouched = true;
      dragging = false;
      pinchPrev = snapshotPair();
    }

    if (!moveBound) {
      moveBound = true;
      document.addEventListener("pointermove", onPointerMove, { passive: false });
      document.addEventListener("pointerup", onPointerUp);
      document.addEventListener("pointercancel", onPointerCancel);
    }
  };

  /** 在 LogicFlow 实例初始化完成后调用 */
  const setup = () => {
    const container = containerRef.value;
    if (!container) return;
    container.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("click", onCaptureClick, true);
  };

  onBeforeUnmount(() => {
    containerRef.value?.removeEventListener("pointerdown", onPointerDown);
    document.removeEventListener("click", onCaptureClick, true);
    unbindMove();
    pointers.clear();
  });

  return { setup };
};
