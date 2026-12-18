/**
 * 业务自定义组件渲染器表
 * 注册仅发生在 createOpenloomApp 启动期（早于任何渲染求值），故使用非响应式普通 Map
 * 查询入口在 ComponentRenderer，优先级低于内置渲染器表
 */

import type { Component } from "vue";

type RendererDevice = "pc" | "mobile";

const customRenderers = new Map<string, Partial<Record<RendererDevice, Component>>>();

/** 写入自定义渲染器（同 type 同设备重复写入会覆盖，type 唯一性由 registerDesignerExtensions 把关） */
export function setCustomRenderer(type: string, device: RendererDevice, comp: Component): void {
  const entry = customRenderers.get(type) ?? {};
  entry[device] = comp;
  customRenderers.set(type, entry);
}

/** 读取自定义渲染器，未注册返回 undefined */
export function getCustomRenderer(type: string, device: RendererDevice): Component | undefined {
  return customRenderers.get(type)?.[device];
}
