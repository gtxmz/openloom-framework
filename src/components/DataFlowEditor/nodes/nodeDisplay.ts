/**
 * 数据流节点展示信息登记表
 *
 * 通用节点组件与节点库通过渲染键查询展示信息（名称/图标/分组）；
 * 内置节点使用固定图标，业务扩展节点取注册项 config，未注册 renderer 时回退通用样式。
 */

import type { Component } from "vue";
import type { DataFlowNodeGroup, DataFlowNodeExtension } from "../types/extension";
import type { DfNodeTypeMeta } from "../types/meta";
import {
  DATA_FLOW_GENERIC_RENDER_TYPE,
  getDataFlowNodeExtension,
  toDataFlowNodeType,
  toDataFlowRenderType
} from "../extension/register";

/** 节点展示信息 */
export interface DataFlowNodeDisplay {
  /** 显示名称 */
  label: string;
  /** iconify 图标名 */
  icon: string;
  /** 分组（决定节点色条） */
  group: DataFlowNodeGroup;
  /** 节点说明 */
  description?: string;
  /** 输入端口数 */
  inputs: number;
  /** 输出端口数 */
  outputs: number;
  /** 是否内存型节点（画布右上角展示「内存」标签） */
  memResident?: boolean;
}

/** 分组默认图标 */
export const GROUP_DEFAULT_ICON: Record<DataFlowNodeGroup, string> = {
  read: "carbon:data-base",
  process: "carbon:flow",
  script: "carbon:code",
  flow: "carbon:workflow",
  write: "carbon:save",
  var: "carbon:value-variable",
  output: "carbon:export",
  other: "carbon:notebook"
};

/** 内置节点图标（渲染键 → iconify 名） */
const BUILTIN_NODE_ICONS: Record<string, string> = {
  "df-dbRead": "carbon:data-base",
  "df-const": "carbon:data-table",
  "df-apiRead": "carbon:api",
  "df-mapping": "carbon:map",
  "df-script": "carbon:code",
  "df-filter": "carbon:filter",
  "df-sort": "carbon:sort-ascending",
  "df-dedupe": "carbon:copy",
  "df-limit": "carbon:cut",
  "df-aggregate": "carbon:chart-bar",
  "df-join": "carbon:link",
  "df-pivot": "carbon:rotate",
  "df-unpivot": "carbon:table-split",
  "df-branch": "carbon:branch",
  "df-conditionBranch": "carbon:branch",
  "df-loop": "carbon:repeat",
  "df-delay": "carbon:timer",
  "df-notify": "carbon:notification",
  "df-virtual": "carbon:dot-mark",
  "df-dbWrite": "carbon:save",
  "df-apiWrite": "carbon:send",
  "df-setVar": "carbon:value-variable",
  "df-apiOut": "carbon:export",
  "df-note": "carbon:notebook"
};

/** 渲染键 → 展示信息 */
const displayRegistry = new Map<string, DataFlowNodeDisplay>();

/**
 * 登记节点的展示信息（画布适配器初始化时调用）
 *
 * @param renderType 渲染键
 * @param display    展示信息
 */
export const setDataFlowNodeDisplay = (renderType: string, display: DataFlowNodeDisplay): void => {
  displayRegistry.set(renderType, display);
};

/**
 * 查询节点展示信息
 *
 * @param renderType 渲染键
 * @returns 展示信息；未登记时给通用样式
 */
export const getDataFlowNodeDisplay = (renderType: string): DataFlowNodeDisplay => {
  return (
    displayRegistry.get(renderType) ?? {
      label: "节点",
      icon: GROUP_DEFAULT_ICON.process,
      group: "process",
      inputs: 1,
      outputs: 1
    }
  );
};

/**
 * 渲染键对应的画布组件：业务节点未提供 renderer 时使用通用组件
 *
 * @param renderType       渲染键
 * @param genericComponent 通用节点组件
 * @returns 组件
 */
export const resolveDataFlowNodeComponent = (
  renderType: string,
  genericComponent: Component
): Component => {
  const ext: DataFlowNodeExtension | undefined = getDataFlowNodeExtension(renderType);
  return (ext?.renderer as Component | undefined) ?? genericComponent;
};

/**
 * 解析节点图标：业务扩展配置 > 内置图标 > 分组默认
 * <p>不依赖展示登记表，节点库未初始化时（如列表页打开帮助中心）也返回正确图标。</p>
 *
 * @param nodeType      后端节点类型
 * @param fallbackGroup 后端分组（扩展未指定分组时的回退）
 * @returns iconify 图标名
 */
export const resolveDataFlowNodeIcon = (
  nodeType: string,
  fallbackGroup: DataFlowNodeGroup
): string => {
  const renderType = toDataFlowRenderType(nodeType);
  const ext = getDataFlowNodeExtension(renderType);
  return (
    ext?.config.icon ??
    BUILTIN_NODE_ICONS[renderType] ??
    GROUP_DEFAULT_ICON[ext?.config.group ?? fallbackGroup] ??
    GROUP_DEFAULT_ICON.process
  );
};

/**
 * 按后端元数据初始化展示登记表（画布适配器创建时调用，含内置与业务节点）
 *
 * @param metas 后端 /dataflow/nodeTypes 下发的节点元数据
 */
export const initDataFlowNodeDisplays = (metas: DfNodeTypeMeta[]): void => {
  for (const meta of metas) {
    const renderType = toDataFlowRenderType(meta.type);
    const ext = getDataFlowNodeExtension(renderType);
    setDataFlowNodeDisplay(renderType, {
      label: ext?.config.label ?? meta.displayName,
      icon: resolveDataFlowNodeIcon(meta.type, meta.group),
      group: ext?.config.group ?? meta.group,
      description: ext?.config.description ?? meta.description,
      inputs: meta.inputArity ?? 1,
      outputs: meta.outputArity ?? 1,
      memResident: meta.memResident === true
    });
  }
  // 通用渲染节点：未知类型/未注册业务节点的兜底展示
  setDataFlowNodeDisplay(DATA_FLOW_GENERIC_RENDER_TYPE, {
    label: "节点",
    icon: GROUP_DEFAULT_ICON.process,
    group: "process",
    inputs: 1,
    outputs: 1
  });
};

/** 后端节点类型 → 渲染键（保存图数据后回显用） */
export const resolveRenderType = (nodeType: string): string => toDataFlowRenderType(nodeType);

/** 渲染键 → 后端节点类型（未知渲染键回退通用时返回空串，由页面提示类型缺失） */
export const resolveNodeType = (renderType: string): string => toDataFlowNodeType(renderType) ?? "";

/** 通用渲染键（未注册 renderer 的业务节点与未知节点） */
export const GENERIC_RENDER_TYPE = DATA_FLOW_GENERIC_RENDER_TYPE;
