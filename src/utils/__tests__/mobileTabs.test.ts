/**
 * 移动端页签路径归属回归测试。
 *
 * 页签缓存清理依赖「路径 → 页签根」判定：此前只用 startsWith(tabPath + "/")，
 * 页签路径互为前缀时（/a 与 /a/b）会误判归属、清错缓存。
 */
import { describe, expect, it, vi } from "vitest";

// 被测模块依赖 auth store（会链式拉起 api/浏览器指纹等环境模块），单测只验证纯路径归属逻辑
vi.mock("@/stores/modules/auth", () => ({
  useAuthStore: () => ({ showMenuListGet: [] })
}));

import { getTabRootForPath } from "../mobileTabs";

const TABS = ["/home", "/todo", "/a", "/a/b"];

describe("getTabRootForPath", () => {
  it("精确命中页签根时返回自身", () => {
    expect(getTabRootForPath("/home", TABS)).toBe("/home");
    expect(getTabRootForPath("/a/b", TABS)).toBe("/a/b");
  });

  it("子路径归属对应页签根", () => {
    expect(getTabRootForPath("/home/detail", TABS)).toBe("/home");
    expect(getTabRootForPath("/todo/list/detail", TABS)).toBe("/todo");
  });

  it("页签互为前缀时归属最长的页签根", () => {
    expect(getTabRootForPath("/a/b/detail", TABS)).toBe("/a/b");
    expect(getTabRootForPath("/a/other", TABS)).toBe("/a");
  });

  it("无归属时返回 null", () => {
    expect(getTabRootForPath("/", TABS)).toBeNull();
    expect(getTabRootForPath("/other", TABS)).toBeNull();
    expect(getTabRootForPath("/home2", TABS)).toBeNull();
    expect(getTabRootForPath("/home", [])).toBeNull();
  });
});
