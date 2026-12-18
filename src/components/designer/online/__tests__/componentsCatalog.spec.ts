/**
 * 在线组件可用组件清单单测
 * <p>口径：全列并标注；不收录任何图标组件。清单是补全与「可用组件」抽屉的唯一数据源，
 * 因此这里守住条目结构、用法标注与图标排除三条底线。</p>
 */
import { describe, expect, it, vi } from "vitest";
import * as epIcons from "@element-plus/icons-vue";
import {
  assertCatalogConsistency,
  COMPONENT_CATALOG,
  findCatalogItem,
  getCatalogProps,
  getCatalogTagNames
} from "../componentsCatalog";

describe("COMPONENT_CATALOG 结构", () => {
  it("name 唯一", () => {
    const names = COMPONENT_CATALOG.map(item => item.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("每条都有平台、片段包含自身标签名", () => {
    for (const item of COMPONENT_CATALOG) {
      expect(item.platforms.length, item.name).toBeGreaterThan(0);
      expect(item.snippet.includes(item.name), item.name).toBe(true);
      expect(item.title.length, item.name).toBeGreaterThan(0);
      expect(item.category.length, item.name).toBeGreaterThan(0);
    }
  });

  it("不建议使用的条目必须写明原因", () => {
    const avoidItems = COMPONENT_CATALOG.filter(item => item.usage === "avoid");
    expect(avoidItems.length).toBeGreaterThan(0);
    for (const item of avoidItems) {
      expect(item.note?.trim().length, item.name).toBeGreaterThan(0);
    }
  });

  it("收录平台：Element Plus/框架组件默认仅 PC（IconValue 双端例外），Vant 仅移动端", () => {
    for (const item of COMPONENT_CATALOG) {
      if (item.source === "vant") expect(item.platforms, item.name).toEqual(["mobile"]);
      else if (item.name === "IconValue") expect(item.platforms, item.name).toEqual(["pc", "mobile"]);
      else expect(item.platforms, item.name).toEqual(["pc"]);
    }
  });
});

describe("图标排除口径", () => {
  it("不包含 icon / Icon / SvgIcon", () => {
    const names = new Set(COMPONENT_CATALOG.map(item => item.name));
    for (const name of ["icon", "Icon", "SvgIcon"]) {
      expect(names.has(name), name).toBe(false);
    }
  });

  it("不包含 @element-plus/icons-vue 导出的任何图标组件", () => {
    const iconNames = new Set(Object.keys(epIcons));
    // 框架内部同名组件（Grid / Loading）不是图标集组件，按来源收窄后比对
    const leaked = COMPONENT_CATALOG.filter(item => item.source === "element-plus" && iconNames.has(item.name)).map(
      item => item.name
    );
    expect(leaked).toEqual([]);
  });

  it("IconValue 作为图标值展示组件按白名单收录（双端、自闭合片段、精选属性）", () => {
    const item = findCatalogItem("IconValue");
    expect(item?.source, "IconValue").toBe("framework");
    expect(item?.title).toBe("图标值展示");
    expect(item?.platforms).toEqual(["pc", "mobile"]);
    expect(item?.snippet).toContain("<IconValue");
    expect(item?.snippet).toContain("$0");
    expect(item?.props).toEqual(expect.arrayContaining(["icon", "size", "color"]));
  });
});

describe("查找与标签名", () => {
  it("PascalCase / kebab / 小写三种写法都能命中", () => {
    expect(findCatalogItem("ElButton")?.name).toBe("ElButton");
    expect(findCatalogItem("el-button")?.name).toBe("ElButton");
    expect(findCatalogItem("elbutton")?.name).toBe("ElButton");
    expect(findCatalogItem("SelectDept")?.source).toBe("framework");
    expect(findCatalogItem("van-button")?.source).toBe("vant");
    expect(findCatalogItem("__not_exists__")).toBeUndefined();
  });

  it("getCatalogTagNames 同时给出两种写法", () => {
    const tags = getCatalogTagNames();
    expect(tags).toContain("ElButton");
    expect(tags).toContain("el-button");
    expect(tags).toContain("van-button");
  });

  it("getCatalogProps 返回精选属性", () => {
    expect(getCatalogProps("ProTable")).toEqual(expect.arrayContaining(["columns", "api", "data"]));
    expect(getCatalogProps("__not_exists__")).toEqual([]);
  });
});

describe("assertCatalogConsistency", () => {
  const createApp = (components: Record<string, unknown>) => ({ _context: { components } }) as any;

  it("已收录组件不告警，未收录的已注册组件告警", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    assertCatalogConsistency(createApp({ ElButton: {}, "van-button": {}, ProTable: {}, ElMessage: {} }));
    expect(warn).not.toHaveBeenCalled();

    assertCatalogConsistency(createApp({ ElDefinitelyMissing: {} }));
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain("ElDefinitelyMissing");
    warn.mockRestore();
  });

  it("图标类组件不参与比对，不会误报缺项", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    assertCatalogConsistency(createApp({ Search: {}, Edit: {}, icon: {}, ElIcon: {} }));
    assertCatalogConsistency(createApp({ Eleme: {}, ElemeFilled: {}, ElementPlus: {} }));
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("IconValue 在图标白名单内，已收录故不告警", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    assertCatalogConsistency(createApp({ IconValue: {} }));
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
