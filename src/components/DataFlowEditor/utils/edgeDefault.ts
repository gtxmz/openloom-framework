/**
 * 条件分支默认连线唯一性：图数据中同一源节点的出线只允许一条默认线。
 */

/** 筛选所需的边最小结构（LogicFlow EdgeModel 与图数据皆满足） */
export interface DefaultEdgeLike {
  /** 连线 ID */
  id?: string;
  /** 源节点 ID */
  sourceNodeId?: string;
  /** 目标节点 ID */
  targetNodeId?: string;
  /** 边属性（default 标记默认线） */
  properties?: Record<string, any>;
}

/**
 * 查找同源节点上已存在的默认连线（排除当前边）
 *
 * @param edges         全部连线
 * @param currentEdgeId 当前正在切换为默认线的边 ID
 * @param sourceNodeId  源节点（条件分支）ID
 * @returns 已存在的默认线；无冲突时返回 undefined
 */
export const findConflictingDefaultEdge = <T extends DefaultEdgeLike>(
  edges: readonly T[],
  currentEdgeId: string,
  sourceNodeId: string
): T | undefined =>
  edges.find(
    edge => edge.id !== currentEdgeId && edge.sourceNodeId === sourceNodeId && edge.properties?.default === true
  );
