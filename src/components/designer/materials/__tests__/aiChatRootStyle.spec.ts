/**
 * AI 助手根节点高度合并回归测试。
 *
 * 属性高度曾无条件覆盖样式高度，导致「清空属性高度 + 样式设为 100%」时
 * 组件被写死 520px、无法接入页面 100% 高度链路；此处钉死合并优先级。
 */
import { describe, expect, it } from "vitest";
import { buildAiChatRootStyle } from "../ai/chatRootStyle";

describe("buildAiChatRootStyle", () => {
  it("属性高度有效时优先于样式高度", () => {
    expect(buildAiChatRootStyle({ height: "100%" }, 600, false)).toEqual({ height: "600px" });
  });

  it("属性高度为空时保留样式高度", () => {
    expect(buildAiChatRootStyle({ height: "100%" }, undefined, false)).toEqual({ height: "100%" });
    expect(buildAiChatRootStyle({ height: "100%" }, "", false)).toEqual({ height: "100%" });
    expect(buildAiChatRootStyle({ height: "100%" }, null, false)).toEqual({ height: "100%" });
  });

  it("属性与样式高度都未配置时回退 520px", () => {
    expect(buildAiChatRootStyle(undefined, undefined, false)).toEqual({ height: "520px" });
    expect(buildAiChatRootStyle({}, "", false)).toEqual({ height: "520px" });
  });

  it("属性高度非正数或非法值时回退样式高度", () => {
    expect(buildAiChatRootStyle({ height: "80vh" }, 0, false)).toEqual({ height: "80vh" });
    expect(buildAiChatRootStyle({ height: "80vh" }, -10, false)).toEqual({ height: "80vh" });
    expect(buildAiChatRootStyle({ height: "80vh" }, "abc", false)).toEqual({ height: "80vh" });
  });

  it("静态示意关闭交互且不影响高度口径", () => {
    expect(buildAiChatRootStyle({ height: "100%", width: "100%" }, undefined, true)).toEqual({
      height: "100%",
      width: "100%",
      pointerEvents: "none"
    });
    expect(buildAiChatRootStyle({}, 600, true)).toEqual({ height: "600px", pointerEvents: "none" });
  });
});
