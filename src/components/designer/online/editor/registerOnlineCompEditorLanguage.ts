/**
 * 在线组件编辑页语言能力注册入口
 * 页面顶层调用一次即可：注册 vue-sfc 词法、语言级补全与定义跳转，并在开发期校验组件清单与实际全局注册是否漂移。
 */

import type { App } from "vue";
import { getEnv } from "@/config/env";
import { assertCatalogConsistency, getCatalogTagNames } from "../componentsCatalog";
import { registerVueSfcLanguage } from "./vueSfcLanguage";
import { registerVueSfcCompletions } from "./vueSfcCompletions";
import { registerVueSfcDefinitionProvider } from "./vueSfcDefinitions";

let registered = false;

/**
 * @param app 传入当前应用实例时，开发期会额外校验组件清单覆盖度（生产环境忽略）
 */
export function registerOnlineCompEditorLanguage(app?: App): void {
  if (registered) return;
  registered = true;
  // 词法依赖组件清单：未登记的标签会被判为 unknown（斜体提示）
  registerVueSfcLanguage(getCatalogTagNames());
  registerVueSfcCompletions();
  registerVueSfcDefinitionProvider();
  if (app && getEnv("MODE") === "development") {
    assertCatalogConsistency(app);
  }
}
