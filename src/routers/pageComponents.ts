import type { Component } from "vue";

// 业务页面组件映射（业务侧 import.meta.glob("@/views/**/*.vue") 的产物，键形如 "/src/views/xxx.vue"）。
// 动态路由解析菜单 component 时业务优先、可插拔模块次之、包内内置 views 兜底，
// 因此业务可覆盖模块与包内同名路径的页面
let businessComponents: Record<string, () => Promise<Component>> = {};
let moduleComponents: Record<string, () => Promise<Component>> = {};
let mergedComponents: Record<string, () => Promise<Component>> = {};

const rebuildMerged = () => {
  mergedComponents = { ...moduleComponents, ...businessComponents };
};

/**
 * 注册业务页面组件（累积合并，同名业务页面覆盖此前注册项）
 */
export const registerPageComponents = (components?: Record<string, () => Promise<Component>>) => {
  if (!components) return;
  businessComponents = { ...businessComponents, ...components };
  rebuildMerged();
};

/**
 * 注册可插拔模块页面组件（累积合并，同名模块页面后注册者优先，业务页面始终优先于模块）
 */
export const registerModulePageComponents = (components?: Record<string, () => Promise<Component>>) => {
  if (!components) return;
  moduleComponents = { ...moduleComponents, ...components };
  rebuildMerged();
};

/**
 * 获取业务与模块页面的合并映射（业务优先）
 */
export const getExtraPageComponents = () => mergedComponents;
