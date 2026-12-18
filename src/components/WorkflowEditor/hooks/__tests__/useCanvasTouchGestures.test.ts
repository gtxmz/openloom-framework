/**
 * 只读画布触摸手势（useCanvasTouchGestures）的行为测试。
 *
 * 钉住四条口径：
 * 1. 单指位移未达阈值时完全透传，节点点选的 click 不能被拦截；
 * 2. 单指超过阈值后按屏幕增量平移，并一次性拦截手势结束补发的 click；
 * 3. 双指以中点为锚、按绝对比例缩放，且先跟手中点位移；
 * 4. 双指抬起一指后按剩余触点重置基准继续拖动，不再触发点击。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import {
  isDragStarted,
  pinchTargetScale,
  touchDistance,
  touchMidpoint,
  useCanvasTouchGestures
} from "../useCanvasTouchGestures";

/** 事件监听记录器 */
const createListenerHub = () => {
  const listeners: Record<string, Array<(ev: any) => void>> = {};
  return {
    listeners,
    contains: () => true,
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    addEventListener: (type: string, fn: (ev: any) => void) => {
      (listeners[type] ||= []).push(fn);
    },
    removeEventListener: (type: string, fn: (ev: any) => void) => {
      const arr = listeners[type];
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    }
  };
};

const createMockLf = () => {
  const translate = vi.fn();
  const zoom = vi.fn();
  const transformModel = { translate, zoom, SCALE_X: 1, MINI_SCALE_SIZE: 0.2, MAX_SCALE_SIZE: 8 };
  return { lf: { graphModel: { transformModel } }, translate, zoom };
};

/** 构造触摸 pointer 事件 */
const touchEvent = (pointerId: number, clientX: number, clientY: number) => ({
  pointerId,
  pointerType: "touch",
  clientX,
  clientY,
  preventDefault: vi.fn()
});

const clickEvent = () => ({
  target: {},
  preventDefault: vi.fn(),
  stopPropagation: vi.fn()
});

let docHub: ReturnType<typeof createListenerHub>;

beforeEach(() => {
  docHub = createListenerHub();
  vi.stubGlobal("document", docHub);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const setupGestures = () => {
  const { lf, translate, zoom } = createMockLf();
  const container = createListenerHub();
  const gestures = useCanvasTouchGestures({
    lf: ref(lf as any),
    containerRef: ref(container as any),
    enabled: () => true
  });
  gestures.setup();
  return { container, translate, zoom };
};

describe("纯函数", () => {
  it("距离与中点", () => {
    expect(touchDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(touchMidpoint({ x: 0, y: 0 }, { x: 10, y: 20 })).toEqual({ x: 5, y: 10 });
  });

  it("拖动阈值：任一轴达到阈值即视为拖动", () => {
    const start = { x: 100, y: 100 };
    expect(isDragStarted(start, { x: 103, y: 103 })).toBe(false);
    expect(isDragStarted(start, { x: 104, y: 100 })).toBe(true);
    expect(isDragStarted(start, { x: 100, y: 96 })).toBe(true);
  });

  it("捏合比例按区间钳制", () => {
    expect(pinchTargetScale(1, 2, 0.2, 8)).toBe(2);
    expect(pinchTargetScale(1, 100, 0.2, 8), "上限钳制").toBe(8);
    expect(pinchTargetScale(0.3, 0.1, 0.2, 8), "下限钳制").toBe(0.2);
  });
});

describe("单指拖动", () => {
  it("阈值内不平移，click 透传", () => {
    const { container, translate } = setupGestures();
    container.listeners.pointerdown[0](touchEvent(1, 100, 100));
    docHub.listeners.pointermove[0](touchEvent(1, 102, 101));
    expect(translate).not.toHaveBeenCalled();

    docHub.listeners.pointerup[0](touchEvent(1, 102, 101));
    const click = clickEvent();
    docHub.listeners.click[0](click);
    expect(click.preventDefault, "无位移点击必须透传给节点").not.toHaveBeenCalled();
  });

  it("超过阈值按增量平移，并一次性拦截手势后的 click", () => {
    const { container, translate } = setupGestures();
    container.listeners.pointerdown[0](touchEvent(1, 100, 100));
    docHub.listeners.pointermove[0](touchEvent(1, 110, 100));
    expect(translate).toHaveBeenNthCalledWith(1, 10, 0);

    docHub.listeners.pointermove[0](touchEvent(1, 115, 98));
    expect(translate).toHaveBeenNthCalledWith(2, 5, -2);

    docHub.listeners.pointerup[0](touchEvent(1, 115, 98));
    const click = clickEvent();
    docHub.listeners.click[0](click);
    expect(click.preventDefault, "拖动后补发的 click 必须被拦截").toHaveBeenCalled();
    expect(click.stopPropagation).toHaveBeenCalled();

    const nextClick = clickEvent();
    docHub.listeners.click[0](nextClick);
    expect(nextClick.preventDefault, "拦截仅一次性").not.toHaveBeenCalled();
  });
});

describe("双指缩放", () => {
  it("以中点为锚按绝对比例缩放，并跟手中点位移", () => {
    const { container, translate, zoom } = setupGestures();
    container.listeners.pointerdown[0](touchEvent(1, 100, 100));
    container.listeners.pointerdown[0](touchEvent(2, 200, 100));
    // 两指一起下移 20：中点跟随移动，距离不变
    docHub.listeners.pointermove[0](touchEvent(1, 100, 120));
    docHub.listeners.pointermove[0](touchEvent(2, 200, 120));
    expect(translate).toHaveBeenLastCalledWith(0, 10);

    translate.mockClear();
    zoom.mockClear();
    // 两指距离翻倍：SCALE_X=1 → 目标比例 2，锚点为新的中点
    docHub.listeners.pointermove[0](touchEvent(2, 300, 120));
    expect(translate).toHaveBeenLastCalledWith(50, 0);
    expect(zoom).toHaveBeenLastCalledWith(2, [200, 120]);
  });

  it("双指抬起一指后按剩余触点重置基准继续拖动，且不再触发点击", () => {
    const { container, translate } = setupGestures();
    container.listeners.pointerdown[0](touchEvent(1, 100, 100));
    container.listeners.pointerdown[0](touchEvent(2, 200, 100));
    docHub.listeners.pointermove[0](touchEvent(1, 100, 120));
    docHub.listeners.pointermove[0](touchEvent(2, 200, 120));
    docHub.listeners.pointerup[0](touchEvent(2, 200, 120));
    translate.mockClear();

    docHub.listeners.pointermove[0](touchEvent(1, 130, 120));
    expect(translate, "以剩余触点重置基准后按增量平移").toHaveBeenCalledWith(30, 0);

    docHub.listeners.pointerup[0](touchEvent(1, 130, 120));
    const click = clickEvent();
    docHub.listeners.click[0](click);
    expect(click.preventDefault, "多指手势后不得触发节点点击").toHaveBeenCalled();
  });
});
