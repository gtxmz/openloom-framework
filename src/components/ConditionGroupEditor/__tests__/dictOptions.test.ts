/**
 * 数据字典选项工具的单测。
 *
 * 覆盖 dictOptions.ts 的共享契约：平面/树形选项输出（enable 过滤、parentId 建树）、
 * dictLabel 值翻译、dictIsTree 形态判定，以及同 dictId 并发的请求合流（防重入）。
 * 模块级缓存是单例，各用例使用互不相同的 dictId 避免缓存串扰。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const apiState = vi.hoisted(() => ({
  itemCalls: [] as string[],
  metaCalls: [] as string[],
  itemResp: new Map<string, () => Promise<any>>(),
  metaResp: new Map<string, () => Promise<any>>()
}));

vi.mock("@/api/modules/system/dict", () => ({
  dyDictApi: () => ({
    getItemListById: (dictId: string) => {
      apiState.itemCalls.push(dictId);
      const handler = apiState.itemResp.get(dictId);
      return handler ? handler() : Promise.resolve({ data: [] });
    },
    getById: (dictId: string) => {
      apiState.metaCalls.push(dictId);
      const handler = apiState.metaResp.get(dictId);
      return handler ? handler() : Promise.resolve({ data: null });
    }
  })
}));

import {
  dictItems,
  dictLabel,
  dictMeta,
  dictOptions,
  dictRuntimeOptions,
  dictRuntimeTreeOptions,
  dictTreeOptions,
  dictIsTree,
  loadDictItems,
  loadDictMeta
} from "../dictOptions";

/** 构造字典项（id/value/name/enable 必填，parentId 可选） */
function item(id: string, value: string, name: string, parentId?: string, enable = true): DictItemVO {
  return { id, dictId: "x", value, name, parentId, sort: 0, enable } as DictItemVO;
}

/** 等待一次微任务队列让 mock promise 落地 */
function flush(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 0));
}

beforeEach(() => {
  apiState.itemCalls.length = 0;
  apiState.metaCalls.length = 0;
  apiState.itemResp.clear();
  apiState.metaResp.clear();
});

describe("dictOptions / dictItems", () => {
  it("平面输出 {label,value}，过滤未启用项；dictItems 保留原始列表", async () => {
    apiState.itemResp.set("D-OPT", () =>
      Promise.resolve({
        data: [item("a", "1", "选项一"), item("b", "2", "选项二", undefined, false)]
      })
    );
    await loadDictItems("D-OPT");
    expect(dictOptions("D-OPT")).toEqual([{ label: "选项一", value: "1" }]);
    expect(dictItems("D-OPT")).toHaveLength(2);
  });

  it("未加载完成前返回空数组并触发一次加载", () => {
    apiState.itemResp.set("D-LAZY", () => Promise.resolve({ data: [item("a", "1", "懒加载项")] }));
    expect(dictItems("D-LAZY")).toEqual([]);
    expect(apiState.itemCalls.filter(id => id === "D-LAZY")).toHaveLength(1);
  });

  it("请求失败缓存空数组，后续不再重复请求", async () => {
    apiState.itemResp.set("D-FAIL", () => Promise.reject(new Error("boom")));
    const p = loadDictItems("D-FAIL");
    await expect(p).resolves.toBeUndefined();
    expect(dictItems("D-FAIL")).toEqual([]);
    expect(apiState.itemCalls.filter(id => id === "D-FAIL")).toHaveLength(1);
  });
});

describe("dictTreeOptions", () => {
  it("按 parentId 建树并过滤未启用项（子项随父禁用一并剔除）", async () => {
    apiState.itemResp.set("D-TREE", () =>
      Promise.resolve({
        data: [
          item("a", "1", "一级A"),
          item("b", "1-1", "子B", "a"),
          item("c", "1-1-1", "孙C", "b", false),
          item("d", "2", "一级D", undefined, false),
          item("e", "3", "游离项", "missing-parent")
        ]
      })
    );
    await loadDictItems("D-TREE");
    expect(dictTreeOptions("D-TREE")).toEqual([
      {
        label: "一级A",
        value: "1",
        children: [{ label: "子B", value: "1-1" }]
      },
      { label: "游离项", value: "3" }
    ]);
  });
});

describe("dictLabel", () => {
  it("命中平面与树形子项均返回名称，未命中返回 undefined", async () => {
    apiState.itemResp.set("D-LABEL", () =>
      Promise.resolve({
        data: [item("a", "1", "一级A"), item("b", "1-1", "子B", "a")]
      })
    );
    await loadDictItems("D-LABEL");
    expect(dictLabel("D-LABEL", "1")).toBe("一级A");
    expect(dictLabel("D-LABEL", "1-1")).toBe("子B");
    expect(dictLabel("D-LABEL", "none")).toBeUndefined();
    expect(dictLabel("D-LABEL", "")).toBeUndefined();
    expect(dictLabel(undefined, "1")).toBeUndefined();
  });

  it("数字值按字符串比较", async () => {
    apiState.itemResp.set("D-NUM", () => Promise.resolve({ data: [item("a", "10", "十")] }));
    await loadDictItems("D-NUM");
    expect(dictLabel("D-NUM", 10)).toBe("十");
  });
});

describe("dictRuntimeOptions", () => {
  it("过滤停用项；当前值命中的停用项以 disabled 补回且不重复", async () => {
    apiState.itemResp.set("D-RUN1", () =>
      Promise.resolve({
        data: [item("a", "1", "选项一"), item("b", "2", "选项二", undefined, false)]
      })
    );
    await loadDictItems("D-RUN1");
    expect(dictRuntimeOptions("D-RUN1")).toEqual([{ label: "选项一", value: "1" }]);
    const expectWithHistory = [
      { label: "选项一", value: "1" },
      { label: "选项二", value: "2", disabled: true }
    ];
    expect(dictRuntimeOptions("D-RUN1", "2")).toEqual(expectWithHistory);
    // 多值：启用值不重复补，停用值逐个补回
    expect(dictRuntimeOptions("D-RUN1", ["2", "1"])).toEqual(expectWithHistory);
    // 字典中不存在的值不补项
    expect(dictRuntimeOptions("D-RUN1", "none")).toEqual([{ label: "选项一", value: "1" }]);
  });

  it("字典整体停用：不提供可选项，仅回显当前值", async () => {
    apiState.itemResp.set("D-RUN2", () =>
      Promise.resolve({
        data: [item("a", "1", "选项一"), item("b", "2", "选项二")]
      })
    );
    apiState.metaResp.set("D-RUN2", () =>
      Promise.resolve({ data: { id: "D-RUN2", name: "停用字典", tree: false, enable: false } })
    );
    await loadDictItems("D-RUN2");
    await loadDictMeta("D-RUN2");
    expect(dictRuntimeOptions("D-RUN2")).toEqual([]);
    expect(dictRuntimeOptions("D-RUN2", "1")).toEqual([{ label: "选项一", value: "1", disabled: true }]);
  });
});

describe("dictRuntimeTreeOptions", () => {
  it("停用子项按完整路径回显：祖先保持可选，命中项 disabled", async () => {
    apiState.itemResp.set("D-RUNT1", () =>
      Promise.resolve({
        data: [
          item("a", "1", "一级A"),
          item("b", "1-1", "子B", "a"),
          item("c", "1-1-1", "孙C", "b", false),
          item("d", "2", "一级D")
        ]
      })
    );
    await loadDictItems("D-RUNT1");
    expect(dictRuntimeTreeOptions("D-RUNT1", "1-1-1")).toEqual([
      {
        label: "一级A",
        value: "1",
        children: [
          {
            label: "子B",
            value: "1-1",
            children: [{ label: "孙C", value: "1-1-1", disabled: true }]
          }
        ]
      },
      { label: "一级D", value: "2" }
    ]);
  });

  it("字典整体停用时仅保留当前值路径", async () => {
    apiState.itemResp.set("D-RUNT2", () =>
      Promise.resolve({
        data: [item("a", "1", "一级A"), item("b", "1-1", "子B", "a"), item("d", "2", "一级D")]
      })
    );
    apiState.metaResp.set("D-RUNT2", () =>
      Promise.resolve({ data: { id: "D-RUNT2", name: "停用字典", tree: true, enable: false } })
    );
    await loadDictItems("D-RUNT2");
    await loadDictMeta("D-RUNT2");
    expect(dictRuntimeTreeOptions("D-RUNT2", "1-1")).toEqual([
      {
        label: "一级A",
        value: "1",
        disabled: true,
        children: [{ label: "子B", value: "1-1", disabled: true }]
      }
    ]);
    expect(dictRuntimeTreeOptions("D-RUNT2")).toEqual([]);
  });
});

describe("dictIsTree", () => {
  it("首调返回 false 并触发元数据加载，完成后按 tree 属性判定", async () => {
    apiState.metaResp.set("D-T1", () => Promise.resolve({ data: { id: "D-T1", name: "树字典", tree: true } }));
    apiState.metaResp.set("D-T2", () => Promise.resolve({ data: { id: "D-T2", name: "平字典", tree: false } }));
    expect(dictIsTree("D-T1")).toBe(false);
    await flush();
    expect(dictIsTree("D-T1")).toBe(true);
    expect(dictIsTree("D-T2")).toBe(false);
    expect(dictIsTree(undefined)).toBe(false);
    // 元数据只请求一次
    expect(apiState.metaCalls.filter(id => id === "D-T1")).toHaveLength(1);
  });

  it("元数据请求失败按非树处理且不重复请求", async () => {
    apiState.metaResp.set("D-T3", () => Promise.reject(new Error("boom")));
    expect(dictIsTree("D-T3")).toBe(false);
    await flush();
    expect(dictIsTree("D-T3")).toBe(false);
    expect(apiState.metaCalls.filter(id => id === "D-T3")).toHaveLength(1);
  });
});

describe("并发防重入", () => {
  it("同 dictId 并发只发一次请求，两个 Promise 均等待同一次加载", async () => {
    let resolveItem!: (v: any) => void;
    apiState.itemResp.set(
      "D-DEDUP",
      () =>
        new Promise(r => {
          resolveItem = r;
        })
    );
    const p1 = loadDictItems("D-DEDUP");
    const p2 = loadDictItems("D-DEDUP");
    expect(apiState.itemCalls.filter(id => id === "D-DEDUP")).toHaveLength(1);
    resolveItem({ data: [item("a", "1", "去重项")] });
    await Promise.all([p1, p2]);
    expect(dictOptions("D-DEDUP")).toEqual([{ label: "去重项", value: "1" }]);
    // 加载完成后命中缓存，不再请求
    expect(loadDictItems("D-DEDUP")).toBeNull();
    expect(apiState.itemCalls.filter(id => id === "D-DEDUP")).toHaveLength(1);
  });
});

describe("loadDictMeta / dictMeta", () => {
  it("loadDictMeta 返回元数据并缓存，重复调用不再请求", async () => {
    apiState.metaResp.set("D-M1", () => Promise.resolve({ data: { id: "D-M1", name: "树字典", tree: true } }));
    const meta = await loadDictMeta("D-M1");
    expect(meta?.tree).toBe(true);
    const cached = await loadDictMeta("D-M1");
    expect(cached).toStrictEqual(meta);
    expect(apiState.metaCalls.filter(id => id === "D-M1")).toHaveLength(1);
  });

  it("同 dictId 并发合流为一次请求，两个 Promise 拿到同一结果", async () => {
    let resolveMeta!: (v: any) => void;
    apiState.metaResp.set(
      "D-M2",
      () =>
        new Promise(r => {
          resolveMeta = r;
        })
    );
    const p1 = loadDictMeta("D-M2");
    const p2 = loadDictMeta("D-M2");
    expect(apiState.metaCalls.filter(id => id === "D-M2")).toHaveLength(1);
    resolveMeta({ data: { id: "D-M2", name: "平字典", tree: false } });
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe(r2);
    expect(r1?.tree).toBe(false);
    expect(dictMeta("D-M2")?.tree).toBe(false);
  });

  it("加载失败返回 null 并缓存，后续不再重复请求", async () => {
    apiState.metaResp.set("D-M3", () => Promise.reject(new Error("boom")));
    await expect(loadDictMeta("D-M3")).resolves.toBeNull();
    expect(dictMeta("D-M3")).toBeNull();
    expect(apiState.metaCalls.filter(id => id === "D-M3")).toHaveLength(1);
  });

  it("dictMeta 三态：加载中 undefined，就绪返回元数据", async () => {
    let resolveMeta!: (v: any) => void;
    apiState.metaResp.set(
      "D-M4",
      () =>
        new Promise(r => {
          resolveMeta = r;
        })
    );
    expect(dictMeta("D-M4")).toBeUndefined();
    resolveMeta({ data: { id: "D-M4", name: "树字典", tree: true } });
    await flush();
    expect(dictMeta("D-M4")?.tree).toBe(true);
    expect(dictMeta(undefined)).toBeUndefined();
  });

  it("loadDictMeta(undefined) 直接返回 null", async () => {
    await expect(loadDictMeta(undefined)).resolves.toBeNull();
    expect(apiState.metaCalls).toHaveLength(0);
  });
});
