/**
 * vue-sfc 语言单测
 * <p>monaco 在 Node 环境无法完整加载，这里只 mock 补全模块用到的枚举常量；
 * 词法定义本身是纯数据，直接断言结构。</p>
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/MonacoEditor/monaco", () => ({
  languages: {
    CompletionItemKind: { Snippet: 1, Function: 2, Method: 3, Property: 4, Variable: 5 },
    CompletionItemInsertTextRule: { InsertAsSnippet: 4 }
  }
}));

// 补全模块会经 onlineCompDts 引入 TS 语言服务子模块（含完整 SDK），Node 环境无法加载
vi.mock("@/components/MonacoEditor/monaco.typescript", () => ({
  typescript: {
    typescriptDefaults: {
      getCompilerOptions: () => ({}),
      setCompilerOptions: vi.fn(),
      addExtraLib: vi.fn()
    },
    ScriptTarget: { ESNext: 99 },
    ModuleKind: { ESNext: 99 },
    ModuleResolutionKind: { NodeJs: 2 },
    getTypeScriptWorker: async () => async () => ({})
  }
}));

import * as vue from "vue";
import { buildVueSfcMonarch, HTML_TAGS } from "../editor/vueSfcMonarch";
import { setOnlineCompletionPlatform, VUE_API_SNIPPETS } from "../editor/vueSfcCompletions";

/** 编译器宏：由 script setup 编译处理，不在 vue 运行时导出中 */
const COMPILER_MACROS = new Set(["defineProps", "defineEmits", "defineExpose", "defineOptions", "withDefaults", "defineModel", "defineSlots"]);

describe("buildVueSfcMonarch", () => {
  const spec = buildVueSfcMonarch(["ElButton", "el-button", "ProTable", "pro-table"]);

  it("组件名清单同时包含 PascalCase 与 kebab 写法", () => {
    expect(spec.components).toContain("ElButton");
    expect(spec.components).toContain("el-button");
    expect(spec.components).toContain("ProTable");
    expect(spec.components).toContain("pro-table");
  });

  it("原生标签清单包含常用元素与 Vue 内置标签", () => {
    expect(HTML_TAGS).toEqual(expect.arrayContaining(["div", "span", "template", "slot", "transition", "component"]));
  });

  it("顶层/template/script/style/tagName 等状态齐全", () => {
    for (const name of ["root", "template", "script", "style", "htmlComment", "tagName", "tagAttrs", "interpolation", "jsRoot"]) {
      expect(spec.tokenizer[name], name).toBeDefined();
    }
  });

  it("标签名按组件/原生/未知分类，并在每个 case 内进入属性区", () => {
    const rule = spec.tokenizer.tagName.find((entry: any) => entry?.[1]?.cases);
    expect(rule, "tagName 缺少 cases 规则").toBeTruthy();
    expect(rule[1].cases["@components"]).toEqual({ token: "tag.component", next: "@tagAttrs" });
    expect(rule[1].cases["@htmlTags"]).toEqual({ token: "tag.html", next: "@tagAttrs" });
    expect(rule[1].cases["@default"]).toEqual({ token: "tag.component.unknown", next: "@tagAttrs" });
  });

  it("cases 规则不得把 next/switchTo 写在与 cases 同级（Monarch 编译时会丢弃）", () => {
    for (const [name, rules] of Object.entries(spec.tokenizer)) {
      for (const entry of rules as any[]) {
        const action = entry?.[1];
        if (action && typeof action === "object" && action.cases) {
          expect(action.next, `${name} 状态的 cases 规则不应同级带 next`).toBeUndefined();
          expect(action.switchTo, `${name} 状态的 cases 规则不应同级带 switchTo`).toBeUndefined();
        }
      }
    }
  });

  it("块开标签拆分为尖括号与标签名，进入属性区后再切到内容状态", () => {
    for (const [tag, openState, contentState] of [
      ["template", "@openTemplate", "@template"],
      ["script", "@openScript", "@script"],
      ["style", "@openStyle", "@style"]
    ] as const) {
      const open = spec.tokenizer.root.find((entry: any) => entry?.[1]?.[1]?.next === openState);
      expect(open, `${tag} 开标签规则缺失`).toBeTruthy();
      expect(open[1][0]).toBe("tag.delimiter");
      expect(open[1][1].token).toBe("tag.html");
      expect(open[0].test(`<${tag} setup>`)).toBe(true);
      expect(open[0].test(`</${tag}>`)).toBe(false);
      expect(
        spec.tokenizer[openState.slice(1)].some((entry: any) => entry?.[1]?.switchTo === contentState),
        `${openState} 应切到 ${contentState}`
      ).toBe(true);
    }
    const close = spec.tokenizer.root.find((entry: any) => Array.isArray(entry?.[1]) && entry[1][2] === "tag.delimiter");
    expect(close, "块闭标签应拆成三段 token").toBeTruthy();
  });

  it("模板内嵌 template 通过块开标签状态压栈，内层闭合只关闭内层", () => {
    const nested = spec.tokenizer.template.find((entry: any) => entry?.[1]?.[1]?.next === "@openTemplate");
    expect(nested).toBeTruthy();
    expect(spec.tokenizer.openTemplate.some((entry: any) => entry?.[1]?.switchTo === "@template")).toBe(true);
    const closing = spec.tokenizer.template.find((entry: any) => entry?.[1]?.[2]?.next === "@pop");
    expect(closing).toBeTruthy();
  });

  it("指令绑定值复用 JS 词法，普通属性值仍按字符串着色", () => {
    expect(spec.tokenizer.dirMods.some((entry: any) => entry?.[1]?.next === "@dirValueStart")).toBe(true);
    for (const name of ["dirValueDouble", "dirValueSingle"]) {
      expect(
        spec.tokenizer[name].some((entry: any) => entry?.include === "@jsRoot"),
        name
      ).toBe(true);
    }
    for (const name of ["attrValueDouble", "attrValueSingle"]) {
      expect(
        spec.tokenizer[name].some((entry: any) => entry?.include === "@jsRoot"),
        `${name} 不应把普通属性值当表达式`
      ).toBe(false);
    }
  });

  it("style 选择器区与声明区分开，类名和属性名使用不同 token", () => {
    expect(spec.tokenizer.style.find((entry: any) => entry?.[1] === "css.class")).toBeTruthy();
    expect(spec.tokenizer.cssDeclarations.find((entry: any) => entry?.[1] === "attribute.name")).toBeTruthy();
  });

  it("token 后缀固定为 .vue，避免与其他 Monarch 主题冲突", () => {
    expect(spec.tokenPostfix).toBe(".vue");
  });
});

describe("VUE_API_SNIPPETS", () => {
  it("运行时 API 全部存在于 vue 包的导出中", () => {
    const exportNames = new Set(Object.keys(vue));
    const missing = VUE_API_SNIPPETS.map(item => item.label).filter(label => !COMPILER_MACROS.has(label) && !exportNames.has(label));
    expect(missing).toEqual([]);
  });

  it("补全片段都带光标占位或完整调用形态", () => {
    for (const item of VUE_API_SNIPPETS) {
      expect(item.insertText.length, item.label).toBeGreaterThan(0);
      expect(item.detail.length, item.label).toBeGreaterThan(0);
    }
  });

  it("切换平台不抛错", () => {
    expect(() => setOnlineCompletionPlatform("mobile")).not.toThrow();
    expect(() => setOnlineCompletionPlatform("pc")).not.toThrow();
  });
});
