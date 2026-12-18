/**
 * 设计器状态类型
 * 描述设计器运行时的全局状态和交互数据
 */

import type { PageSchema } from "./schema";

/** 设计器模式：设计态 / 预览态 */
export type DesignerMode = "design" | "preview";

/** 设备类型：PC端 / 移动端 */
export type DeviceType = "pc" | "mobile";

/** 设计器平台参数：由外部传入，决定设计器支持的平台范围 */
export type DesignerPlatform = "pc" | "mobile" | "all";

/** 左侧侧边栏可切换的面板类型 */
export type SidebarPanelType = "component" | "source" | "outline" | "api" | "model";

/**
 * 历史记录快照
 * 用于实现撤销/重做功能
 */
export interface HistoryRecord {
  /** 快照时间戳 */
  timestamp: number;
  /** 页面 Schema 快照 */
  snapshot: PageSchema;
  /** 操作描述（如"添加按钮组件"、"修改输入框属性"） */
  description: string;
}

/**
 * 设计器全局状态
 * 作为 Pinia Store 的 state 类型
 */
export interface DesignerState {
  /** 当前编辑的页面 Schema */
  pageSchema: PageSchema;
  /** 当前选中的组件 ID，null 表示未选中 */
  selectedComponentId: string | null;
  /** 设计器当前模式 */
  mode: DesignerMode;
  /** 当前预览设备类型 */
  device: DeviceType;
  /** 是否有未保存的更改 */
  isDirty: boolean;
  /** 历史记录栈 */
  history: HistoryRecord[];
  /** 当前历史记录指针位置（-1 表示无历史） */
  historyIndex: number;
}

/**
 * 拖拽事件数据
 * 从组件面板拖拽到画布时携带的数据
 */
export interface DragEventData {
  /** 被拖拽的组件类型标识 */
  type: string;
  /** 组件配置模型（用于生成默认 Schema） */
  componentConfig: any;
}
