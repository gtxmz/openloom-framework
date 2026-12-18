/**
 * 业务自定义组件的运行时状态响应声明表（`respondsTo`）。
 *
 * 注册仅发生在 createOpenloomApp 启动期，非响应式普通 Map。
 * 渲染入口据此判断自定义组件是否具备原生只读能力：声明了 "readonly" 的组件在权限只读时
 * 保留 readonly 属性（不折回 disabled），未声明的按禁用兜底，保证只读不会把控件解锁。
 */

import type { RuntimeStateName } from "../types/extension";

const EMPTY_STATES: ReadonlySet<RuntimeStateName> = new Set();

const customRuntimeStates = new Map<string, ReadonlySet<RuntimeStateName>>();

/** 写入自定义组件的响应状态声明（重复注册由 registerDesignerExtensions 拦截，此处直接覆盖） */
export function setCustomRespondsTo(type: string, states: readonly RuntimeStateName[] | undefined): void {
  customRuntimeStates.set(type, states?.length ? new Set(states) : EMPTY_STATES);
}

/** 读取自定义组件的响应状态声明，未注册返回空集合 */
export function getCustomRespondsTo(type: string): ReadonlySet<RuntimeStateName> {
  return customRuntimeStates.get(type) ?? EMPTY_STATES;
}
