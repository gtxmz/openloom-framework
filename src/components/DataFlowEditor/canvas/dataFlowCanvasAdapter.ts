/**
 * 数据流画布适配器：把数据流节点元数据与图定义接入通用画布内核（useWorkflow / WorkflowCanvas）。
 *
 * 图数据中的节点 type 为后端节点类型（builtin:* / biz:*），画布渲染键经 register 模块映射；
 * 边定义使用 source/target/sourcePort/targetPort，锚点 id 编码端口下标。
 */

import type LogicFlow from "@logicflow/core";
import type { WorkflowNodeAdapter } from "@/components/WorkflowEditor/hooks/useWorkflow";
import { registerSmartEdge } from "@/components/WorkflowEditor/plugins/registerSmartEdge";
import {
  buildAnchorId,
  parseAnchorPort,
  registerDataFlowNodes,
  type DataFlowNodeRegisterItem
} from "./registerDataFlowNodes";
import DataFlowNode from "../nodes/DataFlowNode.vue";
import NoteNode from "../nodes/NoteNode.vue";
import { initDataFlowNodeDisplays, resolveDataFlowNodeComponent } from "../nodes/nodeDisplay";
import {
  BUILTIN_DATA_FLOW_NODE_KEYS,
  DATA_FLOW_GENERIC_RENDER_TYPE,
  DATA_FLOW_LF_PREFIX,
  getDataFlowLfType,
  getDataFlowNodeExtension,
  parseDataFlowRenderType,
  toDataFlowNodeType,
  toDataFlowRenderType
} from "../extension/register";
import type { DfEdgeSpec, DfNodeTypeMeta } from "../types/meta";

/** 循环容器内部流程的脚本默认模板：不注入 rows，直接处理当前迭代行并返回（或返回 null 不输出） */
const LOOP_SCRIPT_TEMPLATE = `// 循环容器内部流程：item 为当前迭代行（Map），index 为迭代序号（从 0 开始）
// columns 为列结构，vars 可读写；平台能力：db（默认数据源 EasyEntityQuery）、files（文件服务）、log
// 不注入 rows：直接处理当前行 item；返回当前行 Map（如 return item）作为子图内下游节点的输入，
// 返回 null 表示本次迭代不输出行
// 输出列恒等于输入列：新增字段请在循环容器上游「字段映射」追加空列后在此填值，未知列会报错
return item;
`;

/**
 * 创建数据流画布适配器
 *
 * @param metas     后端 /dataflow/nodeTypes 下发的节点元数据（内置 + 业务扩展）
 * @param nestDepth 当前画布的循环嵌套深度（根画布 0；子流程画布 ≥1，脚本默认模板随场景切换）
 * @returns 供 WorkflowCanvas / useWorkflow 使用的节点适配器
 */
export const createDataFlowNodeAdapter = (metas: DfNodeTypeMeta[], nestDepth = 0): WorkflowNodeAdapter => {
  initDataFlowNodeDisplays(metas);
  const metaByType = new Map(metas.map(meta => [meta.type, meta]));

  // 注册集合：内置 15 个 + 后端元数据中的业务节点 + 通用兜底
  const registerItems: DataFlowNodeRegisterItem[] = [];
  const registeredRenderTypes = new Set<string>();
  const nodeTypes: string[] = [
    ...BUILTIN_DATA_FLOW_NODE_KEYS.map(key => `builtin:${key}`),
    ...metas.map(meta => meta.type).filter(type => !type.startsWith("builtin:"))
  ];
  for (const nodeType of nodeTypes) {
    const renderType = toDataFlowRenderType(nodeType);
    if (renderType === DATA_FLOW_GENERIC_RENDER_TYPE || registeredRenderTypes.has(renderType)) continue;
    registeredRenderTypes.add(renderType);
    const meta = metaByType.get(nodeType);
    const isNote = nodeType === "builtin:note";
    registerItems.push({
      lfType: getDataFlowLfType(nodeType),
      component: isNote ? NoteNode : resolveDataFlowNodeComponent(renderType, DataFlowNode),
      inputs: meta?.inputArity ?? 1,
      outputs: meta?.outputArity ?? 1,
      reusableInputs: meta?.reusableInputs === true,
      reusableOutputs: meta?.reusableOutputs === true,
      decorative: isNote || meta?.decorative === true
    });
  }
  registerItems.push({
    lfType: `${DATA_FLOW_LF_PREFIX}${DATA_FLOW_GENERIC_RENDER_TYPE}`,
    component: DataFlowNode,
    inputs: 1,
    outputs: 1
  });

  return {
    register(lf: LogicFlow) {
      registerDataFlowNodes(lf, registerItems);
      registerSmartEdge(lf);
    },
    toLfType: type => getDataFlowLfType(type),
    fromLfNode: node => {
      const renderType = parseDataFlowRenderType(node?.type);
      return (renderType ? toDataFlowNodeType(renderType) : null) ?? node?.properties?._nodeType ?? "";
    },
    defaultProperties: type => {
      const meta = metaByType.get(type);
      const properties: Record<string, any> = {};
      for (const field of meta?.properties ?? []) {
        if (field.defaultValue !== undefined && field.defaultValue !== null) {
          properties[field.name] = field.defaultValue;
        }
      }
      // 循环容器内部流程的脚本参数/返回契约与主图不同，默认模板按场景切换
      if (nestDepth > 0 && type === "builtin:script") {
        properties.code = LOOP_SCRIPT_TEMPLATE;
      }
      return properties;
    },
    defaultName: type => {
      const meta = metaByType.get(type);
      if (meta?.displayName) return meta.displayName;
      return getDataFlowNodeExtension(toDataFlowRenderType(type))?.config.label ?? "节点";
    },
    // 备注说明节点可缩放，尺寸需随图定义持久化（其余节点尺寸固定取元数据）
    keepsNodeSize: type => type === "builtin:note",
    toLfEdge: (edge: DfEdgeSpec) => ({
      id: edge.id,
      type: "smart-polyline",
      sourceNodeId: edge.source,
      targetNodeId: edge.target,
      sourceAnchorId: buildAnchorId(edge.source, "out", edge.sourcePort ?? 0),
      targetAnchorId: buildAnchorId(edge.target, "in", edge.targetPort ?? 0),
      text: "",
      properties: { ...(edge.properties ?? {}) }
    }),
    fromLfEdge: (edge: any): DfEdgeSpec => ({
      id: edge.id,
      source: edge.sourceNodeId,
      target: edge.targetNodeId,
      sourcePort: parseAnchorPort(edge.sourceAnchorId, "out") ?? 0,
      targetPort: parseAnchorPort(edge.targetAnchorId, "in") ?? 0,
      properties: { ...(edge.properties ?? {}) }
    })
  };
};
