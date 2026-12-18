/**
 * 移动端对话框尺寸口径：
 * 1) width/height 支持纯数字（按百分比，如 100 → 100%），空值回退 100%；
 * 2) Vant 居中弹层自带全局 max-width: calc(100vw - 32px)，会把 width:100% 压出左右各 16px 遮罩，
 *    弹层必须用 max-width: 100% 覆盖（此前真机 100% 宽度左右露黑边）。
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { normalizeDialogSize } from "../dialogSize";

const source = readFileSync(fileURLToPath(new URL("../MobileDialogRenderer.vue", import.meta.url)), "utf8");

describe("对话框尺寸归一化", () => {
  it("100% 原样保留", () => {
    expect(normalizeDialogSize("100%")).toBe("100%");
  });

  it("纯数字按百分比处理（100 → 100%，避免无单位失效退回内容宽）", () => {
    expect(normalizeDialogSize("100")).toBe("100%");
    expect(normalizeDialogSize(100)).toBe("100%");
    expect(normalizeDialogSize(" 80 ")).toBe("80%");
  });

  it("未配置或空值回退 100%", () => {
    expect(normalizeDialogSize(undefined)).toBe("100%");
    expect(normalizeDialogSize(null)).toBe("100%");
    expect(normalizeDialogSize("")).toBe("100%");
    expect(normalizeDialogSize("   ")).toBe("100%");
  });

  it("带单位的值原样保留", () => {
    expect(normalizeDialogSize("80%")).toBe("80%");
    expect(normalizeDialogSize("600px")).toBe("600px");
    expect(normalizeDialogSize("60vh")).toBe("60vh");
  });
});

describe("渲染器接线与样式覆盖", () => {
  it("宽度/高度走归一化并下发到弹层样式", () => {
    expect(source).toMatch(/dialogWidth\s*=\s*computed\(\(\)\s*=>\s*normalizeDialogSize\(/);
    expect(source).toMatch(/dialogHeight\s*=\s*computed\(\(\)\s*=>\s*normalizeDialogSize\(/);
    expect(source).toMatch(/width:\s*dialogWidth\.value/);
    expect(source).toMatch(/height:\s*dialogHeight\.value/);
  });

  it(".m-dialog-popup 覆盖 max-width: 100%（防回退）", () => {
    const popupRule = source.match(/\.m-dialog-popup\s*\{[^}]*\}/);
    expect(popupRule, "未找到 .m-dialog-popup 样式规则").toBeTruthy();
    expect(popupRule![0]).toMatch(/max-width:\s*100%/);
  });
});