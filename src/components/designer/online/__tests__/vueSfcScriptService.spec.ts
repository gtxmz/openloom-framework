/**
 * 脚本语言服务单测
 * <p>monaco 在 Node 环境无法完整加载，这里 mock 用到的枚举与入口；
 * 块提取与行列对齐是纯逻辑，用 stub model 断言。</p>
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/MonacoEditor/monaco", () => ({
  editor: { createModel: vi.fn() },
  Uri: { parse: (value: string) => ({ toString: () => value }) },
  languages: {
    CompletionItemKind: {
      Function: 1,
      Property: 2,
      Variable: 3,
      Class: 4,
      Interface: 5,
      TypeParameter: 6,
      Enum: 7,
      Module: 8,
      Keyword: 9,
      Field: 10,
      Value: 11,
      Text: 12
    }
  }
}));

// TS 语言服务已从全量入口拆到独立子模块（避免通用编辑器链路带入完整 SDK）
vi.mock("@/components/MonacoEditor/monaco.typescript", () => ({
  typescript: {
    getTypeScriptWorker: async () => async () => ({}),
    typescriptDefaults: {
      getCompilerOptions: () => ({}),
      setCompilerOptions: vi.fn(),
      addExtraLib: vi.fn()
    },
    ScriptTarget: { ESNext: 99 },
    ModuleKind: { ESNext: 99 },
    ModuleResolutionKind: { NodeJs: 2 }
  }
}));

import * as monaco from "@/components/MonacoEditor/monaco";
import { buildAlignedScriptCode, extractScriptBlock, isInsideScript, mapCompletionKind } from "../editor/vueSfcScriptService";

/** 用文本 stub 出 extractScriptBlock 需要的 getValue / getPositionAt */
function stubModel(text: string) {
  const lineStarts = [0];
  for (let index = 0; index < text.length; index++) {
    if (text[index] === "\n") lineStarts.push(index + 1);
  }
  return {
    getValue: () => text,
    getPositionAt: (offset: number) => {
      let line = 1;
      while (line < lineStarts.length && lineStarts[line] <= offset) line++;
      return { lineNumber: line, column: offset - lineStarts[line - 1] + 1 };
    },
    getOffsetAt: (position: { lineNumber: number; column: number }) => lineStarts[position.lineNumber - 1] + position.column - 1
  } as unknown as monaco.editor.ITextModel;
}

const SFC = `<template>
  <div>{{ msg }}</div>
</template>

<script setup lang="ts">
import { ref } from "vue";
const msg = ref<string>("hi");
</script>
`;

describe("extractScriptBlock", () => {
  it("优先选择 script setup，并给出内容起止行列", () => {
    const model = stubModel(SFC);
    const block = extractScriptBlock(model);
    expect(block).toBeTruthy();
    expect(block!.content).toContain('const msg = ref<string>("hi")');
    // 内容首字符紧跟开标签的 '>'，仍在本行行尾，因此起始行列落在 script 那一行
    expect(block!.startLine).toBe(5);
    expect(block!.startColumn).toBe("<script setup lang=\"ts\">".length + 1);
    expect(block!.endOffset).toBe(block!.startOffset + block!.content.length);
  });

  it("没有 script 时返回 null", () => {
    expect(extractScriptBlock(stubModel("<template><div /></template>"))).toBeNull();
  });

  it("script 与内容同行时列号正确", () => {
    const model = stubModel(`<script setup>const a = 1;</script>`);
    const block = extractScriptBlock(model);
    expect(block!.startLine).toBe(1);
    expect(block!.startColumn).toBe("<script setup>".length + 1);
    expect(block!.content).toBe("const a = 1;");
  });
});

describe("buildAlignedScriptCode", () => {
  it("前置空行与空格让脚本内容与主文档行列一致", () => {
    const model = stubModel(SFC);
    const block = extractScriptBlock(model)!;
    const code = buildAlignedScriptCode(block);
    // 前置部分 = (起始行-1) 个空行 + (起始列-1) 个空格，保证此后行列与主文档一致
    const head = block.startLine - 1 + (block.startColumn - 1);
    expect(code.slice(head)).toBe(block.content);
    expect(code.slice(0, head).trim()).toBe("");
  });

  it("同行写法用空格对齐首行列号", () => {
    const model = stubModel(`<script setup>const a = 1;</script>`);
    const block = extractScriptBlock(model)!;
    const code = buildAlignedScriptCode(block);
    expect(code.slice(0, block.startColumn - 1)).toBe(" ".repeat(block.startColumn - 1));
    expect(code.trimStart()).toBe("const a = 1;");
  });
});

describe("isInsideScript", () => {
  it("只在脚本内容区间内返回 true", () => {
    const model = stubModel(SFC);
    const block = extractScriptBlock(model)!;
    const inside = model.getPositionAt(block.startOffset + 2);
    const before = model.getPositionAt(block.startOffset - 1);
    const after = model.getPositionAt(block.endOffset + 1);
    expect(isInsideScript(model, inside, block)).toBe(true);
    expect(isInsideScript(model, before, block)).toBe(false);
    expect(isInsideScript(model, after, block)).toBe(false);
  });
});

describe("mapCompletionKind", () => {
  it("常见 TS 元素类型映射到对应 Monaco 图标", () => {
    expect(mapCompletionKind("function")).toBe(monaco.languages.CompletionItemKind.Function);
    expect(mapCompletionKind("method")).toBe(monaco.languages.CompletionItemKind.Function);
    expect(mapCompletionKind("const")).toBe(monaco.languages.CompletionItemKind.Variable);
    expect(mapCompletionKind("property")).toBe(monaco.languages.CompletionItemKind.Property);
    expect(mapCompletionKind("class")).toBe(monaco.languages.CompletionItemKind.Class);
    expect(mapCompletionKind("interface")).toBe(monaco.languages.CompletionItemKind.Interface);
    expect(mapCompletionKind("keyword")).toBe(monaco.languages.CompletionItemKind.Keyword);
    expect(mapCompletionKind("unknown-kind")).toBe(monaco.languages.CompletionItemKind.Text);
  });
});
