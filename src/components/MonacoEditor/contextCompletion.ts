/**
 * Monaco 上下文变量补全工厂
 * <p>给脚本编辑器补充「平台注入变量 / 上下文方法」候选：标签、类型、说明、片段占位。
 * 只负责把宿主提供的清单转成 CompletionItem，语言关键字仍由 MonacoEditor 内置 provider 提供；
 * 与内置 provider 同时注册时 Monaco 会自动合并结果。</p>
 */
import * as monaco from "@/components/MonacoEditor/monaco";

/** 单条上下文候选 */
export interface ContextCompletionItem {
  /** 插入文本（含 ${1:xxx} 片段占位时须同时设置 snippet=true） */
  insertText: string;
  /** 显示名（默认取 insertText） */
  label?: string;
  /** 类型/分类（显示在候选右侧，如 String、Map） */
  detail?: string;
  /** 说明（候选文档与悬停提示） */
  documentation?: string;
  /** 是否按片段插入（含占位符时必须为 true） */
  snippet?: boolean;
  /** 候选图标类型（默认 variable） */
  kind?: "variable" | "method" | "property" | "function" | "snippet";
  /** 排序优先级（越小越靠前，默认按清单顺序） */
  sortText?: string;
}

/** 补全 provider 配置（与 MonacoEditor 组件的 completionProvider prop 结构一致） */
export interface ContextCompletionProvider {
  /** 触发字符（默认 "."、"("、"$"） */
  triggerCharacters?: string[];
  /** 生成补全项 */
  provideCompletionItems: (
    model: monaco.editor.ITextModel,
    position: monaco.Position
  ) => monaco.languages.ProviderResult<monaco.languages.CompletionList>;
}

/** 候选类型到 Monaco CompletionItemKind 的映射 */
const KIND_MAP: Record<NonNullable<ContextCompletionItem["kind"]>, monaco.languages.CompletionItemKind> = {
  variable: monaco.languages.CompletionItemKind.Variable,
  method: monaco.languages.CompletionItemKind.Method,
  property: monaco.languages.CompletionItemKind.Property,
  function: monaco.languages.CompletionItemKind.Function,
  snippet: monaco.languages.CompletionItemKind.Snippet
};

/**
 * 创建上下文补全 provider
 * <p>range 取光标所在词的起止列，保证补全替换整个标识符而不是追加；
 * 光标前是 `标识符.` 时只返回该标识符下的成员（如 `read.` → read.page 等），
 * 且插入文本去掉重复前缀（避免出现 `read.read.page`）；
 * 清单为空时返回空建议，不影响内置 provider。</p>
 * @param items 上下文候选清单
 * @param triggerCharacters 触发字符（缺省 "."、"$"；不建议加 "("，否则每次调用方法都会弹出全量候选）
 * @returns 可直接传给 MonacoEditor 的 completion-provider
 */
export function createContextCompletionProvider(
  items: ContextCompletionItem[],
  triggerCharacters: string[] = [".", "$"]
): ContextCompletionProvider {
  return {
    triggerCharacters,
    provideCompletionItems: (model, position) => {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endLineNumber: position.lineNumber,
        endColumn: word.endColumn
      };

      // 成员访问上下文：光标前为 `标识符.已输入成员`，只提示该标识符下的成员
      const linePrefix = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
      const memberMatch = /([A-Za-z_$][\w$]*)\.(\w*)$/.exec(linePrefix);
      let candidates = items;
      let prefixText = "";
      if (memberMatch) {
        const prefix = `${memberMatch[1]}.`;
        const typedLength = memberMatch[2].length;
        candidates = items.filter(item => (item.label ?? item.insertText).startsWith(prefix));
        if (!candidates.length) {
          return { suggestions: [] };
        }
        // 词范围未覆盖 `标识符.` 时（常见：word 只含点号后的成员名），插入文本需去掉重复前缀
        const prefixStartColumn = position.column - prefix.length - typedLength;
        if (word.startColumn > prefixStartColumn) {
          prefixText = prefix;
        }
      }

      const suggestions = candidates.map((item, index) => {
        const label = item.label ?? item.insertText;
        return {
          label: prefixText ? label.slice(prefixText.length) : label,
          kind: KIND_MAP[item.kind ?? "variable"],
          insertText: prefixText && item.insertText.startsWith(prefixText) ? item.insertText.slice(prefixText.length) : item.insertText,
          insertTextRules: item.snippet ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet : undefined,
          detail: item.detail,
          documentation: item.documentation ? { value: item.documentation } : undefined,
          sortText: item.sortText ?? String(index).padStart(3, "0"),
          range
        };
      });
      return { suggestions };
    }
  };
}
