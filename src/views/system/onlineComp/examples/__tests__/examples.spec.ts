/**
 * 在线组件场景示例回归
 * <p>逐个加载手写场景示例，校验元信息与懒加载产物一致，并用真实在线组件编译器
 * （compileOnlineSfc，与保存时同一条链路）验证双端源码均可编译。</p>
 */
import { describe, expect, it } from "vitest";
import { compileOnlineSfc } from "../../../../../components/designer/online/compiler";
import { resolvePlatform } from "../../../../../components/designer/online/utils/platformMode";
import { loadOnlineCompExample, ONLINE_COMP_EXAMPLE_META } from "../index";

function metaOf(example: { meta: string }): Record<string, any> {
  return JSON.parse(example.meta) as Record<string, any>;
}

describe("在线组件场景示例", () => {
  it("元信息与懒加载产物一一对应", async () => {
    for (const meta of ONLINE_COMP_EXAMPLE_META) {
      const example = await loadOnlineCompExample(meta.key);
      expect(example, `缺少示例：${meta.key}`).toBeTruthy();
      expect(example!.name).toBe(meta.name);
      expect(example!.code).toBe(meta.code);
      expect(meta.description.trim().length, `说明为空：${meta.key}`).toBeGreaterThan(0);
      expect(() => metaOf(example!), `元数据不是合法 JSON：${meta.key}`).not.toThrow();
    }
  });

  it("示例 key 与编码全局唯一", () => {
    const keys = ONLINE_COMP_EXAMPLE_META.map(item => item.key);
    expect(new Set(keys).size).toBe(keys.length);
    const codes = ONLINE_COMP_EXAMPLE_META.map(item => item.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("解析出的平台与索引声明一致", async () => {
    for (const meta of ONLINE_COMP_EXAMPLE_META) {
      const example = (await loadOnlineCompExample(meta.key))!;
      expect(resolvePlatform(metaOf(example), example.sourcePc, example.sourceMobile), meta.key).toBe(meta.platform);
    }
  });

  it("双端源码均可通过在线组件编译器", async () => {
    for (const meta of ONLINE_COMP_EXAMPLE_META) {
      const example = (await loadOnlineCompExample(meta.key))!;
      const sources = [example.sourcePc, example.sourceMobile].filter(source => !!source?.trim());
      expect(sources.length, `缺少源码：${meta.key}`).toBeGreaterThan(0);
      for (const source of sources) {
        const artifact = await compileOnlineSfc(source, `example-${meta.key}`);
        expect(artifact.script.length, `编译产物为空：${meta.key}`).toBeGreaterThan(0);
        expect(() => new Function("__VUE__", "__SDK__", artifact.script)).not.toThrow();
      }
    }
  });
});
