import { describe, expect, it } from "vitest";
import { buildBizRowUploadContext } from "../uploadRowContext";

describe("buildBizRowUploadContext", () => {
  it("真实行注入只读 BIZ_DATA 上下文", () => {
    expect(
      buildBizRowUploadContext({ mode: "render", rowId: "1793000000000000001", modelId: "88" })
    ).toEqual({
      type: "BIZ_DATA",
      id: "1793000000000000001",
      modelId: "88",
      readonly: true
    });
  });

  it("数字型行ID归一为字符串", () => {
    expect(buildBizRowUploadContext({ mode: "render", rowId: 1001 })?.id).toBe("1001");
  });

  it("设计态不注入", () => {
    expect(buildBizRowUploadContext({ mode: "design", rowId: "1001", modelId: "88" })).toBeNull();
  });

  it("示例数据行不注入", () => {
    expect(buildBizRowUploadContext({ mode: "render", rowId: "design-1", modelId: "88" })).toBeNull();
  });

  it("分享页不注入（避免页面级可读附件被降级为 BIZ_DATA）", () => {
    expect(buildBizRowUploadContext({ mode: "render", rowId: "1001", modelId: "88", sharePageId: "9" })).toBeNull();
  });

  it("空行ID不注入", () => {
    expect(buildBizRowUploadContext({ mode: "render", rowId: null })).toBeNull();
    expect(buildBizRowUploadContext({ mode: "render", rowId: "" })).toBeNull();
  });

  it("无模型ID时不带 modelId 字段", () => {
    const ctx = buildBizRowUploadContext({ mode: "render", rowId: "1001" });
    expect(ctx?.modelId).toBeUndefined();
    expect(Object.keys(ctx ?? {})).not.toContain("modelId");
  });
});
