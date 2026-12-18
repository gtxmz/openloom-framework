/**
 * 跨端通用组件单测
 *
 * <p>这些组件用于消除「在线组件不能 import 第三方库」的限制：两端都必须按组件名可直接使用，
 * 且以异步组件注册，保证第三方库随组件 chunk 按需加载。</p>
 */
import { describe, expect, it } from "vitest";
import { createApp } from "vue";
import { SHARED_COMPONENT_NAMES, setupSharedComponents } from "..";

describe("跨端通用组件", () => {
  it("注册名覆盖第三方能力", () => {
    expect(SHARED_COMPONENT_NAMES).toEqual([
      "VideoPlayer",
      "QrCode",
      "Barcode",
      "MarkdownView",
      "CodeBlock",
      "CodeBlockEditor"
    ]);
  });

  it("PC 与移动端共用同一套注册入口", () => {
    const app = createApp({ render: () => null });
    setupSharedComponents(app);
    for (const name of SHARED_COMPONENT_NAMES) {
      expect(app.component(name)).toBeTruthy();
    }
  });
});
