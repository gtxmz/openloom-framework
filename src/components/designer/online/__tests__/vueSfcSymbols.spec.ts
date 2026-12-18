/**
 * vue-sfc 符号索引单测
 * <p>索引是纯文本计算结果，不依赖 Monaco，直接断言各块的声明与 class 跳转结果。</p>
 */
import { describe, expect, it } from "vitest";
import { buildSfcSymbolIndex, extractWordAt, findSfcBlocks, resolveSfcDefinition } from "../editor/vueSfcSymbols";

const SOURCE = `<template>
  <div class="my-box" @click="handle">
    <span :class="{ 'is-active': active }">{{ title }}</span>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";
import { onlineComponentSdk as sdk } from "@open-loom.com/sdk";
const props = defineProps({
  title: { type: String, default: "标题" },
  disabled: Boolean
});
const count = ref(0);
const { a, b: localB } = props;
function handle() {
  return count.value;
}
class Helper {}
</script>

<style scoped>
.my-box {
  color: red;
}
.is-active {
  color: blue;
}
</style>`;

const index = buildSfcSymbolIndex(SOURCE);

/** 在 needle 首次出现处偏移 innerOffset 后解析定义 */
function resolveAt(needle: string, innerOffset = 0, from = 0) {
  return resolveSfcDefinition(index, SOURCE, SOURCE.indexOf(needle, from) + innerOffset);
}

describe("findSfcBlocks", () => {
  it("识别 template / script / style 三块", () => {
    expect(findSfcBlocks(SOURCE).map(block => block.kind)).toEqual(["template", "script", "style"]);
  });

  it("嵌套 template 只关闭内层，外层块仍完整", () => {
    const nested = `<template><div><template #slot><span /></template></div></template><script setup></script>`;
    const templates = findSfcBlocks(nested).filter(block => block.kind === "template");
    expect(templates).toHaveLength(2);
    const outer = templates.find(block => block.start === nested.indexOf("<template>") + "<template>".length);
    expect(outer?.end).toBe(nested.lastIndexOf("</template>"));
    const inner = templates.find(block => block.start === nested.indexOf("<template #slot>") + "<template #slot>".length);
    expect(inner?.end).toBe(nested.indexOf("</template>"));
  });
});

describe("extractWordAt", () => {
  it("默认按 JS 标识符取值，allowDash 时包含短横线", () => {
    const start = SOURCE.indexOf("my-box");
    expect(extractWordAt(SOURCE, start)).toEqual({ word: "my", start });
    expect(extractWordAt(SOURCE, start, true)).toEqual({ word: "my-box", start });
  });
});

describe("buildSfcSymbolIndex", () => {
  it("登记脚本声明与导入", () => {
    for (const name of ["props", "count", "handle", "Helper", "ref", "computed", "sdk", "title", "disabled"]) {
      expect(index.script.has(name), name).toBe(true);
    }
  });

  it("解构只登记本地名", () => {
    expect(index.script.has("localB")).toBe(true);
    expect(index.script.has("b")).toBe(false);
    expect(index.script.get("localB")).toBe(SOURCE.indexOf("localB"));
  });

  it("登记 style 类选择器与 template 类名用法", () => {
    expect(index.css.has("my-box")).toBe(true);
    expect(index.css.has("is-active")).toBe(true);
    expect(index.classUsages.get("my-box")).toBe(SOURCE.indexOf("my-box"));
    expect(index.classAttrSpans).toHaveLength(2);
  });
});

describe("defineProps 键收集", () => {
  const SHORTHAND = `<template>
  <div v-if="hint">{{ modelValue }}</div>
</template>

<script setup lang="ts">
const props = defineProps({
  modelValue: { type: String, default: "" },
  // 简写：值与变量同名
  hint,
  ...rest,
  [computedKey]: String
});
</script>`;
  const shorthandIndex = buildSfcSymbolIndex(SHORTHAND);

  it("带类型的键与对象简写键都登记，展开与计算键跳过", () => {
    expect(shorthandIndex.script.has("modelValue")).toBe(true);
    expect(shorthandIndex.script.has("hint")).toBe(true);
    expect(shorthandIndex.script.get("hint")).toBe(SHORTHAND.indexOf("hint,"));
    expect(shorthandIndex.script.has("rest")).toBe(false);
    expect(shorthandIndex.script.has("computedKey")).toBe(false);
  });

  it("模板中的简写键可解析到声明处", () => {
    const offset = SHORTHAND.indexOf('v-if="hint"') + 8;
    expect(resolveSfcDefinition(shorthandIndex, SHORTHAND, offset)).toEqual({
      offset: SHORTHAND.indexOf("hint,"),
      length: 4
    });
  });

  it("内联泛型对象类型的键也登记，索引签名跳过", () => {
    const generic = `<template><div v-if="hint" /></template>
<script setup lang="ts">
const props = defineProps<{
  hint?: string;
  modelValue: string;
  onChange?: (event: Event) => void;
  [key: string]: unknown;
}>();
</script>`;
    const genericIndex = buildSfcSymbolIndex(generic);
    for (const name of ["hint", "modelValue", "onChange"]) {
      expect(genericIndex.script.has(name), name).toBe(true);
    }
    expect(genericIndex.script.has("key")).toBe(false);
    expect(genericIndex.script.get("hint")).toBe(generic.indexOf("hint?"));
  });
});

describe("resolveSfcDefinition", () => {  it("template 中的 props 跳 defineProps 键", () => {
    expect(resolveAt("{{ title }}", 3)).toEqual({ offset: SOURCE.indexOf("title: {"), length: 5 });
  });

  it("template 中的事件处理函数跳脚本声明", () => {
    expect(resolveAt('@click="handle"', 8)).toEqual({ offset: SOURCE.indexOf("handle() {"), length: 6 });
  });

  it("template 中的 class 名跳 style 选择器", () => {
    expect(resolveAt('class="my-box"', 7)).toEqual({ offset: SOURCE.indexOf(".my-box") + 1, length: 6 });
  });

  it(":class 字符串类名跳 style 选择器", () => {
    expect(resolveAt("'is-active'", 1)).toEqual({ offset: SOURCE.indexOf(".is-active") + 1, length: 9 });
  });

  it("style 选择器反查首个 template 用法", () => {
    expect(resolveAt("my-box", 0, SOURCE.indexOf("<style"))).toEqual({ offset: SOURCE.indexOf("my-box"), length: 6 });
  });

  it("script 中的导入名跳导入行", () => {
    expect(resolveAt("ref(0)")).toEqual({ offset: SOURCE.indexOf("ref }"), length: 3 });
  });

  it("未声明的标识符不返回结果", () => {
    expect(resolveAt("span")).toBeNull();
  });
});
