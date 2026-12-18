/**
 * 文件在线预览共享内核单测。
 *
 * 覆盖开关查询的解包/缓存/失败重试，以及预览地址的端参数追加口径：
 * 后端返回的地址已含双重编码后的 Base64，前端只能字符串拼接，不得重新编码。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.fn();
vi.mock("@/api/index", () => ({ default: { post: (...args: any[]) => post(...args), get: vi.fn() } }));

const ctx = { type: "BIZ_DATA" as const, id: "d1", modelId: "m1" };

/** 后端签发形态：?url= 后是 Base64 再 URL 编码的结果，含 %2B %2F %3D */
const SIGNED = "https://preview.example.com:8012/onlinePreview?url=aHR0cHMlM0ElMkYlMkZiaXolMkZhJTJGYiUzRA%3D%3D";

beforeEach(() => {
  post.mockReset();
  vi.resetModules();
});

async function load() {
  return import("@/utils/filePreview");
}

describe("isPreviewEnabled", () => {
  it("读取 previewConfig 并解包 data", async () => {
    post.mockResolvedValue({ data: true });
    const { isPreviewEnabled } = await load();
    expect(await isPreviewEnabled()).toBe(true);
    expect(post).toHaveBeenCalledWith("/common/previewConfig");
  });

  it("兼容拦截器已解包的裸布尔返回", async () => {
    post.mockResolvedValue(false);
    const { isPreviewEnabled } = await load();
    expect(await isPreviewEnabled()).toBe(false);
  });

  it("非 true 的值一律按未启用处理", async () => {
    post.mockResolvedValue({ data: "true" });
    const { isPreviewEnabled } = await load();
    expect(await isPreviewEnabled()).toBe(false);
  });

  it("同一页面多次调用只发一次请求", async () => {
    post.mockResolvedValue({ data: true });
    const { isPreviewEnabled } = await load();
    await Promise.all([isPreviewEnabled(), isPreviewEnabled(), isPreviewEnabled()]);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("请求失败按未启用处理，且下次调用重新查询", async () => {
    post.mockRejectedValueOnce(new Error("network"));
    const { isPreviewEnabled } = await load();
    expect(await isPreviewEnabled()).toBe(false);
    post.mockResolvedValue({ data: true });
    expect(await isPreviewEnabled()).toBe(true);
    expect(post).toHaveBeenCalledTimes(2);
  });
});

describe("fetchPreviewUrl", () => {
  it("携带文件上下文请求头请求后端签发地址", async () => {
    post.mockResolvedValue({ data: SIGNED });
    const { fetchPreviewUrl } = await load();
    await fetchPreviewUrl("1001", ctx, "pc");
    expect(post).toHaveBeenCalledWith(
      "/common/previewUrl",
      { id: "1001" },
      { headers: { contextType: "BIZ_DATA", contextId: "d1", contextModelId: "m1" } }
    );
  });

  it("PC 端追加 pdf 模式，移动端追加 image 模式", async () => {
    post.mockResolvedValue({ data: SIGNED });
    const { fetchPreviewUrl } = await load();
    expect(await fetchPreviewUrl("1001", ctx, "pc")).toBe(`${SIGNED}&officePreviewType=pdf`);
    expect(await fetchPreviewUrl("1001", ctx, "mobile")).toBe(`${SIGNED}&officePreviewType=image`);
  });

  it("原样保留双重编码，不破坏 Base64 中的 %2B %2F %3D", async () => {
    const signed = "https://preview.example.com:8012/onlinePreview?url=ab%2Bcd%2Fef%3D%3D";
    post.mockResolvedValue({ data: signed });
    const { fetchPreviewUrl } = await load();
    const url = await fetchPreviewUrl("1001", ctx, "pc");
    expect(url).toBe(`${signed}&officePreviewType=pdf`);
    expect(url).toContain("ab%2Bcd%2Fef%3D%3D");
  });

  it("地址无查询串时用 ? 追加", async () => {
    post.mockResolvedValue({ data: "https://preview.example.com:8012/onlinePreview" });
    const { fetchPreviewUrl } = await load();
    expect(await fetchPreviewUrl("1001", ctx, "pc")).toBe(
      "https://preview.example.com:8012/onlinePreview?officePreviewType=pdf"
    );
  });

  it("无上下文时不带上下文头（分享页由后端按 sharePageId 识别）", async () => {
    post.mockResolvedValue({ data: SIGNED });
    const { fetchPreviewUrl } = await load();
    await fetchPreviewUrl("1001", null, "pc");
    expect(post).toHaveBeenCalledWith("/common/previewUrl", { id: "1001" }, undefined);
  });

  it("后端未返回地址时抛错，交由调用方提示", async () => {
    post.mockResolvedValue({ data: "" });
    const { fetchPreviewUrl } = await load();
    await expect(fetchPreviewUrl("1001", ctx, "pc")).rejects.toThrow("未获取到文件预览地址");
  });
});