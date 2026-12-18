/**
 * 生成式正交路由（registerSmartEdge 纯函数部分）的行为测试。
 *
 * 钉住五条口径：
 * 1. 首末点一律由锚点（含扇出偏移）派生，导出坐标与画面一致；
 * 2. 首段沿锚点外法线引出、末段沿法线反向进入；
 * 3. 严格正交、无零长段、无三点共线；
 * 4. 中间段不穿越源/目标节点盒；
 * 5. 同锚点扇出按对端位置排序、沿切线等距错开。
 */
import { describe, expect, it } from "vitest";
import {
  anchorSideOf,
  buildPath,
  computeFanOffset,
  dedupCollinearPoints,
  getNodeBox,
  resolveAnchor,
  resolveAnchorDirection,
  CLEAR,
  FAN_GAP,
  MAX_FAN,
  type Box,
  type PathPoint,
  type ResolvedAnchor,
  type RouteEnd
} from "../registerSmartEdge";

const rect = (left: number, top: number, right: number, bottom: number): Box => ({
  left,
  top,
  right,
  bottom
});

/** 矩形节点的端点：sideLength 取该侧边长，无 shape（偏移不做轮廓投影） */
const end = (
  x: number,
  y: number,
  direction: ResolvedAnchor["direction"],
  box: Box,
  offset = 0
): RouteEnd => ({ anchor: { x, y, direction, sideLength: 60 }, box, offset });

const isOrthogonal = (pts: PathPoint[]): boolean =>
  pts.every((p, i) => i === 0 || p.x === pts[i - 1].x || p.y === pts[i - 1].y);

const hasZeroLength = (pts: PathPoint[]): boolean =>
  pts.some((p, i) => i > 0 && p.x === pts[i - 1].x && p.y === pts[i - 1].y);

const hasCollinearTriple = (pts: PathPoint[]): boolean =>
  pts.some((p, i) => {
    if (i < 2) return false;
    const a = pts[i - 2];
    const b = pts[i - 1];
    return (a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y);
  });

const crossesBox = (a: PathPoint, b: PathPoint, box: Box): boolean => {
  if (a.y === b.y) {
    if (!(a.y > box.top && a.y < box.bottom)) return false;
    return Math.max(a.x, b.x) > box.left && Math.min(a.x, b.x) < box.right;
  }
  if (a.x === b.x) {
    if (!(a.x > box.left && a.x < box.right)) return false;
    return Math.max(a.y, b.y) > box.top && Math.min(a.y, b.y) < box.bottom;
  }
  return true;
};

/** 中间段（不含首末段）是否穿越任一端节点盒 */
const middleCrosses = (pts: PathPoint[], ...boxes: Box[]): boolean => {
  const last = pts.length - 1;
  for (let i = 2; i < last; i++) {
    for (const box of boxes) {
      if (crossesBox(pts[i - 1], pts[i], box)) return true;
    }
  }
  return false;
};

describe("resolveAnchorDirection", () => {
  it("优先使用锚点自带的 type", () => {
    const node = { x: 100, y: 100 };
    expect(resolveAnchorDirection({ x: 100, y: 40, type: "top" }, node)).toBe("top");
    expect(resolveAnchorDirection({ x: 60, y: 100, type: "left" }, node)).toBe("left");
  });

  it("缺失 type 时按相对节点中心的方向推断", () => {
    const node = { x: 100, y: 100 };
    expect(resolveAnchorDirection({ x: 160, y: 100 }, node)).toBe("right");
    expect(resolveAnchorDirection({ x: 40, y: 100 }, node)).toBe("left");
    expect(resolveAnchorDirection({ x: 100, y: 40 }, node)).toBe("top");
    expect(resolveAnchorDirection({ x: 100, y: 160 }, node)).toBe("bottom");
  });
});

describe("anchorSideOf", () => {
  it("按 id 后缀还原方位", () => {
    expect(anchorSideOf("node-1_left")).toBe("left");
    expect(anchorSideOf("a_b_right")).toBe("right");
    expect(anchorSideOf("n_top")).toBe("top");
    expect(anchorSideOf("n_bottom")).toBe("bottom");
  });

  it("无法识别时返回 null", () => {
    expect(anchorSideOf(undefined)).toBeNull();
    expect(anchorSideOf("n_center")).toBeNull();
  });
});

describe("resolveAnchor", () => {
  const node = {
    x: 100,
    y: 100,
    anchors: [
      { id: "n_left", x: 60, y: 100, type: "left" },
      { id: "n_right", x: 140, y: 100, type: "right" },
      { id: "n_top", x: 100, y: 60, type: "top" },
      { id: "n_bottom", x: 100, y: 140, type: "bottom" }
    ]
  };

  it("按锚点 id 精确命中", () => {
    expect(resolveAnchor(node, "n_right")).toEqual({ x: 140, y: 100, direction: "right" });
  });

  it("锚点 id 失效时取距参考点最近的锚点", () => {
    expect(resolveAnchor(node, "n_missing", { x: 98, y: 58 })).toEqual({
      x: 100,
      y: 60,
      direction: "top"
    });
  });

  it("节点不存在或无锚点时返回 null", () => {
    expect(resolveAnchor(null, "n_left")).toBeNull();
    expect(resolveAnchor({ x: 0, y: 0, anchors: [] }, "n_left")).toBeNull();
  });

  it("带出扇出元数据（sideLength / shape）", () => {
    const shaped = {
      x: 0,
      y: 0,
      anchors: [{ id: "c_left", x: -30, y: 0, type: "left", sideLength: 42, shape: "circle" }]
    };
    expect(resolveAnchor(shaped, "c_left")).toEqual({
      x: -30,
      y: 0,
      direction: "left",
      sideLength: 42,
      shape: "circle"
    });
  });
});

describe("getNodeBox", () => {
  it("由四锚点围出视觉外沿盒", () => {
    const node = {
      x: 100,
      y: 100,
      anchors: [
        { id: "n_left", x: 60, y: 100, type: "left" },
        { id: "n_right", x: 140, y: 100, type: "right" },
        { id: "n_top", x: 100, y: 60, type: "top" },
        { id: "n_bottom", x: 100, y: 140, type: "bottom" }
      ]
    };
    expect(getNodeBox(node)).toEqual(rect(60, 60, 140, 140));
  });

  it("锚点不全时回退到包围盒", () => {
    expect(getNodeBox({ x: 50, y: 40, width: 100, height: 60, anchors: [] })).toEqual(
      rect(0, 10, 100, 70)
    );
  });

  it("节点未就绪时返回 null", () => {
    expect(getNodeBox({ anchors: [] })).toBeNull();
  });
});

describe("dedupCollinearPoints", () => {
  it("删除三点共线的中间点", () => {
    expect(
      dedupCollinearPoints([
        { x: 0, y: 0 },
        { x: 50, y: 0 },
        { x: 100, y: 0 }
      ])
    ).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 0 }
    ]);
  });

  it("保留真正转折的点", () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 80 }
    ];
    expect(dedupCollinearPoints(pts)).toEqual(pts);
  });
});

describe("buildPath", () => {
  it("面朝同轴同高：走直线两点", () => {
    const a = rect(0, 0, 100, 60);
    const b = rect(200, 0, 300, 60);
    const path = buildPath(end(100, 30, "right", a), end(200, 30, "left", b));
    expect(path).toEqual([
      { x: 100, y: 30 },
      { x: 200, y: 30 }
    ]);
  });

  it("面朝同轴错高：Z 形四点，中线居中", () => {
    const a = rect(0, 0, 100, 60);
    const b = rect(200, 100, 300, 160);
    const path = buildPath(end(100, 30, "right", a), end(200, 130, "left", b));
    expect(path).toHaveLength(4);
    expect(path[0]).toEqual({ x: 100, y: 30 });
    expect(path[3]).toEqual({ x: 200, y: 130 });
    // 中线取两端 stub 的中点：(120 + 180) / 2
    expect(path[1].x).toBe(150);
    expect(path[2].x).toBe(150);
    expect(isOrthogonal(path)).toBe(true);
  });

  it("背朝：侧向 U，通道取两 stub 极值 + CLEAR", () => {
    const a = rect(0, 0, 100, 60);
    const b = rect(200, 100, 300, 160);
    const path = buildPath(end(100, 30, "right", a), end(300, 130, "right", b));
    const channel = Math.max(120, 320) + CLEAR;
    expect(path).toHaveLength(4);
    expect(path[1]).toEqual({ x: channel, y: 30 });
    expect(path[2]).toEqual({ x: channel, y: 130 });
    expect(path[3]).toEqual({ x: 300, y: 130 });
    expect(middleCrosses(path, a, b)).toBe(false);
  });

  it("面朝但 stub 交叉：退化为绕行，且不穿任一节点盒", () => {
    const a = rect(0, 0, 100, 60);
    const b = rect(95, 100, 195, 160);
    const path = buildPath(end(100, 30, "right", a), end(95, 130, "left", b));
    expect(path.length).toBeGreaterThan(3);
    expect(path[0]).toEqual({ x: 100, y: 30 });
    expect(path[path.length - 1]).toEqual({ x: 95, y: 130 });
    expect(isOrthogonal(path)).toBe(true);
    expect(middleCrosses(path, a, b)).toBe(false);
  });

  it("异轴且方向合法：L 形三点", () => {
    const a = rect(0, 0, 100, 60);
    const b = rect(200, 100, 300, 160);
    const path = buildPath(end(100, 30, "right", a), end(250, 100, "top", b));
    expect(path).toEqual([
      { x: 100, y: 30 },
      { x: 250, y: 30 },
      { x: 250, y: 100 }
    ]);
  });

  it("异轴但 L 的末段方向非法：退化为 U 形", () => {
    const a = rect(0, 0, 100, 60);
    const b = rect(150, 100, 250, 160);
    const path = buildPath(end(100, 30, "right", a), end(200, 160, "bottom", b));
    expect(path.length).toBeGreaterThan(3);
    expect(path[0]).toEqual({ x: 100, y: 30 });
    expect(path[path.length - 1]).toEqual({ x: 200, y: 160 });
    expect(isOrthogonal(path)).toBe(true);
    expect(middleCrosses(path, a, b)).toBe(false);
  });

  it("两节点盒重叠：绕行且中间段与两盒均不相交", () => {
    const a = rect(0, 0, 100, 100);
    const b = rect(40, 80, 140, 180);
    const path = buildPath(end(100, 50, "right", a), end(40, 130, "left", b));
    expect(path[0]).toEqual({ x: 100, y: 50 });
    expect(path[path.length - 1]).toEqual({ x: 40, y: 130 });
    expect(isOrthogonal(path)).toBe(true);
    expect(middleCrosses(path, a, b)).toBe(false);
  });

  it("扇出偏移：端点沿切线错开，首末段仍沿锚点法线", () => {
    const a = rect(0, 0, 100, 60);
    const b = rect(200, 0, 300, 60);
    const path = buildPath(end(100, 30, "right", a, 12), end(200, 30, "left", b, -12));
    expect(path[0]).toEqual({ x: 100, y: 42 });
    expect(path[path.length - 1]).toEqual({ x: 200, y: 18 });
    expect(path[1].y).toBe(42);
    expect(path[path.length - 2].y).toBe(18);
    expect(isOrthogonal(path)).toBe(true);
  });

  it("圆形锚点扇出：端点投影回圆周（不外飘到方形角）", () => {
    const a = rect(70, 70, 130, 130);
    const b = rect(300, 100, 400, 160);
    const source: RouteEnd = {
      anchor: { x: 130, y: 100, direction: "right", sideLength: 42, shape: "circle" },
      box: a,
      offset: 12
    };
    const path = buildPath(source, end(300, 130, "left", b));
    // r = 42 / 1.4 = 30，offset 12 → 沿 x 内缩 30 - sqrt(900 - 144)
    expect(path[0].y).toBe(112);
    expect(path[0].x).toBeCloseTo(130 - 30 + Math.sqrt(900 - 144), 6);
    expect(isOrthogonal(path)).toBe(true);
  });

  it("自环：两端共用节点盒时绕出节点外侧，不穿盒", () => {
    const a = rect(0, 0, 100, 60);
    const path = buildPath(end(100, 30, "right", a), end(50, 0, "top", a));
    expect(path[0]).toEqual({ x: 100, y: 30 });
    expect(path[path.length - 1]).toEqual({ x: 50, y: 0 });
    expect(path.length).toBeGreaterThanOrEqual(4);
    expect(isOrthogonal(path)).toBe(true);
    expect(middleCrosses(path, a)).toBe(false);
  });

  it("两节点相距 1px 且错位：仍生成合法路径", () => {
    const a = rect(0, 0, 100, 60);
    const b = rect(101, 20, 201, 80);
    const path = buildPath(end(100, 30, "right", a), end(101, 50, "left", b));
    expect(path[0]).toEqual({ x: 100, y: 30 });
    expect(path[path.length - 1]).toEqual({ x: 101, y: 50 });
    expect(isOrthogonal(path)).toBe(true);
    expect(hasZeroLength(path)).toBe(false);
    expect(middleCrosses(path, a, b)).toBe(false);
  });

  it("目标在正下方且从左锚点接入：单一 U，无小环无台阶", () => {
    const a = rect(150, 0, 250, 60);
    const b = rect(150, 150, 250, 210);
    const path = buildPath(end(200, 60, "bottom", a), end(150, 180, "left", b));
    expect(path[0]).toEqual({ x: 200, y: 60 });
    expect(path[path.length - 1]).toEqual({ x: 150, y: 180 });
    expect(isOrthogonal(path)).toBe(true);
    expect(middleCrosses(path, a, b)).toBe(false);
    // 末段必须水平进入左锚点
    expect(path[path.length - 2].y).toBe(180);
    // 无折返：垂直坐标单调（不允许绕出小方环）
    const ys = path.map(p => p.y);
    for (let i = 1; i < ys.length; i++) {
      expect(ys[i]).toBeGreaterThanOrEqual(ys[i - 1]);
    }
  });

  it("恒等式：严格正交、无零长段、无三点共线、首末点为派生端点", () => {
    const a = rect(0, 0, 120, 80);
    const b = rect(260, 140, 380, 220);
    const cases: [RouteEnd, RouteEnd][] = [
      [end(120, 40, "right", a), end(260, 180, "left", b)],
      [end(120, 40, "right", a), end(320, 140, "top", b)],
      [end(60, 80, "bottom", a), end(260, 180, "left", b)],
      [end(60, 0, "top", a), end(320, 220, "bottom", b)],
      [end(0, 40, "left", a), end(380, 180, "right", b)],
      [end(120, 40, "right", a), end(380, 180, "right", b)]
    ];
    for (const [source, target] of cases) {
      const path = buildPath(source, target);
      expect(path.length).toBeGreaterThanOrEqual(2);
      expect(isOrthogonal(path)).toBe(true);
      expect(hasZeroLength(path)).toBe(false);
      expect(hasCollinearTriple(path)).toBe(false);
      expect(path[0]).toEqual({ x: source.anchor.x, y: source.anchor.y });
      expect(path[path.length - 1]).toEqual({ x: target.anchor.x, y: target.anchor.y });
    }
  });

  it("不修改入参", () => {
    const a = rect(0, 0, 100, 60);
    const b = rect(200, 100, 300, 160);
    const source = end(100, 30, "right", a);
    const target = end(200, 130, "left", b);
    const snapshot = JSON.parse(JSON.stringify([source, target]));
    buildPath(source, target);
    expect([source, target]).toEqual(snapshot);
  });
});

describe("computeFanOffset", () => {
  const hub = {
    id: "hub",
    x: 50,
    y: 100,
    anchors: [{ id: "hub_right", x: 100, y: 100, type: "right", sideLength: 60 }]
  };
  const nodes: Record<string, any> = {
    hub,
    top: { id: "top", x: 300, y: 0 },
    mid: { id: "mid", x: 300, y: 150 },
    bottom: { id: "bottom", x: 300, y: 300 }
  };
  const edges = [
    { id: "e1", sourceNodeId: "hub", sourceAnchorId: "hub_right", targetNodeId: "bottom", targetAnchorId: "bottom_left" },
    { id: "e2", sourceNodeId: "hub", sourceAnchorId: "hub_right", targetNodeId: "top", targetAnchorId: "top_left" },
    { id: "e3", sourceNodeId: "hub", sourceAnchorId: "hub_right", targetNodeId: "mid", targetAnchorId: "mid_left" }
  ];
  const graphModel = {
    getNodeEdges: (id: string) => edges.filter(e => e.sourceNodeId === id || e.targetNodeId === id),
    getNodeModelById: (id: string) => nodes[id]
  };
  const withGraph = (edge: any) => ({ ...edge, graphModel });

  it("按对端位置排序后沿切线等距错开", () => {
    expect(computeFanOffset(withGraph(edges[1]), hub, "right", true)).toBe(-FAN_GAP);
    expect(computeFanOffset(withGraph(edges[2]), hub, "right", true)).toBe(0);
    expect(computeFanOffset(withGraph(edges[0]), hub, "right", true)).toBe(FAN_GAP);
  });

  it("该侧只有一条边时不偏移", () => {
    const single = [{ id: "only", sourceNodeId: "hub", sourceAnchorId: "hub_right", targetNodeId: "top", targetAnchorId: "top_left" }];
    const graph = { ...graphModel, getNodeEdges: () => single };
    expect(computeFanOffset({ ...single[0], graphModel: graph }, hub, "right", true)).toBe(0);
  });

  it("超过 MAX_FAN 条时按组均分，位置不越界", () => {
    const many = Array.from({ length: 7 }, (_, i) => ({
      id: `m${i}`,
      sourceNodeId: "hub",
      sourceAnchorId: "hub_right",
      targetNodeId: `t${i}`,
      targetAnchorId: `t${i}_left`
    }));
    const localNodes: Record<string, any> = { hub };
    many.forEach((e, i) => {
      localNodes[`t${i}`] = { id: `t${i}`, x: 300, y: i * 40 };
    });
    const graph = {
      getNodeEdges: () => many,
      getNodeModelById: (id: string) => localNodes[id]
    };
    const offsets = many.map(e => computeFanOffset({ ...e, graphModel: graph }, hub, "right", true));
    const distinct = new Set(offsets);
    expect(distinct.size).toBeLessThanOrEqual(MAX_FAN);
    // 全部落在该侧可用长度内（矩形取边长 60 的 35% = 21）
    for (const offset of offsets) {
      expect(Math.abs(offset)).toBeLessThanOrEqual(21);
    }
  });
});
