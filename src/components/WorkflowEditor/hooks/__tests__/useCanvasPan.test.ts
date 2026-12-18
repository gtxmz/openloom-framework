/**
 * 画布拖动平移（useCanvasPan）的行为测试。
 *
 * 钉住三条口径：
 * 1. 只读态左键拖动：位移超过 4px 阈值才平移，且平移手势产生的 click 必须被
 *    一次性拦截——否则松开鼠标会误触发节点点选/空白点击；
 * 2. 无位移点击（阈值内）完全透传，不拦截 click；
 * 3. 中键拖动不受拖动模式限制、无阈值立即平移；浮动工具条/滚动条上的按下不触发平移。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { useCanvasPan } from "../useCanvasPan";

/** 事件监听记录器（容器与 document 共用结构，测试通过 listeners 手动派发） */
const createListenerHub = () => {
  const listeners: Record<string, Array<(ev: any) => void>> = {};
  return {
    listeners,
    contains: () => true,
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
  return { lf: { graphModel: { transformModel: { translate } } }, translate };
};

/** 构造 pointer 事件对象 */
const pointerEvent = (overrides: Record<string, unknown> = {}) => ({
  button: 0,
  clientX: 0,
  clientY: 0,
  target: { closest: () => null },
  preventDefault: vi.fn(),
  ...overrides
});

/** 构造 click 事件对象 */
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

/** 装配一个 hook 实例（默认只读） */
const setupPan = (readonly = true) => {
  const { lf, translate } = createMockLf();
  const container = createListenerHub();
  const pan = useCanvasPan({ lf: ref(lf as any), containerRef: ref(container as any), readonly });
  return { pan, container, translate };
};

describe("只读态左键拖动平移", () => {
  it("位移未超过阈值视为点击：不平移、不拦截 click", () => {
    const { pan, container, translate } = setupPan();
    pan.toggleDragMode();
    pan.setup();

    container.listeners.pointerdown[0](pointerEvent({ clientX: 100, clientY: 100 }));
    docHub.listeners.pointermove[0](pointerEvent({ clientX: 102, clientY: 101 }));
    expect(translate).not.toHaveBeenCalled();

    docHub.listeners.pointerup[0](pointerEvent());
    const click = clickEvent();
    docHub.listeners.click[0](click);
    expect(click.preventDefault, "无位移点击必须透传给画布").not.toHaveBeenCalled();
  });

  it("超过阈值后按增量平移，并一次性拦截随后的 click", () => {
    const { pan, container, translate } = setupPan();
    pan.toggleDragMode();
    pan.setup();

    container.listeners.pointerdown[0](pointerEvent({ clientX: 100, clientY: 100 }));
    docHub.listeners.pointermove[0](pointerEvent({ clientX: 110, clientY: 100 }));
    expect(translate).toHaveBeenNthCalledWith(1, 10, 0);
    docHub.listeners.pointermove[0](pointerEvent({ clientX: 115, clientY: 98 }));
    expect(translate).toHaveBeenNthCalledWith(2, 5, -2);

    docHub.listeners.pointerup[0](pointerEvent());
    const click = clickEvent();
    docHub.listeners.click[0](click);
    expect(click.preventDefault, "平移后补发的 click 必须被拦截").toHaveBeenCalled();
    expect(click.stopPropagation).toHaveBeenCalled();

    const nextClick = clickEvent();
    docHub.listeners.click[0](nextClick);
    expect(nextClick.preventDefault, "拦截仅一次性，不吞后续点击").not.toHaveBeenCalled();
  });

  it("拖动模式未激活时左键按下不平移", () => {
    const { pan, container, translate } = setupPan();
    pan.setup();
    container.listeners.pointerdown[0](pointerEvent({ clientX: 100, clientY: 100 }));
    // 未进入手势：document 不应注册 move 监听（安全调用兜底断言）
    docHub.listeners.pointermove?.[0]?.(pointerEvent({ clientX: 120, clientY: 100 }));
    expect(translate).not.toHaveBeenCalled();
  });

  it("非只读态下拖动模式不可激活", () => {
    const { pan } = setupPan(false);
    pan.toggleDragMode();
    expect(pan.dragMode.value).toBe(false);
  });
});

describe("中键拖动与目标排除", () => {
  it("中键按下即平移（无阈值，不受拖动模式影响）", () => {
    const { pan, container, translate } = setupPan();
    pan.setup();
    container.listeners.pointerdown[0](pointerEvent({ button: 1, clientX: 100, clientY: 100 }));
    expect(pan.panning.value).toBe(true);

    docHub.listeners.pointermove[0](pointerEvent({ clientX: 103, clientY: 100 }));
    expect(translate).toHaveBeenCalledWith(3, 0);

    docHub.listeners.pointerup[0](pointerEvent({ button: 1 }));
    expect(pan.panning.value).toBe(false);
  });

  it("浮动工具条/滚动条上的按下不触发平移", () => {
    const { pan, container, translate } = setupPan();
    pan.toggleDragMode();
    pan.setup();
    container.listeners.pointerdown[0](
      pointerEvent({
        clientX: 100,
        clientY: 100,
        target: { closest: (sel: string) => (sel.includes("canvas-toolbar") ? {} : null) }
      })
    );
    // 目标被排除：不应进入手势、不注册 move 监听（安全调用兜底断言）
    docHub.listeners.pointermove?.[0]?.(pointerEvent({ clientX: 120, clientY: 100 }));
    expect(translate).not.toHaveBeenCalled();
  });
});
