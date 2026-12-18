/**
 * 元数据 JSON 补全
 * <p>只挂在在线组件编辑页元数据 JSON 视图上（通过 MonacoEditor 的 completionProvider 传入），
 * 不全局注册 json 语言，避免污染请求体等其他 JSON 编辑器。</p>
 */

import * as monaco from "@/components/MonacoEditor/monaco";
import {
  META_TOP_LEVEL_KEYS,
  PLATFORM_VALUES,
  PROP_CONFIG_KEYS,
  PROP_ITEM_TYPES,
  PROP_TYPE_LABELS,
  RESPONDS_TO_VALUES
} from "../metaSchema";

/** 与 MonacoEditor completionProvider prop 结构一致的 provider */
export interface MetaCompletionProvider {
  triggerCharacters?: string[];
  provideCompletionItems: (
    model: monaco.editor.ITextModel,
    position: monaco.Position
  ) => monaco.languages.ProviderResult<monaco.languages.CompletionList>;
}

/** 常见子结构键（按需全量给出，避免为几十种嵌套写分支） */
const STRUCT_KEYS = [
  "key",
  "label",
  "default",
  "name",
  "description",
  "params",
  "returns",
  "platform",
  "slots",
  "defaultSchema",
  "propConfigs",
  "styleConfigs",
  "eventConfigs",
  "methods",
  "props",
  "columns",
  "input",
  "field",
  "respondsTo",
  "ownedTable",
  "isContainer",
  "type",
  "value"
];

/** 光标前是否处在字符串内部（用于决定是否补引号） */
function inString(prefix: string): boolean {
  const quotes = (prefix.match(/"/g) ?? []).length;
  return quotes % 2 === 1;
}

/** 创建元数据补全 provider */
export function createMetaCompletionProvider(): MetaCompletionProvider {
  return {
    triggerCharacters: ['"', ":", "["],
    provideCompletionItems: (model, position) => {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endLineNumber: position.lineNumber,
        endColumn: word.endColumn
      };
      const prefix = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
      const quoted = !inString(prefix);
      const quote = (value: string) => (quoted ? `"${value}"` : value);

      const makeValue = (label: string, insertText: string, detail: string, index: number) => ({
        label,
        kind: monaco.languages.CompletionItemKind.Value,
        detail,
        documentation: detail,
        insertText,
        sortText: `0${String(index).padStart(3, "0")}`,
        range
      });

      // 属性控件类型：`"type": "in`
      if (/"type"\s*:\s*"[^"]*$/.test(prefix)) {
        return {
          suggestions: PROP_ITEM_TYPES.map((type, index) => makeValue(type, quote(type), PROP_TYPE_LABELS[type] ?? "属性控件类型", index))
        };
      }

      // respondsTo 数组：「disabled / readonly / loading」
      if (/"respondsTo"\s*:\s*\[[^\]]*$/.test(prefix)) {
        return {
          suggestions: RESPONDS_TO_VALUES.map((value, index) => makeValue(value, quote(value), "运行时状态响应", index))
        };
      }

      // platform 数组：「pc / mobile」
      if (/"platform"\s*:\s*\[[^\]]*$/.test(prefix)) {
        return {
          suggestions: PLATFORM_VALUES.map((value, index) => makeValue(value, quote(value), "适用平台", index))
        };
      }

      // 键名位置：给出元数据键、属性配置键与常见子结构键
      if (/^\s*"?[\w]*$/.test(prefix)) {
        const keys = Array.from(new Set([...META_TOP_LEVEL_KEYS, ...PROP_CONFIG_KEYS, ...STRUCT_KEYS]));
        // 已输入左引号时覆盖引号并补右引号，否则整体插入带引号的键
        const typedQuote = /"\s*\w*$/.test(prefix);
        return {
          suggestions: keys.map((key, index) => ({
            label: key,
            kind: monaco.languages.CompletionItemKind.Property,
            detail: "元数据字段",
            insertText: typedQuote ? `${key}": ` : `"${key}": `,
            range: typedQuote ? { ...range, startColumn: Math.max(range.startColumn - 1, 1) } : range,
            sortText: `1${String(index).padStart(3, "0")}`
          }))
        };
      }

      return { suggestions: [] };
    }
  };
}
