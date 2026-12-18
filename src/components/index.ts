import { type App, defineAsyncComponent } from "vue";
import { setupSharedComponents } from "./shared";

// designer 内部的渲染器由各 rendererMap 按需 import 使用，不参与全局注册；
// 且 PC/移动端存在同名渲染器（如 InputRenderer.vue），全局注册会触发重复注册告警。
// shared 为跨端通用组件，由 setupSharedComponents 统一注册（移动端也调用，故不参与 glob）
const components = import.meta.glob(["./**/*.vue", "!./designer/**", "!./shared/**"]);

export function setupComponents(app: App<Element>) {
  for (const [key, value] of Object.entries(components)) {
    let name = key.substring(key.lastIndexOf("/") + 1, key.lastIndexOf("."));
    if (name === "index") {
      const lastIndex = key.lastIndexOf("/", key.lastIndexOf("/") - 1);
      name = key.substring(lastIndex + 1, key.lastIndexOf("/"));
    }
    if (name === "Grid" || name === "Loading") {
      //console.log(app.component(name));
    } else {
      app.component(name, defineAsyncComponent(value as any));
    }
  }
  setupSharedComponents(app);
}
