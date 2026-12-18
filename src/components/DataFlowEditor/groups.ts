import type { DataFlowNodeGroup } from "./types/extension";

/**
 * 节点库分组展示配置（节点库与使用帮助共用，保证分类口径单一来源）。
 */

/** 分组展示顺序（变量输出、接口输出均并入「数据输出」展示分组，不单列） */
export const GROUP_ORDER: DataFlowNodeGroup[] = ["read", "process", "script", "flow", "write", "other"];

/** 分组展示名 */
export const GROUP_LABELS: Record<DataFlowNodeGroup, string> = {
  read: "数据输入",
  process: "数据处理",
  script: "脚本",
  flow: "流程",
  write: "数据输出",
  var: "数据输出",
  output: "数据输出",
  other: "其他"
};

/** 各展示分组包含的后端节点分组：变量输出、接口输出并入「数据输出」分类 */
export const GROUP_MEMBERS: Record<DataFlowNodeGroup, DataFlowNodeGroup[]> = {
  read: ["read"],
  process: ["process"],
  script: ["script"],
  flow: ["flow"],
  write: ["write", "var", "output"],
  var: ["var"],
  output: ["output"],
  other: ["other"]
};
