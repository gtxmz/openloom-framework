/**
 * 设计器业务扩展类型
 * 描述业务侧通过 createOpenloomApp({ designer }) 注册自定义组件与属性编辑控件时的契约
 * @see registerDesignerExtensions 注册入口与全部校验规则
 */

import type { Component } from "vue";
import type { ComponentConfigModel, PropConfigItem } from "./component";
import type { ModelBindingRule } from "./modelTypeMapping";

/**
 * 渲染器传入形态：组件本体，或懒加载函数
 * 推荐传懒加载函数（如 () => import("./XxxRenderer.vue")），组件 chunk 留在业务构建产物中按需加载
 */
export type DesignerRendererInput = Component | (() => Promise<Component | { default: Component }>);

/**
 * 渲染器需响应的运行时状态名（ComponentRuntimeState 的布尔字段子集）
 * hidden 由框架层处理（ComponentRenderer.isHidden 直接短路渲染），无需声明
 */
export type RuntimeStateName = "disabled" | "readonly" | "loading";

/**
 * 单个自定义设计器组件：物料配置 + 渲染器 + 模型绑定一体化声明
 * 一体化结构可直接杜绝「注册了物料但没注册渲染器」的半注册状态
 */
export interface DesignerComponentExtension {
  /** 物料配置，type 必须以 "x-" 开头 */
  config: ComponentConfigModel;
  /** PC 渲染器，config.platform 含 "pc" 时必填 */
  renderer?: DesignerRendererInput;
  /** 移动端渲染器，缺省时移动端回退 PC 渲染器（与内置组件行为一致） */
  mobileRenderer?: DesignerRendererInput;
  /** 表单类组件需要「从数据模型绑定字段」时提供 */
  modelBinding?: ModelBindingRule;
  /**
   * 渲染器响应的运行时状态声明（表单类组件必填且必须含 "disabled"）。
   * 节点字段权限与 api.setDisabled / api.setReadonly / api.setLoading 会把对应布尔值合并进 schema.props，
   * 声明即承诺「渲染器会消费该属性」：表单类组件缺 "disabled" 时启动期直接报错；
   * 运行期仍可在控制台看到未响应禁用的开发告警（见 ComponentRenderer）。
   * propOverrides（api.setProp 通用属性覆盖）为透传语义、hidden 由框架层处理，均无需声明。
   */
  respondsTo?: readonly RuntimeStateName[];
}

/** 自定义属性编辑控件：扩展 propConfigs 中可用的输入控件类型 */
export interface PropEditorExtension {
  /** 控件类型，必须以 "x-" 开头 */
  type: string;
  /** 编辑器组件（本体或懒加载函数） */
  editor: DesignerRendererInput;
}

/**
 * 属性编辑控件统一契约：内置与自定义控件同守此约
 * emit: "update:modelValue"
 */
export interface PropEditorProps {
  /** 该属性的配置项 */
  config: PropConfigItem;
  /** 当前值（已应用 defaultValue 回退） */
  modelValue: any;
  /** 当前组件全部 props，供 options/min/max/show 等函数形态字段求值 */
  allProps: Record<string, any>;
  /** config.validate 产生的错误信息 */
  error?: string;
  /** 组合型控件写兄弟属性（非本控件 config.name 的字段）时用，由 AttributePanel 注入并转发到 onPropChange，保证写路径唯一收口 */
  onSiblingChange?: (name: string, value: any) => void;
}

/** createOpenloomApp({ designer }) 的载荷 */
export interface DesignerExtensions {
  /** 自定义设计器组件清单 */
  components?: DesignerComponentExtension[];
  /** 自定义属性编辑控件清单 */
  propEditors?: PropEditorExtension[];
}
