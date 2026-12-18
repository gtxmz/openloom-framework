/**
 * 在线组件 SDK 文件能力单测
 * <p>覆盖文件名反查的请求口径与兜底，以及附件登记表转发。</p>
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.fn();
vi.mock("@/api/index", () => ({ default: { post: (...args: any[]) => post(...args), get: vi.fn() } }));
vi.mock("@/api/modules/system/bizData", () => ({ bizDataApi: () => ({}) }));
vi.mock("@/api/modules/system/flow", () => ({ flowApi: () => ({}) }));
vi.mock("@/utils/message", () => ({ Message: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/utils/fileContext", () => ({
  buildFileContextHeaders: () => ({ headers: { "X-File-Context": "ctx" } }),
  buildFileUrl: (url: string) => url
}));
vi.mock("@/components/designer/materials/ai/useAiChatStream", () => ({ useAiChatStream: vi.fn() }));

import { onlineComponentSdk } from "../sdk";

const context = { type: "BIZ_DATA" as const, id: "d1" };

beforeEach(() => post.mockReset());

describe("sdk.file.info", () => {
  it("无上传上下文时不发请求，按 ID 兜底", async () => {
    const rows = await onlineComponentSdk.file.info(["a", "b"]);
    expect(post).not.toHaveBeenCalled();
    expect(rows).toEqual([
      { id: "a", fileName: "a" },
      { id: "b", fileName: "b" }
    ]);
  });

  it("有上下文时按 ID 请求并回填文件名与大小", async () => {
    post.mockResolvedValue({ data: [{ id: "a", fileName: "报表.xlsx", size: 1024, createTime: "2026-11-01" }] });
    const rows = await onlineComponentSdk.file.info(["a", "b"], { context });
    expect(post).toHaveBeenCalledWith("/common/fileName", { ids: ["a", "b"] }, { headers: { "X-File-Context": "ctx" } });
    expect(rows[0]).toEqual({ id: "a", fileName: "报表.xlsx", size: 1024, createTime: "2026-11-01" });
    expect(rows[1]).toEqual({ id: "b", fileName: "b", size: undefined, createTime: undefined });
  });

  it("支持自定义查询地址，空 ID 列表直接返回", async () => {
    post.mockResolvedValue({ data: [] });
    await onlineComponentSdk.file.info(["a"], { context, action: "/biz/fileName" });
    expect(post.mock.calls[0][0]).toBe("/biz/fileName");
    expect(await onlineComponentSdk.file.info([], { context })).toEqual([]);
    expect(post).toHaveBeenCalledTimes(1);
  });
});

describe("sdk.file 附件登记", () => {
  const createRegistry = () => ({
    register: vi.fn(),
    registerSessionUpload: vi.fn(),
    unregisterSessionUpload: vi.fn(),
    isSessionUpload: vi.fn(() => true)
  });

  it("登记与查询转发到宿主登记表", () => {
    const registry = createRegistry();
    onlineComponentSdk.file.register(["a"], registry);
    onlineComponentSdk.file.registerSessionUpload("b", registry);
    onlineComponentSdk.file.unregisterSessionUpload("c", registry);
    expect(onlineComponentSdk.file.isSessionUpload("b", registry)).toBe(true);
    expect(registry.register).toHaveBeenCalledWith(["a"]);
    expect(registry.registerSessionUpload).toHaveBeenCalledWith("b");
    expect(registry.unregisterSessionUpload).toHaveBeenCalledWith("c");
    expect(registry.isSessionUpload).toHaveBeenCalledWith("b");
  });

  it("无登记表时静默不报错", () => {
    expect(() => onlineComponentSdk.file.register(["a"])).not.toThrow();
    expect(onlineComponentSdk.file.isSessionUpload("a")).toBe(false);
  });
});
