/**
 * 数据处理流节点扩展类型
 * 描述业务侧通过 createOpenloomApp({ dataFlow }) 注册自定义画布节点与属性控件时的契约
 * @see registerDataFlowExtensions 注册入口与全部校验规则
 */

import type { Component } from "vue";

/**
 * 数据流节点分组（与后端 NodeTypeMeta.group 同口径，节点库按此分栏）
 */
export type DataFlowNodeGroup = "read" | "process" | "script" | "flow" | "write" | "var" | "output" | "other";

/**
 * 节点渲染器传入形态：组件本体，或懒加载函数
 * 推荐传懒加载函数（如 () => import("./XxxNode.vue")），组件 chunk 留在业务构建产物中按需加载
 */
export type DataFlowRendererInput = Component | (() => Promise<Component | { default: Component }>);

/**
 * 业务节点展示配置（节点库与通用节点渲染使用；属性面板仍由后端 propertySchema 驱动）
 */
export interface DataFlowNodeConfig {
  /** 节点显示名称（必填） */
  label: string;
  /** 节点分组 */
  group: DataFlowNodeGroup;
  /** 节点说明（节点库悬停提示） */
  description?: string;
  /** 图标（iconify 名，如 "carbon:flow"），缺省用分组默认图标 */
  icon?: string;
  /** 输入端口数，缺省 1（与后端 inputArity 保持一致） */
  inputs?: number;
  /** 输出端口数，缺省 1 */
  outputs?: number;
}

/**
 * 业务自定义节点：画布渲染注册项
 * nodeType 与后端 NodeHandler.type 对齐（后端强制 biz:{模块}:{节点} 分段，前端启动期同口径拒绝冒充内置）
 */
export interface DataFlowNodeExtension {
  /** 画布渲染注册键：必须以 "df-x-" 开头（如 "df-x-hcmSample"），避免与内置渲染键冲突 */
  type: string;
  /** 对应后端节点类型：必须以 "biz:" 开头（如 "biz:hcm:sample"），未提供 renderer 时也必须声明 */
  nodeType: string;
  /** 节点展示配置 */
  config: DataFlowNodeConfig;
  /** 画布节点渲染器，缺省时使用通用节点渲染（名称取 config.label） */
  renderer?: DataFlowRendererInput;
}

/**
 * 业务自定义属性编辑控件
 * 后端 propertySchema 中 type 为 "x-" 前缀的字段，由对应控件渲染
 */
export interface DataFlowPropertyEditorExtension {
  /** 控件类型：必须以 "x-" 开头，禁止与内置控件类型（string/sql/condition 等）撞名 */
  type: string;
  /** 编辑器组件（本体或懒加载函数） */
  editor: DataFlowRendererInput;
}

/**
 * createOpenloomApp({ dataFlow }) 的载荷
 */
export interface DataFlowExtensions {
  /** 业务自定义节点清单 */
  nodes?: DataFlowNodeExtension[];
  /** 业务自定义属性编辑控件清单 */
  propertyEditors?: DataFlowPropertyEditorExtension[];
}
