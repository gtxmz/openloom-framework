import { onBeforeUnmount, reactive, type Ref } from "vue";
import type LogicFlow from "@logicflow/core";

/** 内容包围盒外边距（画布坐标），让用户可以滚动到内容之外一小段距离 */
const MARGIN = 60;
/** 滑块最小尺寸（相对轨道的比例），避免内容远大于视口时滑块过窄无法抓取 */
const MIN_THUMB = 0.08;

/** 单条滚动条的状态：size/pos 均为相对轨道的比例（0~1） */
interface ScrollbarState {
  visible: boolean;
  /** 滑块尺寸占轨道的比例 */
  size: number;
  /** 滑块起点占轨道的比例 */
  pos: number;
}

interface UseCanvasScrollbarOptions {
  lf: Ref<LogicFlow | null>;
  containerRef: Ref<HTMLElement | null>;
  /**
   * 画布左上角被宿主浮层（状态图例 / 浮动工具栏）占据的留白（屏幕像素）。
   * 初始对齐与钳制时据此保证内容不落在留白区内，避免被浮层遮挡。
   */
  getInset?: () => { left: number; top: number };
}

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

/**
 * 画布滚动条：
 * LogicFlow 画布是与容器等大的 SVG（无限画布），无法用原生 overflow 滚动，
 * 这里实现覆盖式滚动条，与 transformModel（缩放/平移）双向同步：
 * - 内容范围由节点/连线包围盒计算；
 * - 内容超出可视区域时显示对应方向滚动条，滑块大小/位置按"可视区/内容区"比例映射；
 * - 拖动滑块调用 transformModel.translate() 平移画布；
 * - 画布变换（graph:transform）或结构变化（history:change）后重算滑块。
 *
 * 坐标关系（见 TransformModel.js）：html = canvas * SCALE + TRANSLATE，
 * translate(x, y) 参数为 HTML 像素增量，TRANSLATE_X += x（内容随 TRANSLATE 增大而右移）。
 */
export const useCanvasScrollbar = (options: UseCanvasScrollbarOptions) => {
  const { lf, containerRef, getInset } = options;

  const hBar = reactive<ScrollbarState>({ visible: false, size: 0, pos: 0 });
  const vBar = reactive<ScrollbarState>({ visible: false, size: 0, pos: 0 });

  /** 事件解绑函数集合（setup 时收集，卸载时统一执行） */
  const cleanups: Array<() => void> = [];
  let resizeObserver: ResizeObserver | null = null;

  /**
   * 计算所有内容（节点 + 连线折点）的包围盒，四周加 MARGIN，
   * 左上角再补足宿主浮层留白；无内容时返回 null。
   */
  const computeContentBounds = (): { minX: number; minY: number; maxX: number; maxY: number } | null => {
    const instance = lf.value;
    if (!instance) return null;

    const nodes = instance.graphModel.nodes as any[];
    const edges = instance.graphModel.edges as any[];
    if (nodes.length === 0 && edges.length === 0) return null;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let hasContent = false;

    for (const node of nodes) {
      const halfW = (node.width || 0) / 2;
      const halfH = (node.height || 0) / 2;
      minX = Math.min(minX, node.x - halfW);
      maxX = Math.max(maxX, node.x + halfW);
      minY = Math.min(minY, node.y - halfH);
      maxY = Math.max(maxY, node.y + halfH);
      hasContent = true;
    }

    for (const edge of edges) {
      const points = edge.pointsList as Array<{ x: number; y: number }> | undefined;
      if (points && points.length > 0) {
        for (const pt of points) {
          minX = Math.min(minX, pt.x);
          maxX = Math.max(maxX, pt.x);
          minY = Math.min(minY, pt.y);
          maxY = Math.max(maxY, pt.y);
          hasContent = true;
        }
      }
    }

    if (!hasContent) return null;

    // 浮层留白按屏幕像素定义，需换算为画布单位。MARGIN 已提供一部分留白，
    // 这里只补足差额，保证内容距视口左上边缘不少于留白像素数。
    const inset = getInset?.() ?? { left: 0, top: 0 };
    const tm = instance.graphModel.transformModel as any;
    const extraX = inset.left > 0 ? Math.max(0, inset.left / (tm.SCALE_X || 1) - MARGIN) : 0;
    const extraY = inset.top > 0 ? Math.max(0, inset.top / (tm.SCALE_Y || 1) - MARGIN) : 0;

    return {
      minX: minX - MARGIN - extraX,
      minY: minY - MARGIN - extraY,
      maxX: maxX + MARGIN,
      maxY: maxY + MARGIN
    };
  };

  /** 重算两条滚动条的显隐、滑块大小与位置 */
  const refresh = () => {
    const instance = lf.value;
    const container = containerRef.value;
    if (!instance || !container) return;

    const bounds = computeContentBounds();
    if (!bounds) {
      hBar.visible = false;
      vBar.visible = false;
      return;
    }

    const tm = instance.graphModel.transformModel as any;
    const containerW = container.clientWidth;
    const containerH = container.clientHeight;
    if (containerW <= 0 || containerH <= 0) return;

    // 可视区域换算为画布坐标
    const [vpMinX, vpMinY] = tm.HtmlPointToCanvasPoint([0, 0]);
    const [vpMaxX, vpMaxY] = tm.HtmlPointToCanvasPoint([containerW, containerH]);

    // 横向
    const contentW = bounds.maxX - bounds.minX;
    const vpW = vpMaxX - vpMinX;
    if (vpW >= contentW) {
      hBar.visible = false;
    } else {
      hBar.visible = true;
      hBar.size = clamp(vpW / contentW, MIN_THUMB, 1);
      const scrollRange = contentW - vpW;
      const offset = vpMinX - bounds.minX;
      hBar.pos = clamp(offset / scrollRange, 0, 1) * (1 - hBar.size);
    }

    // 纵向
    const contentH = bounds.maxY - bounds.minY;
    const vpH = vpMaxY - vpMinY;
    if (vpH >= contentH) {
      vBar.visible = false;
    } else {
      vBar.visible = true;
      vBar.size = clamp(vpH / contentH, MIN_THUMB, 1);
      const scrollRange = contentH - vpH;
      const offset = vpMinY - bounds.minY;
      vBar.pos = clamp(offset / scrollRange, 0, 1) * (1 - vBar.size);
    }
  };

  /**
   * 创建滑块拖动处理器。
   * axis="x" 处理横向，axis="y" 处理纵向。
   * 拖动采用增量式平移并钳制在 [0, scrollRange] 内，视口不会被拖出内容包围盒。
   */
  const createThumbDragHandler = (axis: "x" | "y") => {
    let dragging = false;
    let lastClient = 0;
    let slideRange = 0;
    let scrollRange = 0;
    let contentMin = 0;

    const onPointerMove = (ev: PointerEvent) => {
      if (!dragging) return;
      const instance = lf.value;
      if (!instance || slideRange <= 0) return;
      const tm = instance.graphModel.transformModel as any;

      const client = axis === "x" ? ev.clientX : ev.clientY;
      const dPx = client - lastClient;
      lastClient = client;

      // 滑块像素位移 → 视口画布坐标位移
      const dCanvas = (dPx / slideRange) * scrollRange;

      // 当前视口边界相对内容起点的偏移
      const [vpMinX, vpMinY] = tm.HtmlPointToCanvasPoint([0, 0]);
      const curOffset = (axis === "x" ? vpMinX : vpMinY) - contentMin;

      const targetOffset = clamp(curOffset + dCanvas, 0, scrollRange);
      const deltaCanvas = targetOffset - curOffset;
      if (deltaCanvas === 0) return;

      // 视口右/下移 deltaCanvas（画布单位）= 内容左/上移，对应 HTML 像素增量取负
      const scale = axis === "x" ? tm.SCALE_X : tm.SCALE_Y;
      const deltaHtml = deltaCanvas * scale;
      if (axis === "x") {
        tm.translate(-deltaHtml, 0);
      } else {
        tm.translate(0, -deltaHtml);
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      try {
        (ev.currentTarget as HTMLElement).releasePointerCapture(ev.pointerId);
      } catch {
        // 忽略
      }
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onPointerUp);
    };

    return (ev: PointerEvent) => {
      // 仅左键
      if (ev.button !== 0) return;
      const instance = lf.value;
      const container = containerRef.value;
      if (!instance || !container) return;

      const bounds = computeContentBounds();
      if (!bounds) return;
      const tm = instance.graphModel.transformModel as any;

      const trackPx = axis === "x" ? container.clientWidth : container.clientHeight;
      const bar = axis === "x" ? hBar : vBar;
      const thumbPx = bar.size * trackPx;
      slideRange = trackPx - thumbPx;
      if (slideRange <= 0) return;

      const [vpMinX, vpMinY] = tm.HtmlPointToCanvasPoint([0, 0]);
      const [vpMaxX, vpMaxY] = tm.HtmlPointToCanvasPoint([container.clientWidth, container.clientHeight]);
      if (axis === "x") {
        scrollRange = bounds.maxX - bounds.minX - (vpMaxX - vpMinX);
        contentMin = bounds.minX;
      } else {
        scrollRange = bounds.maxY - bounds.minY - (vpMaxY - vpMinY);
        contentMin = bounds.minY;
      }
      if (scrollRange <= 0) return;

      dragging = true;
      lastClient = axis === "x" ? ev.clientX : ev.clientY;
      try {
        (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
      } catch {
        // 忽略
      }
      document.addEventListener("pointermove", onPointerMove);
      document.addEventListener("pointerup", onPointerUp);
      // 防止拖动时触发文本选择/框选
      ev.preventDefault();
      ev.stopPropagation();
    };
  };

  const onHThumbPointerDown = createThumbDragHandler("x");
  const onVThumbPointerDown = createThumbDragHandler("y");

  /**
   * 按滚轮增量平移视口，带内容边界钳制（到顶/到底/到左/到右后不再继续滚动）。
   * 只读模式下滚轮上下滚动画布时调用。
   * @param deltaX 水平滚轮增量（HTML 像素，正=向右滚动）
   * @param deltaY 垂直滚轮增量（HTML 像素，正=向下滚动）
   */
  const scrollByDelta = (deltaX: number, deltaY: number) => {
    const instance = lf.value;
    if (!instance) return;
    const bounds = computeContentBounds();
    if (!bounds) return;
    const tm = instance.graphModel.transformModel as any;

    const [vpMinX, vpMinY] = tm.HtmlPointToCanvasPoint([0, 0]);
    const [vpMaxX, vpMaxY] = tm.HtmlPointToCanvasPoint([
      containerRef.value?.clientWidth || 0,
      containerRef.value?.clientHeight || 0
    ]);

    let dxHtml = 0;
    let dyHtml = 0;

    // 横向：滚轮下/右滚 → 视口右移（deltaX > 0）
    if (deltaX !== 0) {
      const vpW = vpMaxX - vpMinX;
      const contentW = bounds.maxX - bounds.minX;
      if (vpW < contentW) {
        const scrollRange = contentW - vpW;
        const curOffset = vpMinX - bounds.minX;
        const dCanvas = deltaX / tm.SCALE_X;
        const targetOffset = clamp(curOffset + dCanvas, 0, scrollRange);
        dxHtml = (targetOffset - curOffset) * tm.SCALE_X;
      }
    }

    // 纵向：滚轮下滚（deltaY > 0）→ 视口下移
    if (deltaY !== 0) {
      const vpH = vpMaxY - vpMinY;
      const contentH = bounds.maxY - bounds.minY;
      if (vpH < contentH) {
        const scrollRange = contentH - vpH;
        const curOffset = vpMinY - bounds.minY;
        const dCanvas = deltaY / tm.SCALE_Y;
        const targetOffset = clamp(curOffset + dCanvas, 0, scrollRange);
        dyHtml = (targetOffset - curOffset) * tm.SCALE_Y;
      }
    }

    // 视口右/下移 = 内容左/上移，translate 参数取负
    if (dxHtml !== 0 || dyHtml !== 0) {
      tm.translate(-dxHtml, -dyHtml);
    }
  };

  /**
   * 将视口对齐到内容包围盒左上角（保持当前缩放，仅平移）。
   * 初始渲染/重新加载数据后调用，避免画布左侧、上部出现大片空白。
   * 效果与将滚动条拖到最左/最上端一致（包围盒已含 MARGIN 边距与浮层留白）。
   */
  const alignTopLeft = () => {
    const instance = lf.value;
    if (!instance) return;
    const bounds = computeContentBounds();
    if (!bounds) return;
    const tm = instance.graphModel.transformModel as any;
    // 当前视口左上角对应的画布坐标
    const [vpMinX, vpMinY] = tm.HtmlPointToCanvasPoint([0, 0]);
    // 目标：视口左上角与内容包围盒左上角重合。
    // 由 html = canvas * SCALE + TRANSLATE 推导，平移量 = (当前视口边界 - 目标边界) * SCALE
    const dx = (vpMinX - bounds.minX) * tm.SCALE_X;
    const dy = (vpMinY - bounds.minY) * tm.SCALE_Y;
    if (dx !== 0 || dy !== 0) {
      tm.translate(dx, dy);
    }
  };

  /**
   * 将视口钳制到内容包围盒的有效范围内（每个轴独立处理）：
   * - 该方向内容放得下 → 对齐到内容左上角（消除该方向全部空白）；
   * - 该方向内容超出 → 钳制 offset 到 [0, scrollRange]（消除底部/右侧空白）。
   *
   * 场景：
   * 1. 窗口最大化后内容完全放得下 → 两轴均对齐左上角（滚动条消失且视口不滞留右下角）；
   * 2. 仅拉高窗口（内容横向仍超出、纵向放得下）→ 纵向对齐顶部，横向不动，
   *    避免下方空出大片区域且滚轮上滚时产生跳动。
   */
  const clampViewportToBounds = () => {
    const instance = lf.value;
    const container = containerRef.value;
    if (!instance || !container) return;
    const bounds = computeContentBounds();
    if (!bounds) return;
    const tm = instance.graphModel.transformModel as any;
    const [vpMinX, vpMinY] = tm.HtmlPointToCanvasPoint([0, 0]);
    const [vpMaxX, vpMaxY] = tm.HtmlPointToCanvasPoint([container.clientWidth, container.clientHeight]);

    let dx = 0;
    let dy = 0;

    // X 轴
    const contentW = bounds.maxX - bounds.minX;
    const vpW = vpMaxX - vpMinX;
    if (vpW >= contentW) {
      // 放得下 → 视口左边界对齐内容左边界
      dx = (vpMinX - bounds.minX) * tm.SCALE_X;
    } else {
      // 放不下 → 钳制 offset 到 [0, scrollRange]，超出部分平移回来
      const scrollRange = contentW - vpW;
      const offset = vpMinX - bounds.minX;
      const clamped = clamp(offset, 0, scrollRange);
      if (clamped !== offset) {
        dx = (offset - clamped) * tm.SCALE_X;
      }
    }

    // Y 轴
    const contentH = bounds.maxY - bounds.minY;
    const vpH = vpMaxY - vpMinY;
    if (vpH >= contentH) {
      dy = (vpMinY - bounds.minY) * tm.SCALE_Y;
    } else {
      const scrollRange = contentH - vpH;
      const offset = vpMinY - bounds.minY;
      const clamped = clamp(offset, 0, scrollRange);
      if (clamped !== offset) {
        dy = (offset - clamped) * tm.SCALE_Y;
      }
    }

    if (dx !== 0 || dy !== 0) {
      tm.translate(dx, dy);
    }
  };

  /** 在 LogicFlow 实例初始化完成后调用 */
  const setup = () => {
    const instance = lf.value;
    const container = containerRef.value;
    if (!instance || !container) return;

    instance.on("graph:transform", refresh);
    instance.on("history:change", refresh);
    instance.on("graph:rendered", refresh);
    // 每次渲染新数据（初始加载/导入/切换流程）后，视口对齐内容左上角，
    // 避免默认 TRANSLATE=0 导致左侧/上部出现大片空白
    instance.on("graph:rendered", alignTopLeft);
    cleanups.push(() => {
      instance.off("graph:transform", refresh);
      instance.off("history:change", refresh);
      instance.off("graph:rendered", refresh);
      instance.off("graph:rendered", alignTopLeft);
    });

    resizeObserver = new ResizeObserver(() => {
      // 先钳制视口（消除窗口变大后某方向多出的空白），再刷新滚动条状态
      clampViewportToBounds();
      refresh();
    });
    resizeObserver.observe(container);

    // 初次渲染后立即计算一次
    refresh();
  };

  onBeforeUnmount(() => {
    cleanups.forEach(fn => fn());
    cleanups.length = 0;
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
  });

  return { hBar, vBar, onHThumbPointerDown, onVThumbPointerDown, scrollByDelta, alignTopLeft, setup };
};
