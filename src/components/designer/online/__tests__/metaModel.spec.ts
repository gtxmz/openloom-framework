/**
 * 在线组件元数据编辑模型单测
 * <p>重点覆盖：JSON 解析/序列化的失败语义、patch 的保序与未知键保留、
 * 列表不可变操作与条目工厂的默认值。</p>
 */
import { describe, expect, it } from "vitest";
import {
  cloneListItem,
  createDefaultMeta,
  createEventConfig,
  createEventParam,
  createMethod,
  createPropConfig,
  createSlot,
  META_PRESETS,
  moveListItem,
  parseMetaText,
  patchListItem,
  patchMeta,
  platformText,
  removeListItem,
  replaceListItem,
  stringifyMeta
} from "../../../../views/system/onlineComp/components/meta/metaModel";

describe("parseMetaText / stringifyMeta", () => {
  it("空文本按失败处理", () => {
    const result = parseMetaText("   ");
    expect(result.ok).toBe(false);
  });

  it("非法 JSON 返回错误信息而不是抛错", () => {
    const result = parseMetaText("{ bad json");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("JSON 格式错误");
  });

  it("数组、null、标量都按失败处理", () => {
    for (const text of ["[]", "null", "123", '"x"']) {
      expect(parseMetaText(text).ok, text).toBe(false);
    }
  });

  it("合法对象解析成功并保留未知键", () => {
    const result = parseMetaText('{"isContainer":true,"custom":{"a":1}}');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.custom).toEqual({ a: 1 });
  });

  it("序列化固定 2 空格缩进", () => {
    expect(stringifyMeta({ isContainer: true, propConfigs: [] } as any)).toBe(
      '{\n  "isContainer": true,\n  "propConfigs": []\n}'
    );
  });
});

describe("patchMeta", () => {
  it("只改目标键并保持原键顺序", () => {
    const meta = { z: 1, a: 2, custom: { x: 1 } } as any;
    const next = patchMeta(meta, "a", 3);
    expect(next.a).toBe(3);
    expect(next.custom).toEqual({ x: 1 });
    expect(Object.keys(next)).toEqual(["z", "a", "custom"]);
    expect(meta.a).toBe(2);
  });

  it("value 为 undefined 时删除键", () => {
    const next = patchMeta({ a: 1, b: 2 } as any, "a", undefined);
    expect("a" in next).toBe(false);
    expect(next.b).toBe(2);
  });
});

describe("列表操作", () => {
  const list = [{ name: "a" }, { name: "b" }, { name: "c" }];

  it("patchListItem 只改目标条目且不修改原数组", () => {
    const next = patchListItem(list, 1, { name: "B" });
    expect(next[1].name).toBe("B");
    expect(list[1].name).toBe("b");
  });

  it("replaceListItem 整项替换", () => {
    expect(replaceListItem(list, 0, { name: "A" })[0]).toEqual({ name: "A" });
  });

  it("removeListItem 删除目标项", () => {
    expect(removeListItem(list, 1).map(item => item.name)).toEqual(["a", "c"]);
  });

  it("moveListItem 支持上下移动，越界原样返回", () => {
    expect(moveListItem(list, 0, 1).map(item => item.name)).toEqual(["b", "a", "c"]);
    expect(moveListItem(list, 0, -1).map(item => item.name)).toEqual(["a", "b", "c"]);
    expect(moveListItem(list, 5, 1).map(item => item.name)).toEqual(["a", "b", "c"]);
  });

  it("cloneListItem 插在原项之后且深拷贝", () => {
    const source = [{ nested: { value: 1 } }];
    const next = cloneListItem(source, 0);
    expect(next).toHaveLength(2);
    expect(next[1]).not.toBe(source[0]);
    expect(next[1].nested).not.toBe(source[0].nested);
  });

  it("空列表操作不抛错", () => {
    expect(removeListItem(undefined, 0)).toEqual([]);
    expect(cloneListItem(undefined, 0)).toEqual([]);
    expect(moveListItem(undefined, 0, 1)).toEqual([]);
  });
});

describe("条目工厂", () => {
  it("默认元数据包含默认插槽", () => {
    const meta = createDefaultMeta();
    expect(meta.slots?.some(slot => slot.default)).toBe(true);
  });

  it("createSlot 自动跳过已占用的 slotN", () => {
    const slot = createSlot([{ key: "slot2", label: "x" }]);
    expect(slot.key).not.toBe("slot2");
    expect(slot.key.startsWith("slot")).toBe(true);
  });

  it("属性/事件/方法工厂给出可编辑的空骨架", () => {
    expect(createPropConfig()).toMatchObject({ name: "", label: "", type: "input" });
    expect(createEventConfig()).toMatchObject({ name: "", label: "" });
    expect(createEventParam()).toMatchObject({ name: "", type: "any", description: "" });
    expect(createMethod()).toMatchObject({ name: "", label: "" });
  });

  it("platformText 输出中文展示", () => {
    expect(platformText()).toBe("双端");
    expect(platformText(["pc"])).toBe("PC");
    expect(platformText(["pc", "mobile"])).toBe("PC / 移动");
  });
});

describe("META_PRESETS", () => {
  it("每个预设 apply 只补缺失项、不覆盖已有配置", () => {
    const meta = createDefaultMeta();
    for (const preset of META_PRESETS) {
      const once = preset.apply(meta);
      const twice = preset.apply(once);
      expect(stringifyMeta(twice), preset.key).toBe(stringifyMeta(once));
    }
  });
});
