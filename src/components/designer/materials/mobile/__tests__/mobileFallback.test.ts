/**
 * 移动端 PC 渲染器白名单回归测试。
 *
 * 移动端 App 不注册 Element Plus：白名单里的 PC 渲染器会被移动端直用，
 * 一旦有人在这些渲染器里引入 EP（组件或图标包），移动端立刻变空壳且类型检查无感知，
 * 因此用源码扫描把这条约束钉死。
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MOBILE_SAFE_PC_RENDERER_FILES, mobileSafePcRenderers } from "../../mobileSafePcRenderers";
import { mobileRendererMap } from "../../mobileRendererMap";
import { rendererMap } from "../../rendererMap";

/** 相对 materials 目录的路径 → 绝对路径 */
function resolveSource(relativePath: string): string {
  return fileURLToPath(new URL(`../../${relativePath.replace(/^\.\//, "")}`, import.meta.url));
}

const entries = Object.entries(MOBILE_SAFE_PC_RENDERER_FILES);

describe("移动端 PC 渲染器白名单", () => {
  it("源码路径均可解析且已注册为异步渲染器", () => {
    for (const [type, file] of entries) {
      expect(readFileSync(resolveSource(file), "utf8").length).toBeGreaterThan(0);
      expect(mobileSafePcRenderers[type], `未注册渲染器: ${type}`).toBeTruthy();
    }
    expect(Object.keys(mobileSafePcRenderers).sort()).toEqual(entries.map(([type]) => type).sort());
  });

  it("白名单渲染器源码不依赖 Element Plus", () => {
    for (const [type, file] of entries) {
      const source = readFileSync(resolveSource(file), "utf8");
      expect(source, `${type} 引入了 element-plus（含图标包）`).not.toMatch(/element-plus/);
      expect(source, `${type} 使用了 <el-xxx> 标签`).not.toMatch(/<el-[a-z]/i);
      // EP 指令（v-loading 等）走全局注册，移动端未注册会告警且失效；
      // 指令名不含 "el-" 前缀，仅靠上面两条会漏检（图表渲染器曾因 v-loading 在移动端报错）
      expect(source, `${type} 使用了 Element Plus 指令（移动端未注册）`).not.toMatch(
        /\bv-(loading|click-outside|resize|focus|repeat-click|infinite-scroll)\b/
      );
    }
  });

  it("白名单类型必须在 PC 渲染器映射中有对应实现", () => {
    for (const [type] of entries) {
      expect((rendererMap as Record<string, unknown>)[type], `PC 渲染器缺失: ${type}`).toBeTruthy();
    }
  });

  it("白名单不与移动端 Vant 渲染器重复（移动端优先，重复即冗余）", () => {
    for (const [type] of entries) {
      expect((mobileRendererMap as Record<string, unknown>)[type], `移动端已有 Vant 渲染器: ${type}`).toBeUndefined();
    }
  });
});
