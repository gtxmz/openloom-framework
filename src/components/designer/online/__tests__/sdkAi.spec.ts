/**
 * 在线组件 SDK AI 会话单测
 * <p>覆盖会话分页默认值、total 字符串归一与会话删除。</p>
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const getSessions = vi.fn();
const getMessages = vi.fn();
const deleteSessionApi = vi.fn();
vi.mock("@/api/index", () => ({ default: { post: vi.fn(), get: vi.fn() } }));
vi.mock("@/api/modules/system/bizData", () => ({ bizDataApi: () => ({}) }));
vi.mock("@/api/modules/system/flow", () => ({ flowApi: () => ({}) }));
vi.mock("@/api/modules/system/dict", () => ({ dyDictApi: () => ({}) }));
vi.mock("@/api/modules/system/ai", () => ({
  aiChatApi: () => ({ getSessions, getMessages, deleteSession: deleteSessionApi })
}));
vi.mock("@/utils/message", () => ({ Message: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/utils/fileContext", () => ({ buildFileContextHeaders: () => ({}), buildFileUrl: (url: string) => url }));
vi.mock("@/components/designer/materials/ai/useAiChatStream", () => ({ useAiChatStream: vi.fn() }));

import { onlineComponentSdk } from "../sdk";

beforeEach(() => {
  getSessions.mockReset();
  getMessages.mockReset();
  deleteSessionApi.mockReset();
});

describe("sdk.ai 历史会话", () => {
  it("会话分页带默认分页参数，total 字符串归一为数字", async () => {
    getSessions.mockResolvedValue({ data: { list: [{ id: "s1", appId: "a", pageId: "p" }], total: "12" } });
    const page = await onlineComponentSdk.ai.sessions({ pageId: "p" });
    expect(getSessions).toHaveBeenCalledWith({ pageNum: 1, pageSize: 20, pageId: "p" });
    expect(page).toEqual({ list: [{ id: "s1", appId: "a", pageId: "p" }], total: 12 });
  });

  it("空返回归一为空列表", async () => {
    getSessions.mockResolvedValue({ data: null });
    expect(await onlineComponentSdk.ai.sessions()).toEqual({ list: [], total: 0 });
    expect(getSessions).toHaveBeenCalledWith({ pageNum: 1, pageSize: 20 });
  });

  it("会话消息与删除透传", async () => {
    getMessages.mockResolvedValue({ data: [{ id: "m1", sessionId: "s1", seq: 0, role: "USER", status: "OK" }] });
    deleteSessionApi.mockResolvedValue({});
    const messages = await onlineComponentSdk.ai.messages("s1");
    expect(getMessages).toHaveBeenCalledWith("s1");
    expect(messages[0].role).toBe("USER");
    await expect(onlineComponentSdk.ai.deleteSession("s1")).resolves.toBeUndefined();
    expect(deleteSessionApi).toHaveBeenCalledWith("s1");
  });
});
