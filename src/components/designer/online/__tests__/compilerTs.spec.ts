/**
 * TS 脚本编译单测
 * <p>编译产物最终交给 new Function 求值，因此这里直接断言产物无类型语法且可被构造。</p>
 */
import { describe, expect, it } from "vitest";
import { analyzeOnlineSfc, compileOnlineSfc, OnlineCompileError } from "../compiler";

const TS_SFC = `<template><div>{{ msg }}</div></template>
<script setup lang="ts">
import { ref } from "vue";
interface Foo { a: number }
const emit = defineEmits<{ (e: "change", v: number): void }>();
const msg = ref<string>("hi");
const n: number = 1;
function add(a: number, b: number): number { return a + b; }
</script>
`;

describe("compileOnlineSfc 支持 lang=ts", () => {
  it("剥离全部类型标注，产物可被 new Function 构造", async () => {
    const artifact = await compileOnlineSfc(TS_SFC, "ts-test");
    expect(artifact.script).not.toContain("interface Foo");
    expect(artifact.script).not.toContain("<string>");
    expect(artifact.script).not.toMatch(/:\s*number/);
    expect(() => new Function("__VUE__", "__SDK__", artifact.script)).not.toThrow();
  });

  it("渲染函数产物同样不含类型语法", async () => {
    const artifact = await compileOnlineSfc(TS_SFC, "ts-test");
    expect(artifact.render).toContain("function render");
    expect(() => new Function("__VUE__", "__SDK__", artifact.render)).not.toThrow();
  });

  it("lang=tsx 明确拒绝", async () => {
    await expect(
      compileOnlineSfc(`<template><div /></template><script setup lang="tsx">const a = 1;</script>`, "tsx-test")
    ).rejects.toBeInstanceOf(OnlineCompileError);
  });

  it("普通 JS 组件不受影响", async () => {
    const artifact = await compileOnlineSfc(
      `<template><div>{{ msg }}</div></template><script setup>const msg = "hi";</script>`,
      "js-test"
    );
    expect(artifact.script).toContain('const msg = "hi"');
    expect(() => new Function("__VUE__", "__SDK__", artifact.script)).not.toThrow();
  });
});

describe("analyzeOnlineSfc 支持 lang=ts", () => {
  it("合法 TS 不产生诊断", async () => {
    await expect(analyzeOnlineSfc(TS_SFC)).resolves.toEqual([]);
  });

  it("lang=tsx 以诊断形式暴露", async () => {
    const issues = await analyzeOnlineSfc(`<script setup lang="tsx">const a = 1;</script>`);
    expect(issues.some(issue => issue.message.includes("tsx"))).toBe(true);
  });
});
