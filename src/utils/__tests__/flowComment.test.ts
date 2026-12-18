/**
 * 移动端处理意见拼装单测。
 *
 * 锁定与 PC 富文本同构的落库格式：文本逐行 `<p>`、空行 `<p><br></p>`、
 * 图片单独成段；文本必须转义、图片地址仅放行 http(s) 与站内路径。
 */
import { describe, expect, it, vi } from "vitest";
import {
  buildFlowCommentHtml,
  escapeFlowCommentText,
  hasFlowCommentText,
  isEmptyFlowComment,
  renderFlowComment
} from "@/utils/flowComment";

// sanitizeHtml 首次加载即注册 DOMPurify 钩子（浏览器环境），Node 单测下用透传替身
vi.mock("@/utils/sanitizeHtml", () => ({
  sanitizeHtml: (html?: string | null) => html ?? ""
}));

describe("escapeFlowCommentText", () => {
  it("转义 HTML 特殊字符", () => {
    expect(escapeFlowCommentText('<a href="x">&\'</a>')).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;");
  });
});

describe("buildFlowCommentHtml", () => {
  it("纯文本逐行包 p，空行输出换行占位", () => {
    expect(buildFlowCommentHtml("第一行\n\n第三行")).toBe("<p>第一行</p><p><br></p><p>第三行</p>");
  });

  it("文本转义后拼装，尖括号不会成为标签", () => {
    expect(buildFlowCommentHtml("<b>加粗</b>")).toBe("<p>&lt;b&gt;加粗&lt;/b&gt;</p>");
  });

  it("图片单独成段，顺序与入参一致", () => {
    expect(buildFlowCommentHtml("附图", ["/api/common/file?id=1", "https://cdn.example.com/a.png"])).toBe(
      '<p>附图</p><p><img src="/api/common/file?id=1" alt=""></p><p><img src="https://cdn.example.com/a.png" alt=""></p>'
    );
  });

  it("过滤不安全图片地址（data:/javascript:/协议相对）", () => {
    const html = buildFlowCommentHtml("", ["data:image/png;base64,AAAA", "javascript:alert(1)", "//evil.com/a.png"]);
    expect(html).toBe("");
  });

  it("纯图片（无文字）也可产出有效意见", () => {
    expect(buildFlowCommentHtml("   ", ["/a.png"])).toBe('<p><img src="/a.png" alt=""></p>');
  });

  it("无文字也无图片返回空串", () => {
    expect(buildFlowCommentHtml("", [])).toBe("");
    expect(buildFlowCommentHtml("   ", [])).toBe("");
  });

  it("CRLF 统一按换行处理", () => {
    expect(buildFlowCommentHtml("a\r\nb")).toBe("<p>a</p><p>b</p>");
  });
});

describe("hasFlowCommentText", () => {
  it("退回/作废口径：必须有可见文字，纯图片不算", () => {
    expect(hasFlowCommentText("<p>同意</p>")).toBe(true);
    expect(hasFlowCommentText("<p><img src=\"/a.png\"></p>")).toBe(false);
    expect(hasFlowCommentText("<p><br></p>")).toBe(false);
    expect(hasFlowCommentText("<p>&nbsp;</p>")).toBe(false);
    expect(hasFlowCommentText("")).toBe(false);
  });

  it("常见实体还原后判定（&lt; 也算可见文字）", () => {
    expect(hasFlowCommentText("<p>&lt;&gt;</p>")).toBe(true);
  });
});

describe("isEmptyFlowComment", () => {
  it("与 normalizeFlowComment 同口径：纯图片不算空", () => {
    expect(isEmptyFlowComment("")).toBe(true);
    expect(isEmptyFlowComment("<p>&nbsp;</p>")).toBe(true);
    expect(isEmptyFlowComment('<p><img src="/a.png"></p>')).toBe(false);
  });
});

describe("renderFlowComment", () => {
  it("空值返回空串，有值走消毒渲染", () => {
    expect(renderFlowComment("")).toBe("");
    expect(renderFlowComment(null)).toBe("");
    expect(renderFlowComment("<p>同意</p>")).toContain("同意");
  });
});
