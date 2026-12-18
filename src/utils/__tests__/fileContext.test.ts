/**
 * 上传上下文请求头构造单测。
 *
 * 覆盖 buildFileContextHeaders 的契约：三类上下文生成 contextType/contextId、
 * modelId 有无决定 contextModelId、空上下文返回 undefined、基础请求头合并。
 */
import { describe, expect, it } from "vitest";
import { buildFileContextHeaders } from "@/utils/fileContext";

describe("buildFileContextHeaders", () => {
  it("FLOW 上下文生成流程类型与ID", () => {
    expect(buildFileContextHeaders({ type: "FLOW", id: "1001" })).toEqual({
      headers: { contextType: "FLOW", contextId: "1001" }
    });
  });

  it("BIZ_DATA_DRAFT 上下文生成草稿类型与ID（新增业务上传主场景）", () => {
    expect(buildFileContextHeaders({ type: "BIZ_DATA_DRAFT", id: "2001", modelId: "3001" })).toEqual({
      headers: { contextType: "BIZ_DATA_DRAFT", contextId: "2001", contextModelId: "3001" }
    });
  });

  it("PAGE 上下文生成页面类型与ID", () => {
    expect(buildFileContextHeaders({ type: "PAGE", id: "4001" })).toEqual({
      headers: { contextType: "PAGE", contextId: "4001" }
    });
  });

  it("modelId 为空时不生成 contextModelId", () => {
    expect(buildFileContextHeaders({ type: "BIZ_DATA", id: "5001" })?.headers).not.toHaveProperty(
      "contextModelId"
    );
  });

  it("上下文为 null 时返回 undefined（调用方据此阻断上传）", () => {
    expect(buildFileContextHeaders(null)).toBeUndefined();
  });

  it("合并基础请求头，上下文头覆盖同名键", () => {
    expect(
      buildFileContextHeaders(
        { type: "BIZ_DATA", id: "6001" },
        { Authorization: "Bearer token", contextType: "STALE" }
      )
    ).toEqual({
      headers: { Authorization: "Bearer token", contextType: "BIZ_DATA", contextId: "6001" }
    });
  });

  it("只读标记不进入请求头（仅前端交互门禁）", () => {
    expect(buildFileContextHeaders({ type: "BIZ_DATA", id: "7001", modelId: "8001", readonly: true })).toEqual({
      headers: { contextType: "BIZ_DATA", contextId: "7001", contextModelId: "8001" }
    });
  });
});
