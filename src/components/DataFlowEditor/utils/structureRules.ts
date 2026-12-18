/**
 * 数据处理流结构校验（与后端 buildPlan 同口径）：连线端点与端口 → 入出边数 → 无环。
 * 纯函数：画布校验与 AI 场景共用，不依赖画布实例。
 */
import type { DfDefinition, DfNodeTypeMeta } from "../types/meta";
import { effectiveInputCount } from "./propertyRules";

/** 结构问题（nodeId 为空表示图级问题） */
export interface DfStructureIssue {
  /** 问题说明 */
  message: string;
  /** 关联节点ID（连线端点/端口问题给出端点节点；图级问题为空） */
  nodeId?: string;
}

/**
 * 收集结构问题（连线端点/端口、入出边数、环路）
 *
 * @param definition 图定义
 * @param metaByType 节点类型元数据（按类型索引）
 * @param nested 是否位于循环容器内部流程（未接线的单入节点由「循环项」供线）
 * @returns 问题清单（无问题为空数组；顺序与后端一致）
 */
export const collectStructureIssues = (
  definition: DfDefinition,
  metaByType: Map<string, DfNodeTypeMeta>,
  nested = false
): DfStructureIssue[] => {
  const issues: DfStructureIssue[] = [];
  const nodes = definition?.nodes ?? [];
  const edges = definition?.edges ?? [];
  const byId = new Map(nodes.map(node => [node.id, node]));
  const inCount = new Map<string, number>();
  const outCount = new Map<string, number>();
  const validEdges: typeof edges = [];

  for (const edge of edges) {
    const source = byId.get(edge.source);
    const target = byId.get(edge.target);
    if (!source || !target) {
      issues.push({ message: `连线 ${edge.id} 的端点不存在` });
      continue;
    }
    const sourceMeta = metaByType.get(source.type);
    const targetMeta = metaByType.get(target.type);
    if (!sourceMeta || !targetMeta) {
      issues.push({ message: `节点类型未注册：${source.type} / ${target.type}` });
      continue;
    }
    if ((edge.sourcePort ?? 0) >= sourceMeta.outputArity) {
      issues.push({ message: `连线 ${edge.id} 的输出端口越界`, nodeId: edge.source });
      continue;
    }
    if ((edge.targetPort ?? 0) >= targetMeta.inputArity) {
      issues.push({ message: `连线 ${edge.id} 的输入端口越界`, nodeId: edge.target });
      continue;
    }
    outCount.set(edge.source, (outCount.get(edge.source) ?? 0) + 1);
    inCount.set(edge.target, (inCount.get(edge.target) ?? 0) + 1);
    validEdges.push(edge);
  }

  for (const node of nodes) {
    const meta = metaByType.get(node.type);
    if (!meta) continue;
    const checkedIn = effectiveInputCount(inCount.get(node.id) ?? 0, meta, nested);
    if (meta.reusableInputs ? checkedIn < 1 : checkedIn !== meta.inputArity) {
      issues.push({
        nodeId: node.id,
        message: meta.reusableInputs
          ? `节点「${node.name || node.id}」至少需要一条输入连线`
          : `节点「${node.name || node.id}」输入连线数应为 ${meta.inputArity}，实际 ${checkedIn}`
      });
    }
    const actualOut = outCount.get(node.id) ?? 0;
    if (!meta.reusableOutputs && actualOut > meta.outputArity) {
      issues.push({
        nodeId: node.id,
        message: `节点「${node.name || node.id}」输出连线数不能超过 ${meta.outputArity}，实际 ${actualOut}`
      });
    }
  }

  // Kahn 判环：只用通过端点与端口校验的连线，避免无效连线造成误判
  const indegree = new Map<string, number>();
  nodes.forEach(node => indegree.set(node.id, inCount.get(node.id) ?? 0));
  const queue = nodes.filter(node => (indegree.get(node.id) ?? 0) === 0).map(node => node.id);
  const outgoing = new Map<string, string[]>();
  validEdges.forEach(edge => {
    const list = outgoing.get(edge.source) ?? [];
    list.push(edge.target);
    outgoing.set(edge.source, list);
  });
  let visited = 0;
  while (queue.length) {
    const id = queue.shift()!;
    visited += 1;
    for (const next of outgoing.get(id) ?? []) {
      const left = (indegree.get(next) ?? 0) - 1;
      indegree.set(next, left);
      if (left === 0) queue.push(next);
    }
  }
  if (visited < nodes.length) {
    issues.push({ message: "数据流存在环路，无法执行" });
  }
  return issues;
};
