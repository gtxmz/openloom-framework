/**
 * 自定义 SVG 图标解析/注册单测
 * 覆盖键归一化、尺寸推导（viewBox / width / height / 缺省）、非法内容与同名覆盖顺序。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@iconify/vue/dist/offline", () => ({ addIcon: vi.fn() }));

import { addIcon } from "@iconify/vue/dist/offline";
import { getSvgIconNames, normalizeSvgKey, parseSvgIcon, registerSvgIcons } from "../iconSvg";

const addIconMock = vi.mocked(addIcon);

beforeEach(() => {
  addIconMock.mockClear();
});

describe("normalizeSvgKey", () => {
  it("截取 /assets/svgs/ 之后并去掉 .svg", () => {
    expect(normalizeSvgKey("../assets/svgs/logo.svg")).toBe("logo");
    expect(normalizeSvgKey("/src/assets/svgs/icons/home.svg")).toBe("icons/home");
    expect(normalizeSvgKey("@/assets/svgs/a/b/c.svg")).toBe("a/b/c");
  });

  it("兼容 Windows 反斜杠", () => {
    expect(normalizeSvgKey("..\\assets\\svgs\\icons\\home.svg")).toBe("icons/home");
  });
});

describe("parseSvgIcon", () => {
  it("优先使用 viewBox 宽高", () => {
    expect(parseSvgIcon('<svg viewBox="0 0 48 32" width="100" height="100"><path d="M0 0"/></svg>')).toEqual({
      body: '<path d="M0 0"/>',
      width: 48,
      height: 32
    });
  });

  it("无 viewBox 时回退根 width/height（支持 px）", () => {
    expect(parseSvgIcon('<svg width="20px" height="12px"><circle cx="1" cy="1" r="1"/></svg>')).toEqual({
      body: '<circle cx="1" cy="1" r="1"/>',
      width: 20,
      height: 12
    });
  });

  it("无尺寸信息时缺省 24，仅一侧尺寸时按正方形补齐", () => {
    expect(parseSvgIcon('<svg><rect width="1"/></svg>')).toEqual({ body: '<rect width="1"/>', width: 24, height: 24 });
    expect(parseSvgIcon('<svg width="16"><rect width="1"/></svg>')).toEqual({
      body: '<rect width="1"/>',
      width: 16,
      height: 16
    });
  });

  it("非 svg 或空内容返回 null", () => {
    expect(parseSvgIcon("not a svg")).toBeNull();
    expect(parseSvgIcon("<svg></svg>")).toBeNull();
  });
});

describe("registerSvgIcons", () => {
  it("注册 svg: 前缀名称，同名键后写入者覆盖", () => {
    registerSvgIcons({
      "/src/assets/svgs/logo.svg": '<svg viewBox="0 0 10 10">FRAMEWORK</svg>',
      "../assets/svgs/logo.svg": '<svg viewBox="0 0 24 24">BUSINESS</svg>'
    });

    expect(addIconMock).toHaveBeenCalledTimes(1);
    expect(addIconMock).toHaveBeenCalledWith("svg:logo", { body: "BUSINESS", width: 24, height: 24 });
    expect(getSvgIconNames()).toEqual(["svg:logo"]);
  });

  it("解析失败跳过并告警", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    registerSvgIcons({ "/src/assets/svgs/broken.svg": "oops" });

    expect(addIconMock).not.toHaveBeenCalled();
    expect(getSvgIconNames()).toEqual([]);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
