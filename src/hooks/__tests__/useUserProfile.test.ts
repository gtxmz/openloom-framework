/**
 * 人员详情取数层单测。
 *
 * 这层同时服务 PC（FlowUserLink）与移动端（MobileUserLink）：
 * 缓存命中不得重复请求、并发展开同一人只发一次、失败后可重试。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { fetchUserProfile, getCachedUserProfile, useUserProfile } from "@/hooks/useUserProfile";

const getUsersByIds = vi.hoisted(() => vi.fn());

vi.mock("@/api/modules/platform/user", () => ({
  userApi: () => ({ getUsersByIds })
}));

function userOf(id: string) {
  return { id, account: `acc-${id}`, name: `用户${id}`, gender: "MAN", postNames: [], deptNames: [] };
}

beforeEach(() => {
  getUsersByIds.mockReset();
});

describe("fetchUserProfile 人员简要信息取数", () => {
  it("首次请求后写入模块级缓存，再次取用不再发请求", async () => {
    getUsersByIds.mockResolvedValue({ data: [userOf("u1")] });

    const first = await fetchUserProfile("u1");
    expect(first?.name).toBe("用户u1");
    expect(getCachedUserProfile("u1")).toEqual(first);

    const second = await fetchUserProfile("u1");
    expect(second).toBe(first);
    expect(getUsersByIds).toHaveBeenCalledTimes(1);
  });

  it("并发展开同一人只发一次请求", async () => {
    let resolve!: (value: unknown) => void;
    getUsersByIds.mockReturnValue(new Promise(r => (resolve = r)));

    const a = fetchUserProfile("u2");
    const b = fetchUserProfile("u2");
    expect(getUsersByIds).toHaveBeenCalledTimes(1);

    resolve({ data: [userOf("u2")] });
    await Promise.all([a, b]);
    expect(getCachedUserProfile("u2")?.id).toBe("u2");
  });

  it("接口失败返回 null 且不写缓存，重试可再次请求", async () => {
    getUsersByIds.mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce({ data: [userOf("u3")] });

    expect(await fetchUserProfile("u3")).toBeNull();
    expect(getCachedUserProfile("u3")).toBeNull();

    const retry = await fetchUserProfile("u3");
    expect(retry?.id).toBe("u3");
    expect(getUsersByIds).toHaveBeenCalledTimes(2);
  });

  it("接口未返回该用户时不写缓存", async () => {
    getUsersByIds.mockResolvedValue({ data: [] });
    expect(await fetchUserProfile("u4")).toBeNull();
    expect(getCachedUserProfile("u4")).toBeNull();
  });

  it("返回多条时按 ID 取匹配项而非首条", async () => {
    getUsersByIds.mockResolvedValue({ data: [userOf("other"), userOf("u5")] });
    expect((await fetchUserProfile("u5"))?.id).toBe("u5");
  });
});

describe("useUserProfile 卡片状态", () => {
  it("命中缓存时同步填充且不发请求", async () => {
    const cached = userOf("u6");
    getUsersByIds.mockResolvedValue({ data: [cached] });
    await fetchUserProfile("u6");

    getUsersByIds.mockReset();
    const { user, ensure } = useUserProfile(() => "u6");
    expect(user.value?.id).toBe("u6");

    await ensure();
    expect(getUsersByIds).not.toHaveBeenCalled();
  });

  it("首次展开时懒加载并维护 loading 状态", async () => {
    getUsersByIds.mockResolvedValue({ data: [userOf("u7")] });
    const { user, loading, failed, ensure } = useUserProfile(() => "u7");

    expect(user.value).toBeNull();
    const task = ensure();
    expect(loading.value).toBe(true);

    await task;
    expect(loading.value).toBe(false);
    expect(failed.value).toBe(false);
    expect(user.value?.id).toBe("u7");
  });

  it("加载失败标记 failed，保留空用户供外壳展示兜底文案", async () => {
    getUsersByIds.mockRejectedValue(new Error("boom"));
    const { user, failed, ensure } = useUserProfile(() => "u8");

    await ensure();
    expect(user.value).toBeNull();
    expect(failed.value).toBe(true);
  });

  it("目标用户切换后丢弃旧响应", async () => {
    let resolve!: (value: unknown) => void;
    getUsersByIds.mockReturnValue(new Promise(r => (resolve = r)));

    const id = ref("u9");
    const { user, ensure } = useUserProfile(() => id.value);
    const task = ensure();

    id.value = "u10";
    resolve({ data: [userOf("u9")] });
    await task;
    expect(user.value).toBeNull();
  });

  it("无用户 ID 时不发请求", async () => {
    const { user, ensure } = useUserProfile(() => undefined);
    await ensure();
    expect(user.value).toBeNull();
    expect(getUsersByIds).not.toHaveBeenCalled();
  });
});
