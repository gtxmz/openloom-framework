// @vitest-environment jsdom
/**
 * 图表加载遮罩：
 * 图表渲染器被移动端白名单（mobileSafePcRenderers）直接复用，移动端不注册 Element Plus，
 * 因此不能用 v-loading 指令，遮罩须由 ChartLoadingMask 自带；同时钉死 11 个图表渲染器
 * 不得再引入 EP 指令或退回到宿主注册的 loading 指令。
 */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { createApp, h, nextTick } from "vue";

import ChartLoadingMask from "../ChartLoadingMask.vue";
import { MOBILE_SAFE_PC_RENDERER_FILES } from "../../mobileSafePcRenderers";

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});

function mountMask(loading: boolean): HTMLElement {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const app = createApp({ setup: () => () => h(ChartLoadingMask, { loading }) });
  app.mount(el);
  cleanups.push(() => {
    app.unmount();
    el.remove();
  });
  return el;
}

describe("图表加载遮罩（不依赖 UI 库指令）", () => {
  it("loading 为 true 时渲染遮罩与加载文案", async () => {
    const el = mountMask(true);
    await nextTick();
    expect(el.querySelector(".chart-loading-mask")).toBeTruthy();
    expect(el.querySelector(".chart-loading-text")!.textContent).toBe("加载中...");
  });

  it("loading 为 false 时不渲染遮罩", async () => {
    const el = mountMask(false);
    await nextTick();
    expect(el.querySelector(".chart-loading-mask")).toBeNull();
  });
});

describe("图表渲染器不再依赖 v-loading 指令", () => {
  const chartFiles = Object.entries(MOBILE_SAFE_PC_RENDERER_FILES)
    .filter(([type]) => /Chart$/.test(type))
    .map(([type, file]) => [type, file] as const);

  it("白名单中的 11 个图表渲染器全部纳入检查", () => {
    expect(chartFiles.length).toBe(11);
  });

  it("源码不含 v-loading，且统一使用 ChartLoadingMask", () => {
    for (const [type, file] of chartFiles) {
      expect(file, `${type} 白名单路径为空`).toBeTruthy();
      const source = readFileSync(`src/components/designer/materials/${file.replace(/^\.\//, "")}`, "utf8");
      expect(source, `${type} 仍在使用 v-loading（移动端未注册 EP 指令）`).not.toMatch(/\bv-loading\b/);
      expect(source, `${type} 未使用 ChartLoadingMask`).toContain("ChartLoadingMask");
    }
  });
});