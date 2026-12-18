/**
 * 设计器组件统一注册入口
 * 导入所有分组组件配置并注册到全局 registry
 */

import { componentRegistry } from "./registry";
import { formComponents } from "./formComponents";
import { layoutComponents } from "./layoutComponents";
import { displayComponents } from "./displayComponents";
import { chartComponents } from "./chartComponents";
import { mobileComponents } from "./mobileComponents";
import { bizComponents } from "./bizComponents";
import { aiComponents } from "./aiComponents";

// 统一注册所有组件
componentRegistry.registerAll(formComponents);
componentRegistry.registerAll(layoutComponents);
componentRegistry.registerAll(displayComponents);
componentRegistry.registerAll(chartComponents);
componentRegistry.registerAll(mobileComponents);
componentRegistry.registerAll(bizComponents);
componentRegistry.registerAll(aiComponents);

export { componentRegistry, getComponentDisplayName, registryVersion } from "./registry";
export { formComponents } from "./formComponents";
export { layoutComponents } from "./layoutComponents";
export { displayComponents } from "./displayComponents";
export { chartComponents } from "./chartComponents";
export { mobileComponents } from "./mobileComponents";
export { bizComponents } from "./bizComponents";
export { aiComponents } from "./aiComponents";
