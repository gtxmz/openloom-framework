import { reactive, type InjectionKey } from "vue";

// ============================================================
// 组件实例注册表（用于 api.callMethod 调用组件暴露的方法）
// ============================================================
const componentInstances = reactive<Record<string, any>>({});

/** 注册组件实例（由 ComponentRenderer 在 mounted 时调用） */
export function registerComponentInstance(componentId: string, instance: any) {
  componentInstances[componentId] = instance;
}

/** 注销组件实例（由 ComponentRenderer 在 unmount 时调用） */
export function unregisterComponentInstance(componentId: string) {
  delete componentInstances[componentId];
}

/** 获取已注册的组件实例 */
export function getComponentInstance(componentId: string): any {
  return componentInstances[componentId];
}

/**
 * 组件运行时状态
 * 存储 api.setReadonly / setDisabled / setVisible / setValue / setLoading / setProp 等调用产生的运行时状态，
 * 不修改 schema，仅在运行时影响组件行为
 */
export interface ComponentRuntimeState {
  readonly?: boolean;
  disabled?: boolean;
  hidden?: boolean;
  loading?: boolean;
  value?: any;
  /** 标记 value 是否已被显式设置（区分 undefined 值与未设置） */
  hasValue?: boolean;
  /** 通用属性覆盖（由 api.setProp 设置，优先级低于 readonly/disabled/loading 等专用方法） */
  propOverrides?: Record<string, any>;
}

/** 运行时状态 Map 类型（组件 ID → 运行时状态） */
export type RuntimeStates = Record<string, ComponentRuntimeState>;

/** provide/inject key，由预览/渲染入口创建并提供 */
export const RUNTIME_STATES_KEY: InjectionKey<RuntimeStates> = Symbol("runtimeStates");

/**
 * 创建响应式运行时状态存储
 * 每次预览实例创建一份，关闭预览后自然释放
 */
export function createRuntimeStates(): RuntimeStates {
  return reactive<RuntimeStates>({});
}

/** 获取指定组件的运行时状态（可能为 undefined） */
export function getRuntimeState(states: RuntimeStates | null, id: string): ComponentRuntimeState | undefined {
  return states?.[id];
}

/** 设置指定组件的运行时状态字段 */
export function setRuntimeState(states: RuntimeStates | null, id: string, patch: Partial<ComponentRuntimeState>): void {
  if (!states) return;
  states[id] = { ...(states[id] || {}), ...patch };
}
