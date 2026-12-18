import { VueNodeView } from "@logicflow/vue-node-registry";

/**
 * 尺寸回写容差（画布单位）。
 *
 * <p>极低缩放比（移动端 fitView 可能到 0.08）下，屏幕像素四舍五入误差会被放大十余倍，
 * 容差内视为内容尺寸未变化，避免节点宽高在量测与渲染之间来回抖动。</p>
 */
export const NODE_SIZE_TOLERANCE = 1;

/**
 * 屏幕像素尺寸换算为画布单位尺寸。
 *
 * @param screenSize getBoundingClientRect() 量得的屏幕像素尺寸（已包含画布缩放）
 * @param scale      画布累计缩放比例，非法值（0/负数/undefined）按 1 处理
 * @returns 四舍五入后的画布单位尺寸
 */
export const screenToGraphSize = (screenSize: number, scale?: number): number =>
  Math.round(screenSize / (scale && scale > 0 ? scale : 1));

/**
 * 判断量测尺寸是否需要回写到节点模型。
 *
 * @param width         量测得到的画布单位宽度
 * @param height        量测得到的画布单位高度（已剔除标题占位）
 * @param currentWidth  节点模型当前宽度
 * @param currentHeight 节点模型当前高度（已剔除标题占位）
 * @param tolerance     变化容差，默认 {@link NODE_SIZE_TOLERANCE}
 * @returns 超出容差返回 true（需要回写），否则 false
 */
export const isNodeSizeChanged = (
  width: number,
  height: number,
  currentWidth: number,
  currentHeight: number,
  tolerance: number = NODE_SIZE_TOLERANCE
): boolean => Math.abs(width - currentWidth) > tolerance || Math.abs(height - currentHeight) > tolerance;

/** 读取画布累计缩放比例（嵌套画布取父级累积值），拿不到时回退到 1 */
const resolveScale = (graphModel: any): { scaleX: number; scaleY: number } => {
  const tm = graphModel?.transformModel;
  const cumulative = typeof tm?.getCumulativeScale === "function" ? tm.getCumulativeScale() : null;
  const scaleX = cumulative?.scaleX ?? tm?.SCALE_X ?? 1;
  const scaleY = cumulative?.scaleY ?? tm?.SCALE_Y ?? 1;
  return {
    scaleX: typeof scaleX === "number" && scaleX > 0 ? scaleX : 1,
    scaleY: typeof scaleY === "number" && scaleY > 0 ? scaleY : 1
  };
};

/**
 * 以画布单位量测节点内容尺寸并回写节点模型。
 *
 * <p>上游 @logicflow/vue-node-registry 的 measureAndUpdate 直接把 getBoundingClientRect()
 * 的屏幕像素当作画布单位写入 properties.width/height。节点内容又是 width/height:100%
 * 跟随模型尺寸，于是画布一旦缩放（fitView 或缩放按钮），尺寸就被写小，
 * 内容随之变小，再次量测更小……形成几何级收缩，节点最终缩成一个点。</p>
 *
 * <p>此处除以累计缩放还原为画布单位，并只在超出容差时回写，切断该反馈环。</p>
 *
 * @param view VueNodeView 实例（仅依赖 getComponentContainer 与 props.model/graphModel）
 */
export const measureNodeInGraphUnits = (view: any): void => {
  try {
    const root = view?.getComponentContainer?.();
    if (!root) return;
    const target = root.firstElementChild || root;
    const rect = target.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;

    const model = view.props?.model;
    const graphModel = view.props?.graphModel;
    if (!model || !graphModel) return;

    const { scaleX, scaleY } = resolveScale(graphModel);
    const properties = model.properties ?? {};
    const titleHeight = properties._showTitle
      ? typeof properties._titleHeight === "number"
        ? properties._titleHeight
        : 28
      : 0;

    const width = screenToGraphSize(rect.width, scaleX);
    const height = screenToGraphSize(rect.height, scaleY) - titleHeight;
    if (width <= 0 || height <= 0) return;

    const currentHeight = (typeof model.height === "number" ? model.height : 0) - titleHeight;
    if (!isNodeSizeChanged(width, height, model.width, currentHeight)) return;

    model.setProperties({ width, height });
  } catch {
    // 量测失败不应影响画布渲染（与上游保持一致的静默处理）
  }
};

/** 是否已完成原型打补丁（幂等安装） */
let installed = false;

/**
 * 安装缩放无关的节点尺寸量测，替换 vue-node-registry 的私有 startResizeObserver。
 *
 * <p>上游把该方法声明为 private，且内部 measureAndUpdate 是构造器中的实例箭头函数，
 * 无法通过继承覆盖，故按原型替换；注册库在本项目内仅由工作流画布使用。</p>
 *
 * <p>ResizeObserver 只在布局尺寸变化时回调（CSS transform 缩放不触发），
 * 因此每次回调先做一帧合并再量测即可，不需要额外节流。</p>
 */
export const applyScaleAwareNodeMeasure = (): void => {
  if (installed) return;
  installed = true;

  (VueNodeView.prototype as any).startResizeObserver = function (this: any) {
    const root = this.getComponentContainer?.();
    if (!root) return;
    // 无 ResizeObserver 时上游会退化为 window.resize 监听，同样按屏幕像素量测，不如不监听
    if (typeof window === "undefined" || typeof window.ResizeObserver !== "function") return;

    this.__resizeObserver = new window.ResizeObserver(() => {
      if (this.__resizeRafId) cancelAnimationFrame(this.__resizeRafId);
      this.__resizeRafId = requestAnimationFrame(() => {
        this.__resizeRafId = undefined;
        measureNodeInGraphUnits(this);
      });
    });
    this.__resizeObserver.observe(root.firstElementChild || root);
  };
};
