/**
 * 在线组件宿主上下文单测
 * <p>覆盖 props.__host 组装：头部插槽下发、缺省值归一与表单级禁用。</p>
 */
import { describe, expect, it } from "vitest";
import type { ComponentSchema } from "../../types";
import { buildOnlineHostProps } from "../hostContext";

const schema = (patch: Partial<ComponentSchema> = {}): ComponentSchema =>
  ({ id: "c1", type: "bizTable", ...patch }) as ComponentSchema;

describe("buildOnlineHostProps", () => {
  it("默认值：子列表空数组、模式 render、禁用 false", () => {
    const host = buildOnlineHostProps({ schema: schema(), device: "pc" });
    expect(host.children).toEqual([]);
    expect(host.headerChildren).toEqual([]);
    expect(host.headerRightChildren).toEqual([]);
    expect(host.slots).toEqual({});
    expect(host.mode).toBe("render");
    expect(host.device).toBe("pc");
    expect(host.formDisabled).toBe(false);
    expect(host.pageId).toBeUndefined();
  });

  it("头部插槽原样下发", () => {
    const header = { id: "btn1", type: "button" } as ComponentSchema;
    const headerRight = { id: "btn2", type: "button" } as ComponentSchema;
    const host = buildOnlineHostProps({
      schema: schema({ headerChildren: [header], headerRightChildren: [headerRight] }),
      device: "mobile",
      mode: "design"
    });
    expect(host.headerChildren).toEqual([header]);
    expect(host.headerRightChildren).toEqual([headerRight]);
    expect(host.mode).toBe("design");
    expect(host.device).toBe("mobile");
  });

  it("表单级禁用与外部上下文归一为布尔值", () => {
    expect(buildOnlineHostProps({ schema: schema(), device: "pc", formDisabled: true }).formDisabled).toBe(true);
    expect(buildOnlineHostProps({ schema: schema(), device: "mobile" }).formDisabled).toBe(false);
  });

  it("宿主拿不到动态页面时 pageId 归一为 undefined", () => {
    expect(buildOnlineHostProps({ schema: schema(), device: "pc", pageId: null }).pageId).toBeUndefined();
    expect(buildOnlineHostProps({ schema: schema(), device: "pc", pageId: "p1" }).pageId).toBe("p1");
  });
});
