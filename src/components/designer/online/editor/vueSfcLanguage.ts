/**
 * vue-sfc 语言注册
 * 幂等注册语言 id、Monarch 词法与语言配置；重复调用只刷新组件名清单（切换平台/清单变化时）。
 */

import * as monaco from "@/components/MonacoEditor/monaco";
import { buildVueSfcMonarch } from "./vueSfcMonarch";

/** 在线组件编辑器使用的语言 id */
export const VUE_SFC_LANGUAGE_ID = "vue-sfc";
/**
 * 在线组件源码编辑器专用语言 id
 * <p>与 vue-sfc 共用词法与配色，但语言特性（Volar）只挂在此 id 上，
 * 避免影响版本对比等其它 vue-sfc 模型。</p>
 */
export const ONLINE_VUE_LANGUAGE_ID = "openloom-online-vue";

const LANGUAGE_IDS = [VUE_SFC_LANGUAGE_ID, ONLINE_VUE_LANGUAGE_ID];

let languageRegistered = false;

/** 注册（或刷新）vue-sfc 与在线组件语言 */
export function registerVueSfcLanguage(components: string[]): void {
  if (!languageRegistered) {
    languageRegistered = true;
    monaco.languages.register({
      id: VUE_SFC_LANGUAGE_ID,
      extensions: [".vue"],
      aliases: ["Vue SFC", "vue"]
    });
    // 专用 id 不做扩展名推断，仅由在线组件编辑页显式指定
    monaco.languages.register({
      id: ONLINE_VUE_LANGUAGE_ID,
      aliases: ["Vue SFC (在线组件)"]
    });
    const configuration: monaco.languages.LanguageConfiguration = {
      comments: { blockComment: ["<!--", "-->"] },
      brackets: [
        ["{", "}"],
        ["[", "]"],
        ["(", ")"]
      ],
      autoClosingPairs: [
        { open: "{", close: "}" },
        { open: "[", close: "]" },
        { open: "(", close: ")" },
        { open: '"', close: '"', notIn: ["string", "comment"] },
        { open: "'", close: "'", notIn: ["string", "comment"] },
        { open: "`", close: "`", notIn: ["string", "comment"] }
      ],
      surroundingPairs: [
        { open: "{", close: "}" },
        { open: "[", close: "]" },
        { open: "(", close: ")" },
        { open: '"', close: '"' },
        { open: "'", close: "'" },
        { open: "`", close: "`" }
      ]
    };
    for (const id of LANGUAGE_IDS) monaco.languages.setLanguageConfiguration(id, configuration);
  }
  const monarch = buildVueSfcMonarch(components) as unknown as monaco.languages.IMonarchLanguage;
  for (const id of LANGUAGE_IDS) monaco.languages.setMonarchTokensProvider(id, monarch);
}
