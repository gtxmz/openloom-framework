import { watch, type Ref } from "vue";
import type LogicFlow from "@logicflow/core";
import type { FlowInstanceStatus, NodeOperator, NodeStatus } from "../types";

interface UseFlowStatusOptions {
  lf: Ref<LogicFlow | null>;
  flowStatus: Ref<FlowInstanceStatus | null | undefined>;
}

/**
 * 节点悬停提示显隐判定：流程已结束（终态）时，未经过的节点不再提示"待处理"，
 * 避免已结束流程给人"还有节点要处理"的误导；在途流程保留待处理提示。
 * 在途 = RUNNING（进行中）/ REJECTED（已退回可重新提交）/ DRAFT（草稿待提交），其余状态均为终态。
 *
 * @param status    节点状态（未到达节点为前端合成的 pending）
 * @param flowState 实例状态（后端 progress 返回；缺省时不做终态抑制，兼容旧后端）
 * @returns 是否显示悬停提示
 */
export const shouldShowNodeTooltip = (status: NodeStatus | null | undefined, flowState?: string): boolean => {
  if (!status) return false;
  const ended = !!flowState && flowState !== "RUNNING" && flowState !== "REJECTED" && flowState !== "DRAFT";
  return !(ended && status.status === "pending");
};

/**
 * 操作人按 userId 去重：同一人在同一节点多次操作（保存/作废等）仅保留最近一条记录。
 * 严格按 ID 匹配，同名不同人不合并；先删再写使迭代顺序 = 每人最后操作的时间顺序，
 * 保持节点标签取尾部（最近操作优先）的既有语义。
 *
 * @param ops 节点操作记录列表（可按时间升序；为空/缺省返回空数组）
 * @returns 去重后的操作人列表（顺序 = 每人最后操作的时间顺序）
 */
export const dedupeOperatorsByUser = (ops?: NodeOperator[] | null): NodeOperator[] => {
  if (!ops?.length) return [];
  const latestByUser = new Map<string, NodeOperator>();
  ops.forEach(op => {
    latestByUser.delete(op.userId);
    latestByUser.set(op.userId, op);
  });
  return Array.from(latestByUser.values());
};

/**
 * 在途流程状态渲染 Hook
 * 将后端返回的流程实例状态映射到节点样式上
 */
export const useFlowStatus = ({ lf, flowStatus }: UseFlowStatusOptions) => {
  /** 应用状态到节点（无在途状态时不做任何处理，恢复默认色由 clearStatus 负责） */
  const applyStatus = (status: FlowInstanceStatus | null | undefined) => {
    if (!lf.value || !status) return;

    const graphData = lf.value.getGraphData() as any;
    if (!graphData?.nodes) return;

    // 创建状态映射
    const statusMap = new Map<string, NodeStatus>();
    if (status?.nodeStatuses) {
      status.nodeStatuses.forEach(ns => {
        statusMap.set(ns.nodeId, ns);
      });
    }

    // 更新每个节点的状态（有状态的用实际状态，无状态的标记为 pending → 灰色展示）
    graphData.nodes.forEach((node: any) => {
      const nodeStatus = statusMap.get(node.id);
      lf.value?.setProperties(node.id, {
        _status: nodeStatus ?? { nodeId: node.id, status: "pending" }
      });
    });

    // 高亮已走过的边
    if (status?.nodeStatuses) {
      highlightActiveEdges(status);
    }
  };

  /**
   * 高亮已走过的边。
   * 优先按后端返回的激活边（activatedEdgeIds，即令牌实际走过的边）点亮：集合内绿色、其余置灰；
   * 分叉/汇合/退回重入下「两端节点都到达」不等于该边走过，不能再用两端推断。
   * 后端未返回该字段（旧后端）时退回原有的两端到达推断；驳回线保持红色不被覆盖
   */
  const highlightActiveEdges = (status: FlowInstanceStatus) => {
    if (!lf.value) return;

    const graphData = lf.value.getGraphData() as any;
    if (!graphData?.edges) return;

    const hasActivatedEdges = Array.isArray(status.activatedEdgeIds);
    const activatedEdgeIds = new Set<string>(hasActivatedEdges ? status.activatedEdgeIds : []);

    // 回退口径：已到达的节点ID集合（已跳过=到达过但未执行，同样属于已走路径，其连线不应置灰）
    const arrivedNodeIds = new Set<string>();
    status.nodeStatuses.forEach(ns => {
      if (ns.status === "completed" || ns.status === "active" || ns.status === "skipped") {
        arrivedNodeIds.add(ns.nodeId);
      }
    });

    // 已走过的边高亮绿色，未经过的边置灰
    graphData.edges.forEach((edge: any) => {
      const walked = hasActivatedEdges
        ? activatedEdgeIds.has(edge.id)
        : arrivedNodeIds.has(edge.sourceNodeId) && arrivedNodeIds.has(edge.targetNodeId);
      const edgeModel = lf.value?.graphModel.getEdgeModelById(edge.id) as any;
      if (!edgeModel) return;

      if (walked) {
        // 设置边为活跃状态并应用绿色高亮（驳回线保持红色，不被覆盖）
        lf.value?.setProperties(edge.id, {
          _active: true
        });
        if (!edgeModel.properties?.isReject) {
          edgeModel.style = {
            ...edgeModel.style,
            stroke: "#67C23A",
            strokeWidth: 2
          };
        }
      } else {
        // 未经过的边统一置灰；驳回线是设计期标注（引擎退回不经连线），保持自身红色不参与路径着色
        lf.value?.setProperties(edge.id, {
          _active: false
        });
        if (!edgeModel.properties?.isReject) {
          edgeModel.style = {
            ...edgeModel.style,
            stroke: "#C0C4CC",
            strokeWidth: 1
          };
        }
      }
    });
  };

  /** 清除所有状态（恢复节点默认颜色、边默认描边） */
  const clearStatus = () => {
    if (!lf.value) return;

    const graphData = lf.value.getGraphData() as any;
    if (!graphData?.nodes) return;

    graphData.nodes.forEach((node: any) => {
      lf.value?.setProperties(node.id, {
        _status: null
      });
    });

    if (graphData.edges) {
      graphData.edges.forEach((edge: any) => {
        lf.value?.setProperties(edge.id, {
          _active: false
        });
        // 恢复边默认描边颜色（仅移除状态应用的高亮绿/置灰 stroke，保留驳回线红色）
        const edgeModel = lf.value?.graphModel.getEdgeModelById(edge.id) as any;
        if (edgeModel) {
          const currentStroke = edgeModel.style?.stroke;
          if (currentStroke === "#67C23A" || currentStroke === "#C0C4CC") {
            const { stroke: _s, strokeWidth: _w, ...restStyle } = edgeModel.style || {};
            edgeModel.style = restStyle;
          }
        }
      });
    }
  };

  // 监听状态变化
  watch(
    flowStatus,
    newStatus => {
      if (newStatus) {
        applyStatus(newStatus);
      } else {
        clearStatus();
      }
    },
    { immediate: true, deep: true }
  );

  return {
    applyStatus,
    clearStatus
  };
};
