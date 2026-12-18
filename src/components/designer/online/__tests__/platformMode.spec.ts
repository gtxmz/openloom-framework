/**
 * 在线组件平台模式单测
 * <p>覆盖 resolvePlatform 与后端 derivePlatform 同口径的真值表，以及平台只可放宽的变更矩阵。</p>
 */
import { describe, expect, it } from "vitest";
import {
  canChangePlatform,
  parsePlatformList,
  platformModeToList,
  resolvePlatform
} from "../utils/platformMode";

describe("resolvePlatform", () => {
  it("元数据声明优先于源码推断", () => {
    expect(resolvePlatform({ platform: ["pc"] }, "<template></template>", "<template></template>")).toBe("pc");
    expect(resolvePlatform({ platform: ["mobile"] }, "<template></template>", "<template></template>")).toBe("mobile");
    expect(resolvePlatform({ platform: ["pc", "mobile"] }, "", "")).toBe("all");
  });

  it("未声明时按双端源码是否为空推断", () => {
    expect(resolvePlatform({}, "pc-source", "")).toBe("pc");
    expect(resolvePlatform({}, "", "mobile-source")).toBe("mobile");
    expect(resolvePlatform({}, "pc-source", "mobile-source")).toBe("all");
  });

  it("双端全空兜底双端", () => {
    expect(resolvePlatform({}, "", "")).toBe("all");
    expect(resolvePlatform("", undefined, undefined)).toBe("all");
  });

  it("JSON 文本与对象两种入参结果一致", () => {
    expect(resolvePlatform(JSON.stringify({ platform: ["mobile"] }), "pc-source", "")).toBe("mobile");
    expect(resolvePlatform({ platform: ["mobile"] }, "pc-source", "")).toBe("mobile");
  });

  it("非法 JSON 与无效声明回退到源码推断", () => {
    expect(resolvePlatform("{ bad json", "pc-source", "")).toBe("pc");
    expect(resolvePlatform({ platform: [] }, "pc-source", "")).toBe("pc");
    expect(resolvePlatform({ platform: ["foo"] } as any, "", "mobile-source")).toBe("mobile");
  });
});

describe("parsePlatformList / platformModeToList", () => {
  it("数组归一", () => {
    expect(parsePlatformList(undefined)).toBeNull();
    expect(parsePlatformList([])).toBeNull();
    expect(parsePlatformList(["pc"])).toBe("pc");
    expect(parsePlatformList(["MOBILE"])).toBe("mobile");
    expect(parsePlatformList(["pc", "mobile"])).toBe("all");
    expect(parsePlatformList(["foo"])).toBeNull();
  });

  it("模式转数组", () => {
    expect(platformModeToList("pc")).toEqual(["pc"]);
    expect(platformModeToList("mobile")).toEqual(["mobile"]);
    expect(platformModeToList("all")).toBeUndefined();
  });
});

describe("canChangePlatform", () => {
  it("已发布平台只可放宽不可收窄", () => {
    expect(canChangePlatform("all", "all")).toBe(true);
    expect(canChangePlatform("all", "pc")).toBe(false);
    expect(canChangePlatform("all", "mobile")).toBe(false);
    expect(canChangePlatform("pc", "pc")).toBe(true);
    expect(canChangePlatform("pc", "all")).toBe(true);
    expect(canChangePlatform("pc", "mobile")).toBe(false);
    expect(canChangePlatform("mobile", "mobile")).toBe(true);
    expect(canChangePlatform("mobile", "all")).toBe(true);
    expect(canChangePlatform("mobile", "pc")).toBe(false);
  });
});
