/**
 * Monaco 上下文变量补全工厂单测
 * <p>monaco 模块在 Node 环境下无法完整加载，这里只 mock 工厂用到的枚举常量，
 * 校验项映射（标签/类型/说明/片段规则/排序/替换范围）是否正确。</p>
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/MonacoEditor/monaco", () => ({
  languages: {
    CompletionItemKind: { Variable: 1, Method: 2, Property: 3, Function: 4, Snippet: 5 },
    CompletionItemInsertTextRule: { InsertAsSnippet: 4 }
  }
}));

import { createContextCompletionProvider } from "../contextCompletion";

/** 最小 model 桩：只提供 getWordUntilPosition 与 getLineContent */
const createModel = (startColumn: number, endColumn: number, line = "") =>
  ({
    getWordUntilPosition: () => ({ startColumn, endColumn }),
    getLineContent: () => line
  }) as any;

/** 最小 position 桩 */
const position = { lineNumber: 3, column: 8 } as any;

describe("createContextCompletionProvider", () => {
  it("默认按 . $ 触发，并允许自定义触发字符", () => {
    expect(createContextCompletionProvider([]).triggerCharacters).toEqual([".", "$"]);
    expect(createContextCompletionProvider([], [".", "{"]).triggerCharacters).toEqual([".", "{"]);
  });

  it("变量项映射为 Variable，替换范围为光标所在词", () => {
    const provider = createContextCompletionProvider([
      { insertText: "log", detail: "Logger", documentation: "任务日志器" }
    ]);
    const result = provider.provideCompletionItems(createModel(5, 8), position) as any;

    expect(result.suggestions).toHaveLength(1);
    expect(result.suggestions[0]).toMatchObject({
      label: "log",
      kind: 1,
      insertText: "log",
      detail: "Logger",
      sortText: "000",
      range: { startLineNumber: 3, startColumn: 5, endLineNumber: 3, endColumn: 8 }
    });
    expect(result.suggestions[0].documentation).toEqual({ value: "任务日志器" });
    expect(result.suggestions[0].insertTextRules).toBeUndefined();
  });

  it("片段项按 snippet 插入，显式标签与排序优先于默认值", () => {
    const provider = createContextCompletionProvider([
      { insertText: "read.page(${1:modelCode}, ${2:params})", label: "read.page", kind: "method", snippet: true, sortText: "010" },
      { insertText: "read.row(${1:modelCode}, ${2:id})", label: "read.row", kind: "method", snippet: true }
    ]);
    const result = provider.provideCompletionItems(createModel(1, 4), position) as any;

    expect(result.suggestions[0]).toMatchObject({ label: "read.page", kind: 2, sortText: "010" });
    expect(result.suggestions[0].insertTextRules).toBe(4);
    expect(result.suggestions[1].sortText).toBe("001");
    expect(result.suggestions[0].documentation).toBeUndefined();
  });

  it("空清单返回空建议，不影响内置 provider", () => {
    const result = createContextCompletionProvider([]).provideCompletionItems(createModel(1, 1), position) as any;
    expect(result.suggestions).toEqual([]);
  });

  it("光标在 `read.` 后只出该对象的成员，插入文本去掉重复前缀", () => {
    const model = createModel(6, 6, "read.");
    const provider = createContextCompletionProvider([
      { insertText: "params", detail: "Map" },
      {
        insertText: "read.page(${1:modelCode}, ${2:params})",
        label: "read.page",
        kind: "method",
        snippet: true
      },
      { insertText: "read.row(${1:modelCode}, ${2:id})", label: "read.row", kind: "method", snippet: true }
    ]);
    const result = provider.provideCompletionItems(model, { lineNumber: 1, column: 6 } as any) as any;

    expect(result.suggestions.map((item: any) => item.label)).toEqual(["page", "row"]);
    expect(result.suggestions[0].insertText).toBe("page(${1:modelCode}, ${2:params})");
  });

  it("光标在 `read.pa` 末尾时同样去前缀，由词范围替换已输入成员名", () => {
    const model = createModel(6, 8, "read.pa");
    const provider = createContextCompletionProvider([
      { insertText: "read.page(${1:modelCode}, ${2:params})", label: "read.page", kind: "method", snippet: true },
      { insertText: "read.row(${1:modelCode}, ${2:id})", label: "read.row", kind: "method", snippet: true }
    ]);
    const result = provider.provideCompletionItems(model, { lineNumber: 1, column: 8 } as any) as any;

    expect(result.suggestions).toHaveLength(2);
    expect(result.suggestions[0].insertText).toBe("page(${1:modelCode}, ${2:params})");
    expect(result.suggestions[0].range).toMatchObject({ startColumn: 6, endColumn: 8 });
  });

  it("成员对象没有候选时返回空，避免混入无关变量", () => {
    const model = createModel(6, 6, "data.");
    const provider = createContextCompletionProvider([{ insertText: "businessId", detail: "Long" }]);
    const result = provider.provideCompletionItems(model, { lineNumber: 1, column: 6 } as any) as any;
    expect(result.suggestions).toEqual([]);
  });
});
