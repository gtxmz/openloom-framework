/**
 * vue-sfc 跳转到定义（Ctrl+点击 / F12）
 * <p>vue-sfc 是自研语言，Monaco 的 TS 语言服务不参与，故注册 DefinitionProvider，
 * 用 {@link buildSfcSymbolIndex} 建立脚本声明与 CSS 类选择器索引后做同名跳转。</p>
 * <p>索引按模型版本缓存：内容变化后首次跳转重建一次，避免每次点击重新扫描全文。</p>
 */

import * as monaco from "@/components/MonacoEditor/monaco";
import { buildSfcSymbolIndex, resolveSfcDefinition, type SfcSymbolIndex } from "./vueSfcSymbols";
import { ONLINE_VUE_LANGUAGE_ID, VUE_SFC_LANGUAGE_ID } from "./vueSfcLanguage";
import { isOnlineVolarReady } from "./volar/volarClient";

interface CachedIndex {
  versionId: number;
  text: string;
  index: SfcSymbolIndex;
}

const indexCache = new WeakMap<monaco.editor.ITextModel, CachedIndex>();
let registered = false;

/** 取当前模型版本对应的符号索引 */
function getSymbolIndex(model: monaco.editor.ITextModel): CachedIndex {
  const versionId = model.getVersionId();
  const cached = indexCache.get(model);
  if (cached && cached.versionId === versionId) return cached;
  const text = model.getValue();
  const entry: CachedIndex = { versionId, text, index: buildSfcSymbolIndex(text) };
  indexCache.set(model, entry);
  return entry;
}

/** 注册 vue-sfc 定义跳转（全局只注册一次） */
export function registerVueSfcDefinitionProvider(): void {
  if (registered) return;
  registered = true;
  // 在线组件专用 id 同样挂载：Volar 就绪前用符号索引兜底，就绪后交给语言服务
  for (const languageId of [VUE_SFC_LANGUAGE_ID, ONLINE_VUE_LANGUAGE_ID]) {
    monaco.languages.registerDefinitionProvider(languageId, {
      provideDefinition: (model, position) => {
        if (isOnlineVolarReady()) return null;
        const { text, index } = getSymbolIndex(model);
        const target = resolveSfcDefinition(index, text, model.getOffsetAt(position));
        if (!target) return null;
        const start = model.getPositionAt(target.offset);
        const end = model.getPositionAt(target.offset + target.length);
        return {
          uri: model.uri,
          range: {
            startLineNumber: start.lineNumber,
            startColumn: start.column,
            endLineNumber: end.lineNumber,
            endColumn: end.column
          }
        };
      }
    });
  }
}
