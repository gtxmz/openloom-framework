/**
 * 组件工厂与 AI 节点归一化单测。
 *
 * AI 写节点过去完全绕过物料 defaultSchema，导致业务列表工具栏为空；
 * 这里钉住补齐语义：键缺省才补默认、显式空数组尊重清空、id 冲突重分配后
 * 同步改写子树内的引用（属性与事件代码），根节点 id 由调用方锁定。
 */
import { describe, expect, it } from "vitest";
import "@/components/designer/components";
import { componentRegistry } from "@/components/designer/components/registry";
import type { ComponentSchema } from "../../types";
import { hydrateComponent, instantiateComponent } from "../componentFactory";

/** 递增 id 工厂：断言可预测的重分配结果 */
function seqFactory(prefix = "id"): () => string {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

/** 递归收集子树 id */
function collectIds(node: ComponentSchema, into: string[] = []): string[] {
  into.push(node.id);
  for (const key of ["children", "labelChildren", "headerChildren", "headerRightChildren", "footerChildren"] as const) {
    const children = node[key];
    if (Array.isArray(children)) children.forEach(child => collectIds(child, into));
  }
  return into;
}

describe("instantiateComponent", () => {
  it("按默认 schema 生成节点并给全部子组件分配唯一 id", () => {
    const config = componentRegistry.findVariant("bizTable", "pc")!;
    const node = instantiateComponent(config, { idFactory: seqFactory() });
    expect(node.type).toBe("bizTable");
    expect(node.headerChildren).toHaveLength(5);
    const ids = collectIds(node);
    expect(ids.every(id => !!id)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("按设备合并 platformDefaults：移动端 Excel 表格默认按比例撑满，PC 端保持按设定宽度", () => {
    const config = componentRegistry.findVariant("excelSheet", "pc")!;
    const mobile = instantiateComponent(config, { idFactory: seqFactory(), device: "mobile" });
    const pc = instantiateComponent(config, { idFactory: seqFactory(), device: "pc" });
    expect(mobile.props?.fillMode).toBe("stretch");
    expect(pc.props?.fillMode).toBe("fixed");
  });
});

describe("hydrateComponent", () => {
  it("按平台推断设备补齐 platformDefaults，模型显式值优先", () => {
    const mobile = hydrateComponent({ type: "excelSheet", id: "sheet-1" }, { platform: "mobile", idFactory: seqFactory() });
    expect(mobile.node.props?.fillMode).toBe("stretch");
    const explicit = hydrateComponent(
      { type: "excelSheet", id: "sheet-2", props: { fillMode: "fixed" } },
      { platform: "mobile", idFactory: seqFactory() }
    );
    expect(explicit.node.props?.fillMode).toBe("fixed");
    const pc = hydrateComponent({ type: "excelSheet", id: "sheet-3" }, { platform: "pc", idFactory: seqFactory() });
    expect(pc.node.props?.fillMode).toBe("fixed");
  });

  it("最小节点自动补齐默认工具栏按钮", () => {
    const result = hydrateComponent(
      { type: "bizTable", id: "list-1", props: { businessId: "b1", detailView: { code: "v1", version: 1 } } },
      { platform: "pc", idFactory: seqFactory() }
    );
    expect(result.node.id).toBe("list-1");
    expect(result.appliedDefaults).toEqual([{ key: "headerChildren", count: 5 }]);
    expect(result.node.headerChildren).toHaveLength(5);
    // 默认属性打底 + 模型值覆盖
    expect(result.node.props?.showToolbar).toBe(true);
    expect(result.node.props?.pageSize).toBe(20);
    expect(result.node.props?.businessId).toBe("b1");
    const ids = collectIds(result.node);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("显式空数组尊重清空，不再补默认", () => {
    const result = hydrateComponent(
      { type: "bizTable", id: "list-2", props: { businessId: "b1" }, headerChildren: [] },
      { platform: "pc", idFactory: seqFactory() }
    );
    expect(result.omittedDefaults).toEqual(["headerChildren"]);
    expect(result.appliedDefaults).toEqual([]);
    expect(result.node.headerChildren).toHaveLength(0);
  });

  it("id 与页面已有 id 冲突时重分配，并同步改写子树内的属性与事件引用", () => {
    const result = hydrateComponent(
      {
        type: "bizTable",
        id: "list-3",
        props: { businessId: "b1" },
        headerChildren: [
          {
            type: "button",
            id: "dup",
            props: { containerComponentId: "dup" },
            events: { click: { type: "function", params: { code: 'api.callMethod(dup, "openCreateForm");' } } }
          }
        ]
      },
      { platform: "pc", idFactory: seqFactory(), reservedIds: ["dup"] }
    );
    const remapped = result.idRemap.dup;
    expect(remapped).toBeTruthy();
    const button = result.node.headerChildren![0];
    expect(button.id).toBe(remapped);
    expect(button.props?.containerComponentId).toBe(remapped);
    expect(button.events?.click?.params?.code).toContain(remapped);
    expect(button.events?.click?.params?.code).not.toContain("dup");
  });

  it("forcedRootId 锁定根节点 id，不参与冲突重分配", () => {
    const result = hydrateComponent(
      { type: "bizTable", id: "old-id", props: { businessId: "b1" }, headerChildren: [] },
      { platform: "pc", idFactory: seqFactory(), forcedRootId: "forced-id", reservedIds: ["forced-id"] }
    );
    expect(result.node.id).toBe("forced-id");
    expect(result.idRemap).toEqual({});
  });

  it("未注册类型不补默认，原样返回并给出说明", () => {
    const result = hydrateComponent({ type: "ghost", id: "g1" }, { platform: "pc", idFactory: seqFactory() });
    expect(result.node.type).toBe("ghost");
    expect(result.node.id).toBe("g1");
    expect(result.appliedDefaults).toEqual([]);
    expect(result.notes[0]).toContain("未注册");
  });
});
