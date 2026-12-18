import { describe, expect, it } from "vitest";
import { normalizeComponentStyle } from "../componentStyle";

describe("normalizeComponentStyle", () => {
  it("默认补 border-box，宽度与内边距叠加不再撑破父容器", () => {
    expect(normalizeComponentStyle({ width: "100%", paddingLeft: "5px" })).toEqual({
      boxSizing: "border-box",
      width: "100%",
      paddingLeft: "5px"
    });
  });

  it("用户显式配置的 box-sizing 优先", () => {
    expect(normalizeComponentStyle({ boxSizing: "content-box" })).toEqual({ boxSizing: "content-box" });
  });

  it("无样式返回 undefined", () => {
    expect(normalizeComponentStyle()).toBeUndefined();
    expect(normalizeComponentStyle(null)).toBeUndefined();
  });
});
