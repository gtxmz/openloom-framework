/**
 * 设计器类型定义统一导出
 */
import type { InjectionKey, Ref } from "vue";
import type { DataModel } from "@/components/WorkflowEditor/types";

// Schema 核心类型
export type { EventAction, FormRule, ComponentSchema, PageSchema, WatermarkConfig, ApiDefinition } from "./schema";

// 组件配置模型类型
export type {
  ComponentGroup,
  PlatformType,
  DictShape,
  PropItemType,
  PropConfigItem,
  ListItemFieldConfig,
  EventParam,
  EventConfigItem,
  ComponentConfigModel,
  ComponentSlotConfig,
  ComponentDropZoneConfig
} from "./component";

// 组件类型（从 rendererMap 的 key 自动推断）
export type { DesignerComponentType } from "../materials/rendererMap";

// 数据模型绑定规则（业务侧声明自定义组件的 modelBinding 需要）
export type { ModelBindingRule, ModelFieldType } from "./modelTypeMapping";

// 业务扩展契约（createOpenloomApp({ designer }) 载荷）
export type {
  DesignerRendererInput,
  DesignerComponentExtension,
  RuntimeStateName,
  PropEditorExtension,
  PropEditorProps,
  DesignerExtensions
} from "./extension";

// 设计器状态类型
export type {
  DesignerMode,
  DeviceType,
  DesignerPlatform,
  SidebarPanelType,
  HistoryRecord,
  DesignerState,
  DragEventData
} from "./designer";

/** 数据模型注入键（父组件传入，设计器内部通过 inject 获取） */
export const DESIGNER_DATA_MODEL_KEY = Symbol("designer-data-model") as InjectionKey<Ref<DataModel[]>>;
