/**
 * 画布滚动条（useCanvasScrollbar）alignTopLeft 的行为测试。
 *
 * 钉住「恢复默认」视角所依赖的口径：alignTopLeft 将视口左上角对齐到内容包围盒
 * 左上角（含 MARGIN 边距），且为绝对幂等——重复调用不再产生平移（第二次位移为 0），
 * 保证「放大/适应画布/任意平移后点恢复默认」都精确回到初始视角。
 */
import { describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { useCanvasScrollbar } from "../useCanvasScrollbar";

/** 单节点 mock：x/y/width/height 决定内容包围盒；translate 同步更新视口坐标形成闭环 */
const createMockLf = (node: { x: number; y: number; width: number; height: number }, scale = 1) => {
  // 视口左上角对应的画布坐标（随平移变化）
  const state = { vpX: 40, vpY: 30 };
  const translate = vi.fn((dx: number, dy: number) => {
    state.vpX -= dx / scale;
    state.vpY -= dy / scale;
  });
  const tm = {
    SCALE_X: scale,
    SCALE_Y: scale,
    HtmlPointToCanvasPoint: () => [state.vpX, state.vpY],
    translate
  };
  const lf = {
    graphModel: {
      nodes: [node],
      edges: [],
      transformModel: tm
    }
  };
  return { lf, translate, state };
};

describe("alignTopLeft（恢复默认视角的平移部分）", () => {
  it("视口对齐到内容包围盒左上角（含 MARGIN）", () => {
    const { lf, translate, state } = createMockLf({ x: 100, y: 200, width: 64, height: 74 });
    const { alignTopLeft } = useCanvasScrollbar({ lf: ref(lf as any), containerRef: ref(null) });

    alignTopLeft();

    // bounds.minX = 100 - 32 - 60(MARGIN) = 8；bounds.minY = 200 - 37 - 60 = 103
    expect(translate).toHaveBeenCalledWith(40 - 8, 30 - 103);
    expect(state.vpX).toBe(8);
    expect(state.vpY).toBe(103);
  });

  it("幂等：对齐后重复调用不再平移", () => {
    const { lf, translate } = createMockLf({ x: 100, y: 200, width: 64, height: 74 });
    const { alignTopLeft } = useCanvasScrollbar({ lf: ref(lf as any), containerRef: ref(null) });

    alignTopLeft();
    expect(translate).toHaveBeenCalledTimes(1);
    alignTopLeft();
    expect(translate, "第二次调用时已对齐，不应再产生位移").toHaveBeenCalledTimes(1);
  });

  it("缩放非 1 时平移量按 SCALE 换算", () => {
    const { lf, translate } = createMockLf({ x: 100, y: 200, width: 64, height: 74 }, 2);
    const { alignTopLeft } = useCanvasScrollbar({ lf: ref(lf as any), containerRef: ref(null) });

    alignTopLeft();
    // dx = (40 - 8) * 2；dy = (30 - 103) * 2
    expect(translate).toHaveBeenCalledWith(64, -146);
  });
});
