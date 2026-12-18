/**
 * 模板表达式补全兜底单测
 * <p>上下文判定与候选组装都是纯文本计算，直接断言；provider 层用伪 model 验证
 * 「只在 template 块内接管」这条边界。</p>
 */
import { describe, expect, it } from "vitest";
import {
  buildTemplateExpressionCandidates,
  matchTemplateExpression,
  registerTemplateExpressionCompletion
} from "../editor/volar/templateExpressionCompletion";

describe("matchTemplateExpression", () => {
  it("识别指令值的空值与标识符前缀", () => {
    expect(matchTemplateExpression('<div v-if="')).toMatchObject({ prefix: "", isEvent: false });
    expect(matchTemplateExpression('<div v-if="hi')).toMatchObject({ prefix: "hi", isEvent: false });
    expect(matchTemplateExpression('<div v-else-if="a && h')).toMatchObject({ prefix: "h" });
    expect(matchTemplateExpression('<div v-for="item in li')).toMatchObject({ prefix: "li" });
    expect(matchTemplateExpression('<div v-show="act')).toMatchObject({ prefix: "act" });
    expect(matchTemplateExpression('<div v-html="ht')).toMatchObject({ prefix: "ht" });
  });

  it("前缀起点与表达式起点按列计算", () => {
    const context = matchTemplateExpression('<div v-if="hi');
    // `<div v-if="` 共 11 个字符，`hi` 起点为 11
    expect(context?.contentStart).toBe(11);
    expect(context?.prefixStart).toBe(11);
  });

  it("识别 v-bind 的简写与完整写法", () => {
    expect(matchTemplateExpression('<input :value="model')).toMatchObject({ prefix: "model" });
    expect(matchTemplateExpression('<input v-bind:value="model')).toMatchObject({ prefix: "model" });
    expect(matchTemplateExpression('<input v-model="model')).toMatchObject({ prefix: "model" });
  });

  it("事件监听标记 isEvent（含修饰符与完整写法）", () => {
    expect(matchTemplateExpression('<button @click="onCli')).toMatchObject({ prefix: "onCli", isEvent: true });
    expect(matchTemplateExpression('<button @click.stop="onCli')).toMatchObject({ isEvent: true });
    expect(matchTemplateExpression('<button v-on:click="onCli')).toMatchObject({ isEvent: true });
    expect(matchTemplateExpression('<button v-on="handlers')).toMatchObject({ isEvent: true });
  });

  it("插槽不按事件处理", () => {
    expect(matchTemplateExpression('<template #default="')).toMatchObject({ prefix: "", isEvent: false });
    expect(matchTemplateExpression('<template v-slot:item="{ ro')).toMatchObject({ prefix: "ro", isEvent: false });
  });

  it("空插值让位语言服务，非空插值接管", () => {
    expect(matchTemplateExpression("<div>{{")).toBeNull();
    expect(matchTemplateExpression("<div>{{ ")).toBeNull();
    expect(matchTemplateExpression("<div>{{ hi")).toMatchObject({ prefix: "hi" });
    expect(matchTemplateExpression("<div>{{ a + b")).toMatchObject({ prefix: "b" });
  });

  it("class/style 值由语言服务提供，兜底不接管", () => {
    expect(matchTemplateExpression('<div :class="{ x: eff')).toBeNull();
    expect(matchTemplateExpression('<div v-bind:class="{ x: eff')).toBeNull();
    expect(matchTemplateExpression('<div class="hi')).toBeNull();
    expect(matchTemplateExpression('<div :style="{ color: co')).toBeNull();
  });

  it("引号已闭合、成员访问、普通属性都不接管", () => {
    expect(matchTemplateExpression('<div v-if="hi"')).toBeNull();
    expect(matchTemplateExpression('<div v-if="props."')).toBeNull();
    expect(matchTemplateExpression('<div v-if="props.ho')).toBeNull();
    expect(matchTemplateExpression('<div title="hi')).toBeNull();
    expect(matchTemplateExpression('<div v-ifx="hi')).toBeNull();
  });

  it("表达式已写出完整值或落在字符串内时不接管", () => {
    expect(matchTemplateExpression('<div v-if="ready()')).toBeNull();
    expect(matchTemplateExpression('<div v-if="list[0]')).toBeNull();
    expect(matchTemplateExpression("<div v-if=\"flag ? 'a' : 'b'")).toBeNull();
    expect(matchTemplateExpression("<div v-if=\"flag ? 'a' : 'b")).toBeNull();
    expect(matchTemplateExpression('<div v-if="flag ? a : b')).toMatchObject({ prefix: "b" });
    expect(matchTemplateExpression('<div v-if="a && ')).toMatchObject({ prefix: "", isEvent: false });
  });
});

describe("buildTemplateExpressionCandidates", () => {
  const names = ["props", "hint", "modelValue", "onInput", "$attrs"];

  it("无前缀时给出全部声明与模板全局", () => {
    const labels = buildTemplateExpressionCandidates(names, { prefix: "", isEvent: false }).map(item => item.label);
    expect(labels).toEqual(["props", "hint", "modelValue", "onInput", "$attrs", "$slots", "$refs", "$props", "$emit"]);
  });

  it("按前缀过滤且大小写不敏感", () => {
    expect(
      buildTemplateExpressionCandidates(names, { prefix: "hi", isEvent: false }).map(item => item.label)
    ).toEqual(["hint"]);
    expect(
      buildTemplateExpressionCandidates(names, { prefix: "HI", isEvent: false }).map(item => item.label)
    ).toEqual(["hint"]);
  });

  it("事件上下文追加 $event，且与声明去重", () => {
    const labels = buildTemplateExpressionCandidates(names, { prefix: "$", isEvent: true }).map(item => item.label);
    expect(labels).toEqual(["$attrs", "$event", "$slots", "$refs", "$props", "$emit"]);
  });

  it("无匹配时返回空清单", () => {
    expect(buildTemplateExpressionCandidates(names, { prefix: "zzz", isEvent: false })).toEqual([]);
  });
});

describe("registerTemplateExpressionCompletion", () => {
  const SOURCE = `<template>
  <div v-if="hi">{{ hint }}</div>
</template>

<script setup lang="ts">
const props = defineProps({
  modelValue: { type: String, default: "" },
  hint
});
const emit = defineEmits(["change"]);
const inline = 'v-if="hi';
</script>
`;
  const lines = SOURCE.split("\n");
  const lineOffsets = lines.reduce<number[]>((acc, line, index) => {
    acc.push(index === 0 ? 0 : acc[index - 1] + lines[index - 1].length + 1);
    return acc;
  }, []);

  const createProvider = () => {
    let provider: any = null;
    const monacoApi = {
      languages: {
        CompletionItemKind: { Variable: 4, Property: 9 },
        registerCompletionItemProvider: (_selector: unknown, registered: unknown) => {
          provider = registered;
          return { dispose: () => undefined };
        }
      }
    } as any;
    registerTemplateExpressionCompletion(monacoApi, ["openloom-online-vue"]);
    const model = {
      getVersionId: () => 1,
      getValue: () => SOURCE,
      getLineContent: (lineNumber: number) => lines[lineNumber - 1] ?? "",
      getOffsetAt: (position: { lineNumber: number; column: number }) =>
        lineOffsets[position.lineNumber - 1] + position.column - 1
    } as any;
    const complete = (lineNumber: number, column: number) =>
      provider.provideCompletionItems(model, { lineNumber, column });
    return { complete };
  };

  it("模板内的标识符位置给出前缀候选并替换已输入内容", () => {
    const { complete } = createProvider();
    // 第 2 行 `  <div v-if="hi` 的 `hi` 之后（列 16）
    const result = complete(2, 16);
    expect(result.suggestions.map((item: any) => item.label)).toEqual(["hint"]);
    expect(result.suggestions[0].range).toMatchObject({ startColumn: 14, endColumn: 16 });
  });

  it("script 块内的同样文本不接管", () => {
    const { complete } = createProvider();
    // 第 11 行 `const inline = 'v-if="hi` 的 `hi` 之后（列 25）
    expect(complete(11, 25)).toBeNull();
  });
});
