/**
 * 画布浮层（流程状态图例 / 浮动工具栏）的几何常量（屏幕像素）。
 *
 * <p>状态图例高度与竖排工具栏宽度共用 {@link OVERLAY_SIZE}，两块浮层厚度一致；
 * 画布内容的避让留白也由这几个常量推导，样式与画布几何因此只有一处数值来源。</p>
 */

/** 浮层距画布左上边缘的距离 */
export const OVERLAY_OFFSET = 12;

/** 浮层厚度：状态图例高度 = 竖排工具栏宽度 */
export const OVERLAY_SIZE = 40;

/** 浮层之间、浮层与画布内容之间的间距 */
export const OVERLAY_GAP = 8;

/**
 * 计算画布初始视图需要让出的左上角留白。
 *
 * <p>图例占据左上角横向区域，工具栏紧贴图例下方沿左侧竖排：
 * 工具栏存在时需要让出左侧，图例存在时需要让出顶部（内容从图例下沿起排，不再被压住）。</p>
 *
 * @param hasLegend  是否显示流程状态图例
 * @param hasToolbar 是否显示浮动工具栏
 * @returns 屏幕像素为单位的留白；未显示对应浮层时该方向为 0
 */
export const resolveOverlayInset = (
  hasLegend: boolean,
  hasToolbar: boolean
): { left: number; top: number } => ({
  left: hasToolbar ? OVERLAY_OFFSET + OVERLAY_SIZE + OVERLAY_GAP : 0,
  top: hasLegend ? OVERLAY_OFFSET + OVERLAY_SIZE + OVERLAY_GAP : 0
});
