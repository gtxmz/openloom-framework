/**
 * 在线组件元数据差异比对单测
 * <p>版本对比弹窗的数据源，守住四条口径：分组固定、配置数组按标识配对、
 * 数组顺序不计差异、非法 JSON 不抛错。</p>
 */
import { describe, expect, it } from "vitest";
import { diffOnlineMeta, hasOnlineMetaDiff } from "../metaDiff";

const meta = (value: Record<string, unknown>) => JSON.stringify(value, null, 2);

describe("diffOnlineMeta", () => {
  it("相同内容无差异", () => {
    const json = meta({ platform: ["pc"], propConfigs: [{ name: "title", label: "标题" }] });
    const result = diffOnlineMeta(json, json);
    expect(result.total).toBe(0);
    expect(result.groups).toHaveLength(0);
    expect(hasOnlineMetaDiff(json, json)).toBe(false);
  });

  it("属性配置按 name 配对，逐字段给出修改与新增", () => {
    const oldMeta = meta({
      propConfigs: [
        { name: "title", label: "标题", defaultValue: "旧" },
        { name: "size", label: "尺寸" }
      ]
    });
    const newMeta = meta({
      propConfigs: [
        { name: "title", label: "标题", defaultValue: "新" },
        { name: "size", label: "尺寸", type: "input" }
      ]
    });
    const result = diffOnlineMeta(oldMeta, newMeta);
    const group = result.groups.find(item => item.key === "propConfigs");
    expect(group).toBeTruthy();
    expect(group!.entries).toHaveLength(2);
    expect(group!.entries[0]).toMatchObject({
      label: "属性配置[title] · 默认值",
      status: "modified",
      oldValue: "旧",
      newValue: "新"
    });
    expect(group!.entries[1]).toMatchObject({
      label: "属性配置[size] · 类型",
      status: "added",
      newValue: "input"
    });
    expect(result.modified).toBe(1);
    expect(result.added).toBe(1);
  });

  it("属性配置新增与删除各计一行", () => {
    const oldMeta = meta({ propConfigs: [{ name: "size", label: "尺寸" }] });
    const newMeta = meta({ propConfigs: [{ name: "title", label: "标题" }] });
    const result = diffOnlineMeta(oldMeta, newMeta);
    expect(result.added).toBe(1);
    expect(result.removed).toBe(1);
    const labels = result.groups[0].entries.map(entry => `${entry.status}:${entry.label}`);
    expect(labels).toContain("added:属性配置[title]");
    expect(labels).toContain("removed:属性配置[size]");
  });

  it("事件参数逐项比对", () => {
    const oldMeta = meta({ eventConfigs: [{ name: "change", label: "值变化" }] });
    const newMeta = meta({
      eventConfigs: [
        {
          name: "change",
          label: "值变化",
          params: [{ name: "value", type: "string", description: "当前输入值" }]
        }
      ]
    });
    const result = diffOnlineMeta(oldMeta, newMeta);
    expect(result.added).toBe(1);
    expect(result.groups[0].entries[0].label).toBe("事件配置[change] · 参数[value]");
  });

  it("数组顺序变化不计差异", () => {
    const oldMeta = meta({ platform: ["pc", "mobile"], propConfigs: [{ name: "a" }, { name: "b" }] });
    const newMeta = meta({ platform: ["mobile", "pc"], propConfigs: [{ name: "b" }, { name: "a" }] });
    expect(diffOnlineMeta(oldMeta, newMeta).total).toBe(0);
  });

  it("平台与容器分组独立展示", () => {
    const result = diffOnlineMeta(meta({ platform: ["pc"] }), meta({ platform: ["mobile"], isContainer: true }));
    const group = result.groups.find(item => item.key === "basic");
    expect(group).toBeTruthy();
    expect(group!.entries.map(entry => entry.label)).toEqual(["适用平台", "是否为容器"]);
  });

  it("未知键归入其他分组", () => {
    const result = diffOnlineMeta(meta({ foo: 1 }), meta({ foo: 2 }));
    expect(result.groups[0].key).toBe("other");
    expect(result.groups[0].entries[0]).toMatchObject({ label: "foo", oldValue: 1, newValue: 2 });
  });

  it("非法 JSON 按空对象处理，不抛错", () => {
    expect(() => diffOnlineMeta("{", "{}")).not.toThrow();
    expect(diffOnlineMeta("{", "{}").total).toBe(0);
    expect(diffOnlineMeta(undefined, null).total).toBe(0);
  });
});
