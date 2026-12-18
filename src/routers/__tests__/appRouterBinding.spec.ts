// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

// fingerprintUtil 在模块顶层 await FingerprintJS.load()，测试环境直接隔断，避免真实加载指纹
vi.mock("@/utils/fingerprintUtil", () => ({ fingerprintId: "test" }));

describe("模块级 router 绑定", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("ensureMobileRouter 创建实例并写入模块级 live binding", async () => {
    const mod = await import("@/routers/index");
    expect(mod.router).toBeNull();

    const mobileRouter = mod.ensureMobileRouter();

    expect(mobileRouter).not.toBeNull();
    expect(mod.router).toBe(mobileRouter);
    expect(mod.ensureMobileRouter()).toBe(mobileRouter);
  });
});
