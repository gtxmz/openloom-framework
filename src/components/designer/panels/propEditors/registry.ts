/**
 * 属性编辑控件注册表
 * 内置 38 种控件（builtin.ts 顶层副作用注册）与业务自定义控件（x- 前缀）统一收敛于此，
 * AttributePanel 通过 getPropEditor 查表分发，机制内无按控件类型的特例分支
 */

import type { Component } from "vue";

export const propEditorRegistry = new Map<string, Component>();

/** 查找属性编辑控件，未注册返回 undefined（面板侧回退 UnknownPropEditor 占位） */
export function getPropEditor(type: string): Component | undefined {
  return propEditorRegistry.get(type);
}
