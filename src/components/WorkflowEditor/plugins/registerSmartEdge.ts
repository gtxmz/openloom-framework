import type LogicFlow from "@logicflow/core";

/**
 * 智能折线边：从锚点法线**生成**整条正交路径，而不是修补 LogicFlow 给出的折线。
 *
 * 为什么是生成式：
 * - 内核 A* 路由没有锚点出线方向语义（getClosestAnchor 只按欧氏距离取锚点），
 *   也不避让除源/目标之外的节点；
 * - 若在已有折线上做"末段方向修正 / Z 形简化 / 折点均衡"，规则之间会互相拉扯
 *   （去共线吃掉刚插入的拐点、方向修正又补拐点），边界场景必然出小环或小台阶。
 *
 * 生成式的结构保证：
 * - 首段恒为"派生端点 → stub"（沿 +法线），末段恒为"stub → 派生端点"（沿 −法线）；
 * - 中间段只取闭式模板（直线 / Z / L / U），通道线严格落在节点盒与 stub 之外；
 * - 因此要形成环必须复穿 stub 区间或折回节点盒内，两类都被结构排除。
 */

/** 锚点到 stub 点的法向距离，须大于箭头 marker 的视觉长度（约 10） */
export const STUB = 20;

/** 两节点极近时 stub 的收缩下限 */
export const MIN_STUB = 12;

/** U 形通道相对两端节点盒的净距 */
export const CLEAR = 16;

/** 同锚点扇出的基础间距 */
export const FAN_GAP = 12;

/** 扇出压缩后的最小间距 */
export const MIN_FAN_GAP = 6;

/** 单锚点扇出位置上限，超出的边按组均分共用位置 */
export const MAX_FAN = 5;

/** 自环绕行的外扩距离 */
export const LOOP_OUT = 24;

/** 坐标比较容差（画布单位） */
const EPS = 0.5;

/** 扇出排序量化步长：抑制亚像素抖动导致同侧连线跳位 */
const FAN_QUANTUM = 8;

/** 锚点方位 */
export type AnchorDirection = "left" | "right" | "top" | "bottom";

/** 锚点轮廓形状：矩形不填，圆形/菱形的扇出偏移需投影回轮廓 */
export type AnchorShape = "circle" | "diamond";

/** 轴对齐包围盒 */
export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** 解析后的锚点：坐标 + 方位 + 扇出元数据 */
export interface ResolvedAnchor {
  x: number;
  y: number;
  direction: AnchorDirection;
  /** 该侧可用长度：矩形取边长，圆形/菱形取 1.4r（r 为图形半径） */
  sideLength?: number;
  /** 圆形/菱形轮廓；矩形不填 */
  shape?: AnchorShape;
}

export interface PathPoint {
  x: number;
  y: number;
}

/** 路由端点描述：锚点 + 端点所在节点盒 + 扇出偏移 */
export interface RouteEnd {
  anchor: ResolvedAnchor;
  /** 锚点所在节点的视觉外沿盒（同一节点自环时两端须传同一引用） */
  box: Box;
  /** 沿该侧切线的扇出偏移，缺省 0 */
  offset?: number;
}

/** 内部端点：已应用扇出偏移、已算出 stub 与单位法线 */
interface Endpoint {
  point: PathPoint;
  stub: PathPoint;
  direction: AnchorDirection;
  normal: PathPoint;
  box: Box;
}

const SIDES: AnchorDirection[] = ["left", "right", "top", "bottom"];

/** 水平锚点（left/right）要求首末段水平，垂直锚点（top/bottom）要求首末段垂直 */
const isHorizontalDirection = (direction: AnchorDirection): boolean =>
  direction === "left" || direction === "right";

/** 锚点方位对应的单位外法线 */
const normalOf = (direction: AnchorDirection): PathPoint => {
  switch (direction) {
    case "left":
      return { x: -1, y: 0 };
    case "right":
      return { x: 1, y: 0 };
    case "top":
      return { x: 0, y: -1 };
    default:
      return { x: 0, y: 1 };
  }
};

/** 锚点方位所在的轴 */
const axisOf = (direction: AnchorDirection): "x" | "y" =>
  isHorizontalDirection(direction) ? "x" : "y";

/**
 * 从锚点 id 读取方位后缀。
 *
 * 锚点 id 约定为 `${nodeId}_left|right|top|bottom`（见 registerNodes 的 getDefaultAnchor），
 * 后缀能唯一还原方位，且不依赖锚点坐标（圆形/菱形节点的锚点不在包围盒中线上）。
 */
export const anchorSideOf = (anchorId?: string): AnchorDirection | null => {
  if (!anchorId) return null;
  for (const side of SIDES) {
    if (anchorId.endsWith(`_${side}`)) return side;
  }
  return null;
};

/**
 * 解析锚点方位：优先读锚点自带的 type（getDefaultAnchor 中标注），
 * 缺失时按锚点相对节点中心的方向推断（兼容未标注 type 的自定义节点）。
 */
export const resolveAnchorDirection = (anchor: any, node: any): AnchorDirection => {
  const type = anchor?.type;
  if (type === "left" || type === "right" || type === "top" || type === "bottom") return type;
  const dx = (anchor?.x ?? 0) - (node?.x ?? 0);
  const dy = (anchor?.y ?? 0) - (node?.y ?? 0);
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "right" : "left";
  return dy >= 0 ? "bottom" : "top";
};

/**
 * 从节点解析锚点。
 *
 * @param node           节点模型（读取实时 anchors）
 * @param anchorId       存档中的锚点 id；失效时按 preferredPoint 取最近锚点
 * @param preferredPoint 锚点 id 失效时的参考点，调用方传"对端节点中心"（取朝向对方那侧）
 * @returns 锚点坐标、方位与扇出元数据；节点不存在或无锚点时返回 null
 */
export const resolveAnchor = (
  node: any,
  anchorId?: string,
  preferredPoint?: PathPoint
): ResolvedAnchor | null => {
  if (!node) return null;
  const anchors: any[] = node.anchors || [];
  if (!anchors.length) return null;

  let anchor = anchorId ? anchors.find((item: any) => item.id === anchorId) : undefined;
  if (!anchor && preferredPoint) {
    let minDistance = Infinity;
    for (const item of anchors) {
      const distance = Math.hypot(item.x - preferredPoint.x, item.y - preferredPoint.y);
      if (distance < minDistance) {
        minDistance = distance;
        anchor = item;
      }
    }
  }
  if (!anchor) anchor = anchors[0];

  const result: ResolvedAnchor = {
    x: anchor.x,
    y: anchor.y,
    direction: resolveAnchorDirection(anchor, node)
  };
  if (anchor.sideLength !== undefined) result.sideLength = anchor.sideLength;
  if (anchor.shape !== undefined) result.shape = anchor.shape;
  return result;
};

/** 去除相邻重复点与共线冗余点（三点共线时中间点冗余） */
export const dedupCollinearPoints = (pts: PathPoint[]): PathPoint[] => {
  const result: PathPoint[] = [];
  for (const point of pts) {
    const last = result[result.length - 1];
    if (last && last.x === point.x && last.y === point.y) continue;
    if (result.length >= 2) {
      const a = result[result.length - 2];
      const b = result[result.length - 1];
      if ((a.x === b.x && b.x === point.x) || (a.y === b.y && b.y === point.y)) {
        result[result.length - 1] = { x: point.x, y: point.y };
        continue;
      }
    }
    result.push({ x: point.x, y: point.y });
  }
  return result;
};

/** 两点是否重合 */
const isSamePoint = (a: PathPoint, b: PathPoint): boolean =>
  Math.abs(a.x - b.x) < EPS && Math.abs(a.y - b.y) < EPS;

/** 两个路径是否逐点一致 */
const isSamePath = (a: PathPoint[], b: PathPoint[]): boolean =>
  a.length === b.length && a.every((point, index) => isSamePoint(point, b[index]));

/** 线段方向（只取 ±1/0；非正交输入会在校验阶段被拒） */
const directionOf = (a: PathPoint, b: PathPoint): PathPoint => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    x: Math.abs(dx) < EPS ? 0 : dx > 0 ? 1 : -1,
    y: Math.abs(dy) < EPS ? 0 : dy > 0 ? 1 : -1
  };
};

/** 线段是否穿过矩形内部（贴边不算穿越） */
const segmentCrossesBox = (a: PathPoint, b: PathPoint, box: Box): boolean => {
  if (Math.abs(a.y - b.y) < EPS) {
    if (!(a.y > box.top + EPS && a.y < box.bottom - EPS)) return false;
    return Math.max(a.x, b.x) > box.left + EPS && Math.min(a.x, b.x) < box.right - EPS;
  }
  if (Math.abs(a.x - b.x) < EPS) {
    if (!(a.x > box.left + EPS && a.x < box.right - EPS)) return false;
    return Math.max(a.y, b.y) > box.top + EPS && Math.min(a.y, b.y) < box.bottom - EPS;
  }
  return true;
};

const unionBox = (a: Box, b: Box): Box => ({
  left: Math.min(a.left, b.left),
  right: Math.max(a.right, b.right),
  top: Math.min(a.top, b.top),
  bottom: Math.max(a.bottom, b.bottom)
});

const boxCenter = (box: Box): PathPoint => ({
  x: (box.left + box.right) / 2,
  y: (box.top + box.bottom) / 2
});

/**
 * 从节点四锚点推导视觉外沿盒。
 *
 * 锚点本身钉在图形外沿（矩形为包围盒四边中点，圆形/菱形为图形外沿），
 * 由四锚点围出的矩形就是"连线不得穿越"的真实范围；
 * 直接取包围盒会把圆形/菱形的空白角部也当成障碍。
 * 锚点不全时回退到包围盒。
 *
 * @param node 节点模型
 * @returns 视觉外沿盒；节点未就绪（无锚点且无尺寸）时返回 null
 */
export const getNodeBox = (node: any): Box | null => {
  if (!node) return null;
  const anchors: any[] = node.anchors || [];
  const pick = (side: AnchorDirection) =>
    anchors.find((item: any) => anchorSideOf(item.id) === side);
  const left = pick("left");
  const right = pick("right");
  const top = pick("top");
  const bottom = pick("bottom");
  if (left && right && top && bottom) {
    return { left: left.x, right: right.x, top: top.y, bottom: bottom.y };
  }

  const width = Number(node.width) || 0;
  const height = Number(node.height) || 0;
  if (!(width > 0) || !(height > 0)) return null;
  const x = Number(node.x) || 0;
  const y = Number(node.y) || 0;
  return {
    left: x - width / 2,
    right: x + width / 2,
    top: y - height / 2,
    bottom: y + height / 2
  };
};

/** 图形半径：registerNodes 给圆形/菱形锚点标注 sideLength = 1.4r */
const radiusOf = (anchor: ResolvedAnchor): number =>
  anchor.shape && anchor.sideLength ? anchor.sideLength / 1.4 : 0;

/**
 * 派生端点：锚点沿该侧切线偏移后的实际落点。
 *
 * 矩形锚点直接沿切线平移；圆形/菱形锚点偏移后要投影回轮廓，
 * 否则端点会脱离图形外沿（偏移越大脱离越明显）。
 */
const derivePoint = (end: RouteEnd): PathPoint => {
  const { anchor } = end;
  const offset = end.offset ?? 0;
  const radius = radiusOf(anchor);
  if (!anchor.shape || !(radius > 0)) {
    return isHorizontalDirection(anchor.direction)
      ? { x: anchor.x, y: anchor.y + offset }
      : { x: anchor.x + offset, y: anchor.y };
  }

  const clamped = Math.max(-radius * 0.9, Math.min(radius * 0.9, offset));
  const half = anchor.shape === "diamond"
    ? radius - Math.abs(clamped)
    : Math.sqrt(Math.max(radius * radius - clamped * clamped, 0));

  // 由锚点反推图形中心：left 锚点 x = cx - r，top 锚点 y = cy - r
  switch (anchor.direction) {
    case "left":
      return { x: anchor.x + radius - half, y: anchor.y + clamped };
    case "right":
      return { x: anchor.x - radius + half, y: anchor.y + clamped };
    case "top":
      return { x: anchor.x + clamped, y: anchor.y + radius - half };
    default:
      return { x: anchor.x + clamped, y: anchor.y - radius + half };
  }
};

/**
 * 扇出偏移：同一锚点上的多条边沿该侧切线等距错开。
 *
 * 排序主键取"对端节点中心在切线轴上的投影"，量化到 FAN_QUANTUM 抑制亚像素抖动；
 * 边 id 作最终全序，保证同对端的平行边也得到确定顺序。
 * 取对端**节点中心**而非对端端点，避免两端互相依赖造成的递归与抖动。
 *
 * @param edge     当前边模型
 * @param node     当前端点所在节点
 * @param side     该端锚点方位
 * @param isSource 该端是否为边的源端（自环时两端共用同一节点，须靠它区分）
 * @returns 沿切线的偏移量；该侧只有一条边时返回 0
 */
export const computeFanOffset = (
  edge: any,
  node: any,
  side: AnchorDirection,
  isSource: boolean
): number => {
  const graphModel = edge?.graphModel;
  if (!graphModel || !node) return 0;
  const edges: any[] = graphModel.getNodeEdges?.(node.id) || [];
  if (edges.length <= 1) return 0;

  const anchorIdOf = (item: any): string | undefined => {
    if (item.sourceNodeId === node.id && item.targetNodeId === node.id) {
      return isSource ? item.sourceAnchorId : item.targetAnchorId;
    }
    return item.sourceNodeId === node.id ? item.sourceAnchorId : item.targetAnchorId;
  };
  const siblings = edges.filter((item: any) => anchorSideOf(anchorIdOf(item)) === side);
  if (siblings.length <= 1) return 0;

  const alongY = isHorizontalDirection(side);
  const oppositeIdOf = (item: any): string => {
    if (item.sourceNodeId === node.id && item.targetNodeId !== node.id) return item.targetNodeId;
    if (item.targetNodeId === node.id && item.sourceNodeId !== node.id) return item.sourceNodeId;
    return item.targetNodeId;
  };
  const orderKeyOf = (item: any): number => {
    const other = graphModel.getNodeModelById?.(oppositeIdOf(item));
    if (!other) return 0;
    return Math.round((alongY ? other.y : other.x) / FAN_QUANTUM);
  };
  const sorted = siblings.slice().sort((a: any, b: any) => {
    const diff = orderKeyOf(a) - orderKeyOf(b);
    if (diff !== 0) return diff;
    return String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0;
  });
  const index = sorted.findIndex((item: any) => item.id === edge.id);
  if (index < 0) return 0;

  // 超过上限时按组均分，组内共用位置（避免端点跑出节点边缘）
  const slots = Math.min(sorted.length, MAX_FAN);
  if (slots <= 1) return 0;
  const slot = Math.min(slots - 1, Math.floor((index * slots) / sorted.length));
  const halfSpan = (slots - 1) / 2;

  const anchor = (node.anchors || []).find((item: any) => anchorSideOf(item.id) === side);
  const sideLength = Number(anchor?.sideLength) || 0;
  const limit = anchor?.shape ? sideLength / 1.4 * 0.35 : sideLength * 0.35;
  const gap = limit > 0 && halfSpan * FAN_GAP > limit
    ? Math.max(MIN_FAN_GAP, limit / halfSpan)
    : FAN_GAP;
  return (slot - halfSpan) * gap;
};

/** RouteEnd → 内部端点（应用扇出偏移，算出 stub 与法线） */
const toEndpoint = (end: RouteEnd, stubLen: number): Endpoint => {
  const point = derivePoint(end);
  const normal = normalOf(end.anchor.direction);
  return {
    point,
    stub: { x: point.x + normal.x * stubLen, y: point.y + normal.y * stubLen },
    direction: end.anchor.direction,
    normal,
    box: end.box
  };
};

/**
 * 同轴候选（两端锚点都水平或都垂直），返回"中间点"列表（不含首末点）。
 *
 * - 面朝：同轴直线（中间点为 0 个）或 Z 形（中线取两 stub 中点）；
 * - 背朝：侧向 U，通道线取两端 stub 的外侧极值 + CLEAR。
 */
const sameAxisCandidates = (source: Endpoint, target: Endpoint): PathPoint[][] => {
  if (axisOf(source.direction) === "x") {
    const sx = source.normal.x;
    if (sx === target.normal.x) {
      const channel = sx > 0
        ? Math.max(source.stub.x, target.stub.x) + CLEAR
        : Math.min(source.stub.x, target.stub.x) - CLEAR;
      return [[
        { x: channel, y: source.point.y },
        { x: channel, y: target.point.y }
      ]];
    }
    if (Math.abs(source.stub.y - target.stub.y) < EPS) return [[]];
    const midX = (source.stub.x + target.stub.x) / 2;
    return [[
      { x: midX, y: source.point.y },
      { x: midX, y: target.point.y }
    ]];
  }

  const sy = source.normal.y;
  if (sy === target.normal.y) {
    const channel = sy > 0
      ? Math.max(source.stub.y, target.stub.y) + CLEAR
      : Math.min(source.stub.y, target.stub.y) - CLEAR;
    return [[
      { x: source.point.x, y: channel },
      { x: target.point.x, y: channel }
    ]];
  }
  if (Math.abs(source.stub.x - target.stub.x) < EPS) return [[]];
  const midY = (source.stub.y + target.stub.y) / 2;
  return [[
    { x: source.point.x, y: midY },
    { x: target.point.x, y: midY }
  ]];
};

/**
 * 异轴候选（一水平一垂直）：先试 L 形，再试 U 形。
 *
 * 统一把"源锚点垂直"的情形转成"源水平"求解后反转路径，
 * 避免两套对称实现分叉。
 */
const crossAxisCandidates = (source: Endpoint, target: Endpoint): PathPoint[][] => {
  if (axisOf(source.direction) === "y") {
    return crossAxisCandidates(target, source).map(list => list.slice().reverse());
  }
  const sx = source.normal.x;
  const ty = target.normal.y;
  const startChannel = source.stub.x + sx * CLEAR;
  const endChannel = target.stub.y + ty * CLEAR;
  return [
    // L：沿源法线走到目标 x 列，再垂直进入目标
    [{ x: target.point.x, y: source.point.y }],
    // U：两端各自外扩后绕行（L 的首段方向非法或拐点入盒时的退路）
    [
      { x: startChannel, y: source.point.y },
      { x: startChannel, y: endChannel },
      { x: target.point.x, y: endChannel }
    ]
  ];
};

/**
 * 绕行候选：沿 stub 出到并集盒外侧，横穿后再沿 stub 反向进入。
 *
 * 每个通道给两条：紧凑版（竖直段贴着源 stub，路径短）与外扩版
 * （先沿源法线横移到并集盒外再竖直，专治目标盒正好遮住源 stub 的情形）。
 * 这是唯一"对任意锚点组合都成立"的模板，用作自环首选与所有候选失效后的兜底。
 */
const detourCandidates = (
  source: Endpoint,
  target: Endpoint,
  distance: number
): PathPoint[][] => {
  const union = unionBox(source.box, target.box);
  const list: PathPoint[][] = [];

  if (axisOf(source.direction) === "x") {
    const outX = source.normal.x > 0 ? union.right + distance : union.left - distance;
    for (const y of [union.top - distance, union.bottom + distance]) {
      list.push([
        source.stub,
        { x: source.stub.x, y },
        { x: target.stub.x, y },
        target.stub
      ]);
      list.push([
        source.stub,
        { x: outX, y: source.stub.y },
        { x: outX, y },
        { x: target.stub.x, y },
        target.stub
      ]);
    }
    return list;
  }

  const outY = source.normal.y > 0 ? union.bottom + distance : union.top - distance;
  for (const x of [union.left - distance, union.right + distance]) {
    list.push([
      source.stub,
      { x, y: source.stub.y },
      { x, y: target.stub.y },
      target.stub
    ]);
    list.push([
      source.stub,
      { x: source.stub.x, y: outY },
      { x, y: outY },
      { x, y: target.stub.y },
      target.stub
    ]);
  }
  return list;
};

/**
 * 候选路径校验：严格正交、无零长段、首末点贴在派生端点上、
 * 首末段沿锚点法线进出、中间段不穿越源/目标节点盒。
 *
 * 首末段（stub 区间）不参与穿盒判定：圆形/菱形带扇出偏移时端点会投影回轮廓，
 * 接口段贴着图形外沿走一小段是正常形态，不是穿越。
 */
const isValidRoute = (points: PathPoint[], source: Endpoint, target: Endpoint): boolean => {
  if (points.length < 2) return false;
  const last = points.length - 1;
  if (!isSamePoint(points[0], source.point)) return false;
  if (!isSamePoint(points[last], target.point)) return false;

  for (let i = 1; i <= last; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dx = Math.abs(b.x - a.x);
    const dy = Math.abs(b.y - a.y);
    if (dx < EPS && dy < EPS) return false;
    if (dx > EPS && dy > EPS) return false;
    if (i > 1 && i < last) {
      if (segmentCrossesBox(a, b, source.box)) return false;
      if (segmentCrossesBox(a, b, target.box)) return false;
    }
  }

  const head = directionOf(points[0], points[1]);
  if (head.x !== source.normal.x || head.y !== source.normal.y) return false;
  const tail = directionOf(points[last - 1], points[last]);
  if (tail.x !== -target.normal.x || tail.y !== -target.normal.y) return false;
  return true;
};

/**
 * 生成整条正交路径。
 *
 * 候选顺序：自环绕行 → 同轴/异轴模板 → 通用绕行兜底，
 * 取第一个通过校验的；兜底模板理论上一律合法，末尾 return 只是防御。
 *
 * @param sourceEnd 源端点（锚点 + 节点盒 + 扇出偏移）
 * @param targetEnd 目标端点；与源端同一节点（自环）时须传同一个 box 引用
 * @returns 严格正交、首末点钉在派生端点上的路径
 */
export const buildPath = (sourceEnd: RouteEnd, targetEnd: RouteEnd): PathPoint[] => {
  const sameNode = sourceEnd.box === targetEnd.box;
  const gap = sameNode
    ? 0
    : Math.hypot(
      boxCenter(sourceEnd.box).x - boxCenter(targetEnd.box).x,
      boxCenter(sourceEnd.box).y - boxCenter(targetEnd.box).y
    );
  const stubLen = sameNode ? STUB : Math.max(MIN_STUB, Math.min(STUB, gap * 0.25));

  const source = toEndpoint(sourceEnd, stubLen);
  const target = toEndpoint(targetEnd, stubLen);

  const candidates: PathPoint[][] = [];
  if (sameNode) candidates.push(...detourCandidates(source, target, LOOP_OUT));
  if (axisOf(source.direction) === axisOf(target.direction)) {
    candidates.push(...sameAxisCandidates(source, target));
  } else {
    candidates.push(...crossAxisCandidates(source, target));
  }
  candidates.push(...detourCandidates(source, target, CLEAR));

  for (const middle of candidates) {
    const full = dedupCollinearPoints([source.point, ...middle, target.point]);
    if (isValidRoute(full, source, target)) return full;
  }

  const wideDetour = detourCandidates(source, target, Math.max(CLEAR * 2, STUB * 2));
  for (const middle of wideDetour) {
    const full = dedupCollinearPoints([source.point, ...middle, target.point]);
    if (isValidRoute(full, source, target)) return full;
  }
  // 理论上不可达：宽幅绕行对任意锚点组合都合法，此处仅保证恒返回正交路径
  return dedupCollinearPoints([source.point, ...wideDetour[0], target.point]);
};

/**
 * 正交补点：把 from 与 to 用一条两段折线连起来，首段沿 out 方向。
 * 已同轴时返回空数组（不需要补点）。
 */
const orthogonalJoin = (from: PathPoint, to: PathPoint, out: PathPoint): PathPoint[] => {
  if (Math.abs(from.x - to.x) < EPS || Math.abs(from.y - to.y) < EPS) return [];
  return out.x !== 0 ? [{ x: to.x, y: from.y }] : [{ x: from.x, y: to.y }];
};

/**
 * 节点尺寸变化后，把关联边的端点重新钉到锚点。
 *
 * <p>LogicFlow 只在 resize 控制点拖拽流程中调用 updateEdgePointByAnchors，
 * 本项目还有一条路径会改变节点尺寸——运行时内容量测回写（scaleAwareNodeMeasure），
 * 该路径不会同步边端点，导致锚点移动而连线不动、出现间距。</p>
 *
 * @param nodeModel  尺寸已变化的节点模型
 * @param graphModel 图模型（用于取关联边）
 */
export const resyncNodeEdges = (nodeModel: any, graphModel: any): void => {
  if (!nodeModel || !graphModel) return;
  const edges = graphModel.getNodeEdges?.(nodeModel.id) || [];
  for (const edge of edges) {
    edge?.resyncFromAnchors?.();
  }
};

export const registerSmartEdge = (lf: LogicFlow) => {
  lf.register("smart-polyline", ({ PolylineEdge, PolylineEdgeModel }: any) => {
    const baseUpdatePoints = (PolylineEdgeModel.prototype as any).updatePoints;

    /** 计算点 (px, py) 到线段 (a, b) 的最近点 */
    const nearestPointOnSegment = (px: number, py: number, a: any, b: any) => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq === 0) return { x: a.x, y: a.y };
      let t = ((px - a.x) * dx + (py - a.y) * dy) / lenSq;
      t = Math.max(0, Math.min(1, t));
      return { x: a.x + t * dx, y: a.y + t * dy };
    };

    /** 计算点 (px, py) 到折线路径的最近点 */
    const nearestPointOnPolyline = (px: number, py: number, pointsList: any[]) => {
      let minDist = Infinity;
      let nearest = { x: px, y: py };
      for (let i = 0; i < pointsList.length - 1; i++) {
        const p = nearestPointOnSegment(px, py, pointsList[i], pointsList[i + 1]);
        const d = Math.hypot(px - p.x, py - p.y);
        if (d < minDist) {
          minDist = d;
          nearest = p;
        }
      }
      return nearest;
    };

    class SmartPolylineEdgeModel extends PolylineEdgeModel {
      /**
       * 重写内核重路由：两端锚点可解析时整条路径由 rebuild 重新生成，
       * 否则退回内核行为（节点尚未入图等过渡态）。
       */
      updatePoints(...args: any[]) {
        const self = this as any;
        if (!self.isDragging && this.rebuild()) return;
        return baseUpdatePoints.apply(this, args);
      }

      /** 导入数据时按当前节点位置重新生成路径（不信任存档点序列）。 */
      initEdgeData(data: any) {
        super.initEdgeData(data);
        this.rebuild();
      }

      /** 端点拖拽：锚点已在 adjust 流程中更新，忽略 dx/dy，直接按新锚点重算。 */
      moveStartPoint() {
        this.rebuild();
      }

      moveEndPoint() {
        this.rebuild();
      }

      /** 拖拽折线段结束时收敛到新的自动路由。 */
      dragAppendEnd() {
        super.dragAppendEnd();
        this.rebuild();
      }

      /** 节点尺寸 / 锚点变化后重新同步（registerNodes 的 setAttributes 调用）。 */
      resyncFromAnchors() {
        const self = this as any;
        if (self.isDragging) return;
        if (this.rebuild()) return;
        baseUpdatePoints.call(this);
      }

      /**
       * 重新生成整条路径。
       *
       * @returns 是否成功生成；失败时调用方退回内核行为
       */
      private rebuild(): boolean {
        const self = this as any;
        try {
          const sourceNode = self.sourceNode;
          const targetNode = self.targetNode;
          if (!sourceNode || !targetNode) return false;

          const sameNode = sourceNode.id === targetNode.id;
          const sourceBox = getNodeBox(sourceNode);
          if (!sourceBox) return false;
          const targetBox = sameNode ? sourceBox : getNodeBox(targetNode);
          if (!targetBox) return false;

          const sourceAnchor = resolveAnchor(sourceNode, self.sourceAnchorId, boxCenter(targetBox));
          const targetAnchor = resolveAnchor(targetNode, self.targetAnchorId, boxCenter(sourceBox));
          if (!sourceAnchor || !targetAnchor) return false;

          const sourceEnd: RouteEnd = {
            anchor: sourceAnchor,
            box: sourceBox,
            offset: computeFanOffset(self, sourceNode, sourceAnchor.direction, true)
          };
          const targetEnd: RouteEnd = {
            anchor: targetAnchor,
            box: targetBox,
            offset: computeFanOffset(self, targetNode, targetAnchor.direction, false)
          };

          const locked = Boolean(self.properties?.manualRoute);
          const points = (locked ? this.buildLockedPath(sourceEnd, targetEnd) : null)
            ?? buildPath(sourceEnd, targetEnd);
          this.writePoints(points);
          return true;
        } catch {
          return false;
        }
      }

      /**
       * 锁定走线的路径：保留中间折点形状，只把端点贴到新的派生端点。
       *
       * 端点必须仍钉锚点并沿法线进出（否则节点一移动线就断开），
       * 所以在"新端点"与"原中间折点"之间用 orthogonalJoin 补正交拐点。
       *
       * @returns 锁定路径；无中间折点可锁时返回 null，由调用方改走自动路由
       */
      private buildLockedPath(sourceEnd: RouteEnd, targetEnd: RouteEnd): PathPoint[] | null {
        const self = this as any;
        const current: PathPoint[] = (self.pointsList || []).map((p: any) => ({ x: p.x, y: p.y }));
        if (current.length < 3) return null;

        const source = toEndpoint(sourceEnd, STUB);
        const target = toEndpoint(targetEnd, STUB);
        const middle = current.slice(1, -1);
        // 两端先走到 stub（保证首末段严格沿法线），再从 stub 正交接到用户形状
        const head = orthogonalJoin(source.stub, middle[0], source.normal);
        const tail = orthogonalJoin(target.stub, middle[middle.length - 1], target.normal).reverse();

        const points = dedupCollinearPoints([
          source.point,
          source.stub,
          ...head,
          ...middle,
          ...tail,
          target.stub,
          target.point
        ]);
        return points.length >= 2 ? points : null;
      }

      /**
       * 写回路径：pointsList / points / path 与 startPoint / endPoint 一并同步，
       * 保证导出数据里的端点坐标与画面一致。
       */
      private writePoints(points: PathPoint[]) {
        const self = this as any;
        if (!points || points.length < 2) return;

        const first = points[0];
        const last = points[points.length - 1];
        const start = self.startPoint;
        if (!start || Math.abs(start.x - first.x) > EPS || Math.abs(start.y - first.y) > EPS) {
          self.startPoint = { x: first.x, y: first.y };
        }
        const end = self.endPoint;
        if (!end || Math.abs(end.x - last.x) > EPS || Math.abs(end.y - last.y) > EPS) {
          self.endPoint = { x: last.x, y: last.y };
        }

        if (isSamePath(points, self.pointsList || [])) return;
        self.pointsList = points;
        const text = points.map((p: PathPoint) => `${p.x},${p.y}`).join(" ");
        self.points = text;
        self.path = text;
      }

      /** 重写文本移动：将条件标签吸附到折线路径上，防止拖到线外。 */
      moveText(deltaX: number, deltaY: number) {
        const self = this as any;
        const text = self.text;
        const pl = self.pointsList;
        if (!text || !pl || pl.length < 2) {
          super.moveText(deltaX, deltaY);
          return;
        }
        const nearest = nearestPointOnPolyline(text.x + deltaX, text.y + deltaY, pl);
        self.text = { ...text, x: nearest.x, y: nearest.y };
      }
    }

    return {
      view: PolylineEdge,
      model: SmartPolylineEdgeModel
    };
  });
};
