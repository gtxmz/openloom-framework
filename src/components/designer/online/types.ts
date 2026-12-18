/**
 * 在线组件类型定义
 * 编译产物在保存/发布时生成并入库，运行时只加载产物求值，不加载编译器。
 */

import type {
  ComponentConfigModel,
  ComponentDropZoneConfig,
  ComponentSchema,
  EventConfigItem,
  PropConfigItem,
  PlatformType,
  ComponentSlotConfig
} from "../types";

/** 编译产物（script / render / scoped CSS / 依赖 / scopeId） */
export interface OnlineArtifact {
  /** 生成产物的编译器版本（升级 Vue 后用于识别需重新编译的组件） */
  compilerVersion: string;
  /** 样式作用域 ID（data-v-xxx），须与 style 中的选择器一致 */
  scopeId: string;
  /** 产物声明使用的依赖模块（白名单：vue、@open-loom.com/sdk） */
  deps: string[];
  /** 组件对象定义代码（const __comp = {...}） */
  script: string;
  /** 渲染函数代码（function render(...) {...}） */
  render: string;
  /** scoped CSS 文本 */
  style: string;
}

/** 在线组件元数据（物料，不含产物；对应后端 meta 列的 JSON） */
export interface OnlineMaterialMeta {
  /** 属性面板配置 */
  propConfigs?: PropConfigItem[];
  /** 样式面板配置 */
  styleConfigs?: PropConfigItem[];
  /** 事件配置 */
  eventConfigs?: EventConfigItem[];
  /** 暴露的方法 */
  methods?: ComponentConfigModel["methods"];
  /** 具名插槽声明 */
  slots?: ComponentSlotConfig[];
  /**
   * 动态落区声明：落区由组件模板中的 `<SchemaDropZone zone="...">` 自行渲染，
   * 位置与数量随组件 DOM（如明细工具栏、每一列）变化，子组件存入 schema.slots[key]。
   * 声明后画布不再为该组件生成外部通用插槽区。
   */
  dropZones?: ComponentDropZoneConfig[];
  /** 是否容器（缺省按 slots 是否为空推断） */
  isContainer?: boolean;
  /** 拖入画布时的默认 Schema（id 由设计器分配） */
  defaultSchema?: Omit<ComponentSchema, "id">;
  /** 支持的平台（缺省双端） */
  platform?: PlatformType[];
  /**
   * 运行时状态响应声明（表单类组件建议声明且含 "disabled"）。
   * 在线组件的 props 会整体透传给 SFC，SFC 侧声明同名 props 即完成消费。
   */
  respondsTo?: Array<"disabled" | "readonly" | "loading">;
  /**
   * 是否为明细容器（字段归父组件所有）：注册时合入 defaultSchema.props.__ownedTable = true，
   * 使流程字段权限向组件下发 __rowPerm / __columnPerms；列定义请同时在
   * defaultSchema.props.columns 声明（[{ field, label }]）。
   */
  ownedTable?: boolean;
}

/** 编译失败明细 */
export interface OnlineCompileIssue {
  /** 错误描述 */
  message: string;
  /** 源码行号（可定位时提供） */
  line?: number;
  /** 源码列号 */
  column?: number;
}
