/**
 * 折行回归守护：prism.css 给内层 `code[class*="language-"]` 强制 `white-space: pre`，
 * 只给外层 pre 设折行不会生效；同时移动端 Vant 的值列是 min-width:auto 的 flex 项，
 * 长代码会把整列撑宽再被 `.van-cell` 裁掉。这两处样式一旦被重排就会复现
 * 「开关无效 + 看不到右边 + 拖不动」，这里锁住关键规则。
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const themeCss = readFileSync(fileURLToPath(new URL("../codeBlockTheme.css", import.meta.url)), "utf8");
const mobileRenderer = readFileSync(
  fileURLToPath(new URL("../../designer/materials/mobile/CodeBlockRenderer.vue", import.meta.url)),
  "utf8"
);

describe("代码块折行与横向滚动", () => {
  it("只读层与编辑层的内层 code 继承外层折行", () => {
    expect(themeCss).toMatch(/\.openloom-code-tokens\.is-wrap code[\s\S]*?white-space:\s*inherit/);
    expect(themeCss).toMatch(/\.openloom-code-editor-highlight code[\s\S]*?white-space:\s*inherit/);
    expect(themeCss).toMatch(/\.openloom-code-tokens\.is-wrap code[\s\S]*?overflow-wrap:\s*inherit/);
  });

  it("移动端 Vant 值列可收缩，长代码不会撑破单元格", () => {
    expect(mobileRenderer).toMatch(/:deep\(\.van-field__value\)\s*\{[^}]*min-width:\s*0/);
  });
});
