/**
 * 缩放无关节点尺寸量测（scaleAwareNodeMeasure）的行为测试。
 *
 * 钉住四条口径：
 * 1. 屏幕像素必须按累计缩放还原为画布单位（v1 未还原，导致缩放后节点越量越小）；
 * 2. 与当前模型尺寸差异在容差内时不回写，切断「量测→写小→再量测」的收缩反馈环；
 * 3. 内容真实变化（超出容差）仍回写，自动尺寸能力保留；
 * 4. 标题占位高度在量测与比较两侧都要剔除。
 */
import { describe, expect, it, vi } from "vitest";
import { isNodeSizeChanged, measureNodeInGraphUnits, screenToGraphSize } from "../scaleAwareNodeMeasure";

interface MockViewOptions {
  /** getBoundingClientRect 量得的屏幕像素宽度 */
  rectWidth: number;
  /** getBoundingClientRect 量得的屏幕像素高度 */
  rectHeight: number;
  /** 画布缩放比例 */
  scale: number;
  /** 节点模型当前宽度 */
  modelWidth?: number;
  /** 节点模型当前高度 */
  modelHeight?: number;
  /** 节点自定义属性 */
  properties?: Record<string, any>;
  /** 是否提供累计缩放（嵌套画布场景） */
  cumulativeScale?: number;
}

const createMockView = (options: MockViewOptions) => {
  const { rectWidth, rectHeight, scale, modelWidth = 200, modelHeight = 100, properties = {} } = options;
  const model = { width: modelWidth, height: modelHeight, properties, setProperties: vi.fn() };
  const transformModel: Record<string, any> = { SCALE_X: scale, SCALE_Y: scale };
  if (options.cumulativeScale !== undefined) {
    transformModel.getCumulativeScale = () => ({ scaleX: options.cumulativeScale, scaleY: options.cumulativeScale });
  }
  const view = {
    props: { model, graphModel: { transformModel } },
    getComponentContainer: () => ({
      firstElementChild: { getBoundingClientRect: () => ({ width: rectWidth, height: rectHeight }) }
    })
  };
  return { view, model };
};

describe("screenToGraphSize", () => {
  it("按缩放比例把屏幕像素还原为画布单位", () => {
    expect(screenToGraphSize(120, 0.6)).toBe(200);
    expect(screenToGraphSize(200, 1)).toBe(200);
    expect(screenToGraphSize(16, 0.08)).toBe(200);
  });

  it("非法缩放下按 1 处理", () => {
    expect(screenToGraphSize(150, 0)).toBe(150);
    expect(screenToGraphSize(150, -1)).toBe(150);
    expect(screenToGraphSize(150, undefined)).toBe(150);
  });
});

describe("isNodeSizeChanged", () => {
  it("容差内视为未变化", () => {
    expect(isNodeSizeChanged(200.4, 100, 200, 100)).toBe(false);
  });

  it("超出容差视为变化", () => {
    expect(isNodeSizeChanged(220, 100, 200, 100)).toBe(true);
    expect(isNodeSizeChanged(200, 101.5, 200, 100)).toBe(true);
  });
});

describe("measureNodeInGraphUnits", () => {
  it("缩放后量测结果与模型一致时不回写（复现并钉死收缩反馈环）", () => {
    // 模型 200x100，画布缩放到 0.6 时屏幕量得 120x60：换算回画布单位仍是 200x100
    const { view, model } = createMockView({ rectWidth: 120, rectHeight: 60, scale: 0.6 });

    measureNodeInGraphUnits(view);

    expect(model.setProperties).not.toHaveBeenCalled();
  });

  it("极低缩放下像素舍入误差不触发回写", () => {
    // 0.08 缩放时 16px 对应 200 画布单位，±1px 舍入误差落在容差内
    const { view, model } = createMockView({ rectWidth: 16, rectHeight: 8, scale: 0.08 });

    measureNodeInGraphUnits(view);

    expect(model.setProperties).not.toHaveBeenCalled();
  });

  it("内容尺寸真实变化时按画布单位回写", () => {
    // 缩放 0.6 下量得 132x60 → 画布单位 220x100，宽度确实变大
    const { view, model } = createMockView({ rectWidth: 132, rectHeight: 60, scale: 0.6 });

    measureNodeInGraphUnits(view);

    expect(model.setProperties).toHaveBeenCalledWith({ width: 220, height: 100 });
  });

  it("嵌套画布优先使用累计缩放", () => {
    const { view, model } = createMockView({ rectWidth: 120, rectHeight: 60, scale: 0.6, cumulativeScale: 0.3 });

    measureNodeInGraphUnits(view);

    // 120 / 0.3 = 400，与模型 200 差异明显 → 回写
    expect(model.setProperties).toHaveBeenCalledWith({ width: 400, height: 200 });
  });

  it("标题占位高度在量测与比较两侧都剔除", () => {
    // 模型高 128 = 内容 100 + 标题 28；缩放 0.5 时屏幕量得 100x64
    const { view, model } = createMockView({
      rectWidth: 100,
      rectHeight: 64,
      scale: 0.5,
      modelHeight: 128,
      properties: { _showTitle: true, _titleHeight: 28 }
    });

    measureNodeInGraphUnits(view);

    expect(model.setProperties).not.toHaveBeenCalled();
  });

  it("尺寸为 0（容器隐藏）时不量测", () => {
    const { view, model } = createMockView({ rectWidth: 0, rectHeight: 0, scale: 0.6 });

    measureNodeInGraphUnits(view);

    expect(model.setProperties).not.toHaveBeenCalled();
  });
});
