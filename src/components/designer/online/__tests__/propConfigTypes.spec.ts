/**
 * 元数据属性控件类型单测
 * <p>TYPE_EXTRA_FIELDS / PROP_ITEM_TYPES 是元数据可视化编辑器、JSON 补全与文档的唯一事实源，
 * 这里校验它与属性编辑器注册表（builtin.ts）不漂移。</p>
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../../panels/propEditors/registry", () => ({
  propEditorRegistry: new Map<string, unknown>()
}));

import { propEditorRegistry } from "../../panels/propEditors/registry";
import "../../panels/propEditors/builtin";
import {
  META_TOP_LEVEL_KEYS,
  PLATFORM_VALUES,
  PROP_CONFIG_KEYS,
  PROP_ITEM_TYPES,
  PROP_ITEM_TYPES_INTERNAL,
  PROP_TYPE_LABELS,
  RESPONDS_TO_VALUES,
  TYPE_EXTRA_FIELDS
} from "../metaSchema";

/** 属性面板已注册但未列入 36 种在线组件文档/补全集合的内部类型 */
const INTERNAL_TYPES = [...PROP_ITEM_TYPES_INTERNAL];

describe("PROP_ITEM_TYPES", () => {
  it("36 种且不重复", () => {
    expect(PROP_ITEM_TYPES).toHaveLength(36);
    expect(new Set(PROP_ITEM_TYPES).size).toBe(36);
  });

  it("每种都有中文标签", () => {
    for (const type of PROP_ITEM_TYPES) {
      expect(PROP_TYPE_LABELS[type], type).toBeTruthy();
    }
  });

  it("与 builtin.ts 注册集合的差集等于两个内部类型", () => {
    const registered = Array.from(propEditorRegistry.keys());
    expect(registered.length).toBe(38);
    const missingInDoc = registered.filter(type => !(PROP_ITEM_TYPES as readonly string[]).includes(type)).sort();
    expect(missingInDoc).toEqual(INTERNAL_TYPES);
  });
});

describe("TYPE_EXTRA_FIELDS", () => {
  it("只挂在已文档化的类型上", () => {
    const unknown = Object.keys(TYPE_EXTRA_FIELDS).filter(type => !(PROP_ITEM_TYPES as readonly string[]).includes(type));
    expect(unknown).toEqual([]);
  });

  it("字段定义完整：key/label 非空，select 必带 options", () => {
    for (const [type, fields] of Object.entries(TYPE_EXTRA_FIELDS)) {
      expect(fields.length, type).toBeGreaterThan(0);
      for (const field of fields) {
        expect(field.key, type).toBeTruthy();
        expect(field.label, type).toBeTruthy();
        if (field.kind === "select" || field.kind === "multi-select") {
          expect(field.options?.length, `${type}.${field.key}`).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe("顶层键与固定枚举", () => {
  it("元数据顶层键覆盖全部可配置字段", () => {
    expect(META_TOP_LEVEL_KEYS).toEqual(
      expect.arrayContaining(["isContainer", "platform", "slots", "defaultSchema", "propConfigs", "eventConfigs", "methods", "respondsTo", "ownedTable"])
    );
  });

  it("属性项通用键包含 name/label/type", () => {
    expect(PROP_CONFIG_KEYS).toEqual(expect.arrayContaining(["name", "label", "type", "defaultValue", "tips", "description"]));
  });

  it("respondsTo 与 platform 枚举固定", () => {
    expect(RESPONDS_TO_VALUES).toEqual(["disabled", "readonly", "loading"]);
    expect(PLATFORM_VALUES).toEqual(["pc", "mobile"]);
  });
});
