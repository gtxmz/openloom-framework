/**
 * 流程表单字段权限纯逻辑单测。
 *
 * 锁定四档折算（REQUIRED 可写、READONLY/HIDDEN 不可写）、子表行/列权限、
 * 提交载荷裁剪与明细必填校验口径——PC 与移动端共用同一实现，任何漂移都会同时影响两端。
 */
import { describe, expect, it } from "vitest";
import type { ComponentSchema } from "@/components/designer/types";
import {
  applyFieldPermToSchema,
  buildFieldPermSnapshot,
  collectUnsupportedRequired,
  editableForSubmitByPerm,
  filterSubRowsForSubmit,
  isFieldDisabledByPerm,
  isFieldHiddenByPerm,
  isEmptyFormValue,
  isFieldWritableByPerm,
  resolveRequiredByPerm,
  validateSubTableRequired,
  type FieldPermContext
} from "@/utils/flowFormPerm";

/** 构造求值上下文 */
function makeCtx(overrides: Partial<FieldPermContext> = {}): FieldPermContext {
  return {
    mode: "task",
    perm: { mode: "READONLY", rules: [] },
    roleCodes: [],
    ctx: {},
    types: {},
    ...overrides
  };
}

/** 主表字段组件 */
function input(field: string, required = false): ComponentSchema {
  return { id: `c_${field}`, type: "input", field, input: true, props: { required } };
}

/** 子表容器组件 */
function dynamicRows(field: string, columns: { field: string; label: string }[]): ComponentSchema {
  return {
    id: `t_${field}`,
    type: "dynamicRows",
    field,
    props: { columns },
    children: columns.map(col => ({ id: `cc_${col.field}`, type: "input", field: col.field, input: true, props: {} }))
  };
}

describe("resolveRequiredByPerm", () => {
  it("未启用权限：沿用设计期必填（发起/任务/草稿/详情一致）", () => {
    expect(resolveRequiredByPerm(false, null, true)).toBe(true);
    expect(resolveRequiredByPerm(false, "REQUIRED", true)).toBe(true);
    expect(resolveRequiredByPerm(false, "EDITABLE", false)).toBe(false);
  });

  it("启用权限：设计期必填与节点 REQUIRED 取并集", () => {
    expect(resolveRequiredByPerm(true, "REQUIRED", false)).toBe(true);
    expect(resolveRequiredByPerm(true, "EDITABLE", true)).toBe(true);
    expect(resolveRequiredByPerm(true, "READONLY", true)).toBe(true);
    expect(resolveRequiredByPerm(true, "EDITABLE", false)).toBe(false);
    expect(resolveRequiredByPerm(true, null, true)).toBe(true);
  });

  it("隐藏字段仍计算必填（组件已被隐藏，不参与渲染与提交）", () => {
    expect(resolveRequiredByPerm(true, "HIDDEN", true)).toBe(true);
    expect(resolveRequiredByPerm(true, "HIDDEN", false)).toBe(false);
  });
});

describe("isFieldDisabledByPerm / isFieldHiddenByPerm", () => {
  it("详情全禁", () => {
    expect(isFieldDisabledByPerm(makeCtx({ mode: "detail" }), "a")).toBe(true);
  });

  it("任务未启用权限时回落服务端可编辑白名单", () => {
    const ctx = makeCtx({ perm: null });
    expect(isFieldDisabledByPerm(ctx, "a", new Set(["a"]))).toBe(false);
    expect(isFieldDisabledByPerm(ctx, "b", new Set(["a"]))).toBe(true);
  });

  it("READONLY/HIDDEN 禁用且 HIDDEN 隐藏；REQUIRED 可写且不隐藏", () => {
    const perm = { mode: "READONLY" as const, rules: [{ fieldKey: "a", perm: "REQUIRED" as const }, { fieldKey: "b", perm: "READONLY" as const }] };
    const ctx = makeCtx({ perm });
    expect(isFieldDisabledByPerm(ctx, "a")).toBe(false);
    expect(isFieldDisabledByPerm(ctx, "b")).toBe(true);
    expect(isFieldHiddenByPerm(ctx, "a")).toBe(false);

    const hiddenCtx = makeCtx({ perm: { mode: "READONLY", rules: [{ fieldKey: "c", perm: "HIDDEN" }] } });
    expect(isFieldHiddenByPerm(hiddenCtx, "c")).toBe(true);
    expect(isFieldHiddenByPerm(makeCtx({ mode: "detail", perm: { mode: "READONLY", rules: [{ fieldKey: "c", perm: "HIDDEN" }] } }), "c")).toBe(false);
  });

  it("isFieldWritableByPerm 仅 REQUIRED/EDITABLE 可写", () => {
    expect(isFieldWritableByPerm("REQUIRED")).toBe(true);
    expect(isFieldWritableByPerm("EDITABLE")).toBe(true);
    expect(isFieldWritableByPerm("READONLY")).toBe(false);
    expect(isFieldWritableByPerm("HIDDEN")).toBe(false);
    expect(isFieldWritableByPerm(null)).toBe(false);
  });
});

describe("buildFieldPermSnapshot", () => {
  it("未启用字段权限返回 null", () => {
    expect(buildFieldPermSnapshot(makeCtx({ perm: null }), [])).toBeNull();
  });

  it("主表字段四档与子表行/列权限一并登记", () => {
    const perm = {
      mode: "READONLY" as const,
      rules: [
        { fieldKey: "a", perm: "EDITABLE" as const },
        { fieldKey: "items$col1", perm: "REQUIRED" as const }
      ]
    };
    const snapshot = buildFieldPermSnapshot(makeCtx({ perm }), [{ fieldKey: "a" }, { fieldKey: "b" }], [
      dynamicRows("items", [
        { field: "col1", label: "列1" },
        { field: "col2", label: "列2" }
      ])
    ]);
    expect(snapshot?.fields).toEqual({ a: "EDITABLE", b: "READONLY" });
    const table = snapshot?.tables.items;
    expect(table?.perm).toBe("READONLY");
    // 整表只读 → 行权限全禁
    expect(table?.rowPerm).toEqual({ create: false, update: false, delete: false });
    expect(table?.columns.col1).toEqual({ perm: "REQUIRED", required: true });
    expect(table?.columns.col2).toEqual({ perm: "READONLY", required: false });
    expect(table?.columnLabels).toEqual({ col1: "列1", col2: "列2" });
  });

  it("整表可写时行权限按规则推导，显式 rowPerm 优先", () => {
    const perm = {
      mode: "EDITABLE" as const,
      rules: [{ fieldKey: "items", perm: "EDITABLE" as const, rowPerm: { update: false } }]
    };
    const snapshot = buildFieldPermSnapshot(makeCtx({ perm }), [], [dynamicRows("items", [{ field: "col1", label: "列1" }])]);
    expect(snapshot?.tables.items.rowPerm).toEqual({ create: true, update: false, delete: true });
  });

  it("列定义缺失但列组件已绑定字段时兜底登记", () => {
    const container: ComponentSchema = {
      id: "t_items",
      type: "dynamicRows",
      field: "items",
      props: { columns: [] },
      children: [{ id: "cc_x", type: "input", field: "x", input: true, props: {} }]
    };
    const perm = { mode: "EDITABLE" as const, rules: [{ fieldKey: "items$x", perm: "HIDDEN" as const }] };
    const snapshot = buildFieldPermSnapshot(makeCtx({ perm }), [], [container]);
    expect(snapshot?.tables.items.columns.x).toEqual({ perm: "HIDDEN", required: false });
    expect(snapshot?.tables.items.columnLabels.x).toBe("x");
  });
});

describe("applyFieldPermToSchema", () => {
  it("任务模式：REQUIRED 可写必填、READONLY 只读、HIDDEN 隐藏", () => {
    const components = [input("a"), input("b"), input("c")];
    const perm = {
      mode: "READONLY" as const,
      rules: [
        { fieldKey: "a", perm: "REQUIRED" as const },
        { fieldKey: "b", perm: "READONLY" as const },
        { fieldKey: "c", perm: "HIDDEN" as const }
      ]
    };
    const ctx = makeCtx({ perm });
    applyFieldPermToSchema(components, buildFieldPermSnapshot(ctx, [{ fieldKey: "a" }, { fieldKey: "b" }, { fieldKey: "c" }], components), {
      permCtx: ctx,
      billNoFields: new Set<string>()
    });
    expect(components[0].props).toMatchObject({ disabled: false, required: true });
    expect(components[0].props?.readonly).toBeUndefined();
    // READONLY 落只读语义（readonly=true + disabled=false），不再灰化
    expect(components[1].props).toMatchObject({ readonly: true, disabled: false, required: false });
    expect(components[2].hidden).toBe(true);
    expect(components[2].props).toMatchObject({ readonly: true, disabled: false });
  });

  it("详情模式：主表字段与明细容器均落只读（不落禁用）", () => {
    const components = [input("a"), dynamicRows("items", [{ field: "col1", label: "列1" }])];
    const ctx = makeCtx({ mode: "detail", perm: null });
    applyFieldPermToSchema(components, null, { permCtx: ctx, billNoFields: new Set() });
    expect(components[0].props).toMatchObject({ readonly: true, disabled: false });
    expect(components[1].props).toMatchObject({ readonly: true, disabled: false });
  });

  it("单据号/任务态流程标题落只读；发起态流程标题可写", () => {
    const components = [input("billNo"), input("flowTitle")];
    const ctx = makeCtx({ mode: "task", perm: { mode: "EDITABLE", rules: [] } });
    applyFieldPermToSchema(components, buildFieldPermSnapshot(ctx, [{ fieldKey: "billNo" }, { fieldKey: "flowTitle" }], components), {
      permCtx: ctx,
      billNoFields: new Set(["billNo"]),
      flowTitleField: "flowTitle"
    });
    expect(components[0].props).toMatchObject({ readonly: true, disabled: false });
    expect(components[1].props).toMatchObject({ readonly: true, disabled: false });

    const createComponents = [input("flowTitle")];
    const createCtx = makeCtx({ mode: "create", perm: { mode: "EDITABLE", rules: [] } });
    applyFieldPermToSchema(createComponents, buildFieldPermSnapshot(createCtx, [{ fieldKey: "flowTitle" }], createComponents), {
      permCtx: createCtx,
      billNoFields: new Set<string>(),
      flowTitleField: "flowTitle"
    });
    expect(createComponents[0].props?.disabled).toBe(false);
    expect(createComponents[0].props?.readonly).toBeUndefined();
  });

  it("明细容器写 __rowPerm/__columnPerms，列组件按列四档打标", () => {
    const container = dynamicRows("items", [
      { field: "col1", label: "列1" },
      { field: "col2", label: "列2" }
    ]);
    const components = [container];
    const perm = {
      mode: "EDITABLE" as const,
      rules: [
        { fieldKey: "items$col1", perm: "REQUIRED" as const },
        { fieldKey: "items$col2", perm: "HIDDEN" as const }
      ]
    };
    const ctx = makeCtx({ perm });
    applyFieldPermToSchema(components, buildFieldPermSnapshot(ctx, [], components), { permCtx: ctx, billNoFields: new Set() });
    expect(container.props?.__rowPerm).toEqual({ create: true, update: true, delete: true });
    expect(container.props?.__columnPerms?.col1).toEqual({ perm: "REQUIRED", required: true });
    expect(container.children?.[0].props).toMatchObject({ disabled: false, required: true });
    expect(container.children?.[1].hidden).toBe(true);
    expect(container.children?.[1].props).toMatchObject({ readonly: true, disabled: false, required: false });
  });

  it("明细整表只读：列回落只读打标，容器本身也落只读", () => {
    const container = dynamicRows("items", [{ field: "col1", label: "列1" }]);
    const components = [container];
    const ctx = makeCtx({ mode: "task", perm: { mode: "READONLY", rules: [] } });
    applyFieldPermToSchema(components, buildFieldPermSnapshot(ctx, [], components), { permCtx: ctx, billNoFields: new Set() });
    expect(container.props).toMatchObject({ readonly: true, disabled: false });
    expect(container.children?.[0].props).toMatchObject({ readonly: true, disabled: false });
  });

  it("详情视图无权限快照时明细容器整体只读", () => {
    const container = dynamicRows("items", [{ field: "col1", label: "列1" }]);
    const ctx = makeCtx({ mode: "detail", perm: null });
    applyFieldPermToSchema([container], null, { permCtx: ctx, billNoFields: new Set() });
    expect(container.props).toMatchObject({ readonly: true, disabled: false });
  });

  it("通用具名插槽内的字段纳入四档判定与打标", () => {
    const container: ComponentSchema = {
      id: "slot_container",
      type: "x-online-slot-card",
      props: {},
      slots: { default: [input("a"), input("b")] }
    };
    const components = [container];
    const perm = {
      mode: "READONLY" as const,
      rules: [
        { fieldKey: "a", perm: "READONLY" as const },
        { fieldKey: "b", perm: "REQUIRED" as const }
      ]
    };
    const ctx = makeCtx({ perm });
    applyFieldPermToSchema(
      components,
      buildFieldPermSnapshot(ctx, [{ fieldKey: "a" }, { fieldKey: "b" }], components),
      { permCtx: ctx, billNoFields: new Set() }
    );
    expect(container.slots?.default?.[0].props).toMatchObject({ readonly: true, disabled: false, required: false });
    expect(container.slots?.default?.[1].props).toMatchObject({ disabled: false, required: true });
  });

  it("在线明细容器（props.__ownedTable）按子表下发行/列权限", () => {
    const container: ComponentSchema = {
      id: "online_detail",
      type: "x-online-detail",
      field: "items",
      props: { __ownedTable: true, columns: [{ field: "col1", label: "列1" }] },
      slots: { default: [input("col1")] }
    };
    const components = [container];
    const perm = {
      mode: "EDITABLE" as const,
      rules: [{ fieldKey: "items$col1", perm: "READONLY" as const }]
    };
    const ctx = makeCtx({ perm });
    applyFieldPermToSchema(components, buildFieldPermSnapshot(ctx, [], components), {
      permCtx: ctx,
      billNoFields: new Set()
    });
    expect(container.props?.__rowPerm).toEqual({ create: true, update: true, delete: true });
    expect(container.props?.__columnPerms?.col1).toEqual({ perm: "READONLY", required: false });
    expect(container.slots?.default?.[0].props).toMatchObject({ readonly: true, disabled: false, required: false });
  });
});

describe("editableForSubmitByPerm", () => {
  const options = { billNoFields: new Set(["billNo"]), flowTitleField: "flowTitle", editableFields: new Set(["a"]) };

  it("系统字段：单据号恒不提交；流程标题仅发起/流程编辑提交", () => {
    expect(editableForSubmitByPerm(makeCtx({ mode: "create", perm: null }), "billNo", options)).toBe(false);
    expect(editableForSubmitByPerm(makeCtx({ mode: "create", perm: null }), "flowTitle", options)).toBe(true);
    expect(editableForSubmitByPerm(makeCtx({ mode: "flowEdit", perm: null }), "flowTitle", options)).toBe(true);
    expect(editableForSubmitByPerm(makeCtx({ mode: "task", perm: null }), "flowTitle", options)).toBe(false);
  });

  it("任务未启用权限回落白名单；详情不提交", () => {
    expect(editableForSubmitByPerm(makeCtx({ mode: "task", perm: null }), "a", options)).toBe(true);
    expect(editableForSubmitByPerm(makeCtx({ mode: "task", perm: null }), "b", options)).toBe(false);
    expect(editableForSubmitByPerm(makeCtx({ mode: "detail", perm: null }), "a", options)).toBe(false);
  });

  it("启用权限后按四档判定（REQUIRED/EDITABLE 才提交）", () => {
    const perm = { mode: "READONLY" as const, rules: [{ fieldKey: "a", perm: "REQUIRED" as const }] };
    expect(editableForSubmitByPerm(makeCtx({ perm }), "a", options)).toBe(true);
    expect(editableForSubmitByPerm(makeCtx({ perm }), "b", options)).toBe(false);
  });
});

describe("filterSubRowsForSubmit", () => {
  const table = {
    label: "明细",
    perm: "EDITABLE" as const,
    rowPerm: { create: true, update: true, delete: true },
    columns: { a: { perm: "READONLY" as const, required: false }, b: { perm: "REQUIRED" as const, required: true } },
    columnLabels: { a: "列1", b: "列2" }
  };

  it("未启用权限原样返回", () => {
    const rows = [{ a: 1 }];
    expect(filterSubRowsForSubmit(rows, table, false)).toBe(rows);
  });

  it("剔除只读/隐藏列并保留未配置列与 id", () => {
    expect(filterSubRowsForSubmit([{ id: 9, a: 1, b: 2, extra: "x" }], table, true)).toEqual([{ id: 9, b: 2, extra: "x" }]);
  });

  it("update=false 时已保存行只保留 id，新行仍需裁剪", () => {
    const locked = { ...table, rowPerm: { create: true, update: false, delete: true } };
    expect(filterSubRowsForSubmit([{ id: 9, a: 1, b: 2 }, { a: 1, b: 2 }], locked, true)).toEqual([{ id: 9 }, { b: 2 }]);
  });

  it("整表不可写时清空明细", () => {
    expect(filterSubRowsForSubmit([{ a: 1 }], { ...table, perm: "READONLY" as const }, true)).toEqual([]);
  });
});

describe("validateSubTableRequired", () => {
  it("无快照直接通过", () => {
    expect(validateSubTableRequired(null, {})).toBeNull();
  });

  it("整表 REQUIRED 至少一行；列 REQUIRED 逐行判空", () => {
    const snapshot = {
      fields: {},
      tables: {
        items: {
          label: "明细",
          perm: "REQUIRED" as const,
          rowPerm: { create: true, update: true, delete: true },
          columns: { col1: { perm: "REQUIRED" as const, required: true } },
          columnLabels: { col1: "列1" }
        }
      }
    };
    expect(validateSubTableRequired(snapshot, {})).toBe("明细表[明细]至少需要一行");
    expect(validateSubTableRequired(snapshot, { items: [{ col1: "" }] })).toBe("明细表[明细]第1行[列1]必填");
    expect(validateSubTableRequired(snapshot, { items: [{ col1: "值" }] })).toBeNull();
  });

  it("锁定行跳过必填（update=false 的已保存行）", () => {
    const snapshot = {
      fields: {},
      tables: {
        items: {
          label: "明细",
          perm: "EDITABLE" as const,
          rowPerm: { create: true, update: false, delete: true },
          columns: { col1: { perm: "REQUIRED" as const, required: true } },
          columnLabels: { col1: "列1" }
        }
      }
    };
    expect(validateSubTableRequired(snapshot, { items: [{ id: 1, col1: "" }] })).toBeNull();
    expect(validateSubTableRequired(snapshot, { items: [{ col1: "" }] })).toBe("明细表[明细]第1行[列1]必填");
  });

  it("HIDDEN/READONLY 整表不参与校验", () => {
    const snapshot = {
      fields: {},
      tables: {
        items: {
          label: "明细",
          perm: "READONLY" as const,
          rowPerm: { create: false, update: false, delete: false },
          columns: { col1: { perm: "REQUIRED" as const, required: true } },
          columnLabels: { col1: "列1" }
        }
      }
    };
    expect(validateSubTableRequired(snapshot, { items: [] })).toBeNull();
  });
});

describe("isEmptyFormValue", () => {
  it("空白串/空数组/null 视为空，false 与 0 合法", () => {
    expect(isEmptyFormValue(null)).toBe(true);
    expect(isEmptyFormValue("   ")).toBe(true);
    expect(isEmptyFormValue([])).toBe(true);
    expect(isEmptyFormValue(false)).toBe(false);
    expect(isEmptyFormValue(0)).toBe(false);
  });
});

describe("collectUnsupportedRequired", () => {
  it("仅收集无移动渲染器的必填输入控件，跳过隐藏项与明细列定义", () => {
    const components: ComponentSchema[] = [
      { id: "1", type: "input", field: "a", input: true, label: "标题", props: { required: true } },
      { id: "2", type: "colorPicker", field: "b", input: true, label: "主题色", props: { required: true } },
      { id: "3", type: "input", field: "c", input: true, label: "隐藏项", props: { required: true }, hidden: true },
      {
        id: "4",
        type: "dynamicRows",
        field: "items",
        input: true,
        children: [{ id: "4-1", type: "rate", field: "col1", input: true, label: "评分列", props: { required: true } }]
      }
    ];
    expect(collectUnsupportedRequired(components, type => type !== "colorPicker")).toEqual(["主题色"]);
  });
});
