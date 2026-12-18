/**
 * 明细行公共逻辑单测（PC 动态行 / 移动卡片列表 / 移动动态行共用）。
 *
 * 覆盖行/列权限派生、单元格 schema 覆盖优先级、复制行丢弃 id、
 * 必填校验量词，以及行列表 hook 的增删复制、remove 异常中止与事件触发。
 */
import { describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import {
  buildCellSchema,
  buildCopyRow,
  useRowColumnPerms,
  useRowList,
  validateRows
} from "@/components/designer/materials/hooks/useSubTableRows";
import type { ComponentSchema } from "@/components/designer/types";

/** 构造明细容器 schema */
function container(props: Record<string, any> = {}): ComponentSchema {
  return { id: "t1", type: "dynamicRows", field: "items", props };
}

describe("useRowColumnPerms", () => {
  it("无权限数据时全放开", () => {
    const perms = useRowColumnPerms(() => container());
    expect(perms.canCreateRow.value).toBe(true);
    expect(perms.canDeleteRow.value).toBe(true);
    expect(perms.isColumnWritable("a")).toBe(true);
    expect(perms.isColumnHidden("a")).toBe(false);
    expect(perms.isRowLocked({ id: 1 })).toBe(false);
  });

  it("行权限 create/delete 关闭后不可新增/删除", () => {
    const perms = useRowColumnPerms(() => container({ __rowPerm: { create: false, update: true, delete: false } }));
    expect(perms.canCreateRow.value).toBe(false);
    expect(perms.canDeleteRow.value).toBe(false);
  });

  it("列四档：REQUIRED/EDITABLE 可写，READONLY/HIDDEN 不可写，HIDDEN 隐藏", () => {
    const perms = useRowColumnPerms(() =>
      container({
        __columnPerms: {
          a: { perm: "REQUIRED" },
          b: { perm: "EDITABLE" },
          c: { perm: "READONLY" },
          d: { perm: "HIDDEN" }
        }
      })
    );
    expect(perms.isColumnWritable("a")).toBe(true);
    expect(perms.isColumnWritable("b")).toBe(true);
    expect(perms.isColumnWritable("c")).toBe(false);
    expect(perms.isColumnWritable("d")).toBe(false);
    expect(perms.isColumnHidden("d")).toBe(true);
    // 未配置的列视为可写
    expect(perms.isColumnWritable("e")).toBe(true);
  });

  it("update=false 仅锁定已保存行（有 id），新行仍可填写", () => {
    const perms = useRowColumnPerms(() => container({ __rowPerm: { create: true, update: false, delete: true } }));
    expect(perms.isPersistedRow({ id: 1 })).toBe(true);
    expect(perms.isPersistedRow({ id: "" })).toBe(false);
    expect(perms.isRowLocked({ id: 1 })).toBe(true);
    expect(perms.isRowLocked({ name: "新行" })).toBe(false);
  });
});

describe("buildCellSchema", () => {
  const child: ComponentSchema = { id: "c1", type: "input", field: "a", input: true, props: { required: true } };

  it("无覆盖时原样返回（保留 label）", () => {
    expect(buildCellSchema(child, {})).toEqual(child);
    expect(buildCellSchema(child, { columnLocked: false, rowLocked: false })).toEqual(child);
  });

  it("卡片列表清空 label 避免重复标题", () => {
    expect(buildCellSchema(child, { label: "" }).label).toBe("");
  });

  it("列只读：落 readonly=true / disabled=false，脚本不能解锁", () => {
    const locked = buildCellSchema(child, { columnLocked: true, override: { disabled: false, readonly: false } });
    expect(locked.props).toMatchObject({ readonly: true, disabled: false, required: false });
  });

  it("行锁定：保持禁用灰化（disabled=true + readonly=true），脚本不能解锁", () => {
    const locked = buildCellSchema(child, { rowLocked: true, override: { disabled: false, readonly: false } });
    expect(locked.props).toMatchObject({ disabled: true, readonly: true, required: false });
  });

  it("列只读与行锁定同时命中：以行锁定为准（保持禁用）", () => {
    const locked = buildCellSchema(child, { columnLocked: true, rowLocked: true });
    expect(locked.props).toMatchObject({ disabled: true, readonly: true, required: false });
  });

  it("脚本覆盖：disabled/readonly 按设置值生效", () => {
    const overridden = buildCellSchema(child, { override: { disabled: true } });
    expect(overridden.props).toMatchObject({ disabled: true, required: true });
    expect(overridden.props?.readonly).toBeUndefined();
  });
});

describe("buildCopyRow", () => {
  it("只复制可写列（不可写列保留新行默认值），丢弃 id，未声明列原样保留", () => {
    const copy = buildCopyRow({ id: 9, a: 1, b: 2, extra: "x" }, { a: "", b: "" }, key => key === "a", { a: {}, b: {} });
    expect(copy).toEqual({ a: 1, b: "", extra: "x" });
  });
});

describe("validateRows", () => {
  const columns = [
    { field: "a", label: "列A", required: true },
    { field: "b", label: "列B", required: true }
  ];

  it("按列定义的 required 校验（无权限配置时不再推定全列必填）", () => {
    expect(validateRows({ rows: [{ a: "x", b: "" }], columns, isRowLocked: () => false })).toEqual({
      valid: false,
      message: '第 1 行 "列B" 不能为空'
    });
    expect(
      validateRows({ rows: [{ a: "", b: "" }], columns: [{ field: "a", label: "列A" }], isRowLocked: () => false }).valid
    ).toBe(true);
  });

  it("空白串按空处理，量词可定制", () => {
    expect(
      validateRows({ rows: [{ a: "x", b: "   " }], columns, isRowLocked: () => false, rowNoun: "张卡片" }).message
    ).toBe('第 1 张卡片 "列B" 不能为空');
    expect(validateRows({ rows: [{ a: "x", b: "y" }], columns, isRowLocked: () => false, rowNoun: "张卡片" }).valid).toBe(true);
  });

  it("空数组算空；0 与 false 合法", () => {
    const cols = [
      { field: "a", label: "列A", required: true },
      { field: "b", label: "列B", required: true }
    ];
    expect(validateRows({ rows: [{ a: 0, b: false }], columns: cols, isRowLocked: () => false }).valid).toBe(true);
    expect(validateRows({ rows: [{ a: [], b: "x" }], columns: cols, isRowLocked: () => false }).message).toBe(
      '第 1 行 "列A" 不能为空'
    );
  });

  it("锁定行跳过必填，自定义校验排在最后", () => {
    expect(
      validateRows({
        rows: [{ id: 1, a: "", b: "" }],
        columns,
        isRowLocked: () => true,
        customValidate: () => "自定义不通过"
      })
    ).toEqual({ valid: false, message: "自定义不通过" });
    expect(validateRows({ rows: [], columns, isRowLocked: () => false })).toEqual({ valid: true, message: "" });
  });
});

describe("useRowList", () => {
  /** 构造测试用行列表 */
  function setup(initial: any[] = [], handlers: Record<string, (...args: any[]) => any> = {}) {
    const model = ref<any[]>(initial);
    const emitted: any[] = [];
    const list = useRowList({
      modelValue: () => model.value,
      emitUpdate: value => {
        emitted.push(value);
        model.value = value;
      },
      eventHandlers: () => handlers,
      createEmptyRow: () => ({ a: "", b: "" }),
      copyableFields: () => ["a"]
    });
    return { model, emitted, list };
  }

  it("从 modelValue 初始化行数据", () => {
    const { list } = setup([{ a: 1 }, { a: 2 }]);
    expect(list.rows.value.map(r => r.a)).toEqual([1, 2]);
  });

  it("新增行：末尾/指定位置插入，并触发 add 与 update", async () => {
    const add = vi.fn();
    const { list, emitted } = setup([{ a: 1 }], { add });
    expect(list.addRow()).toBe(true);
    expect(list.addRow({ a: 9 }, 0)).toBe(true);
    await nextTick();
    expect(list.rows.value.map(r => r.a)).toEqual([9, 1, ""]);
    expect(add).toHaveBeenCalledTimes(2);
    expect(emitted.length).toBeGreaterThan(0);
  });

  it("canCreate=false 时不新增", () => {
    const model = ref<any[]>([]);
    const list = useRowList({
      modelValue: () => model.value,
      emitUpdate: () => undefined,
      createEmptyRow: () => ({ a: "" }),
      canCreate: () => false
    });
    expect(list.addRow()).toBe(false);
    expect(list.rows.value).toHaveLength(0);
  });

  it("复制行：插到源行之后且丢弃 id，只带可写列", async () => {
    const { list } = setup([{ id: 1, a: "x", b: "y" }]);
    expect(list.copyRows([list.rows.value[0]])).toBe(true);
    await nextTick();
    expect(list.rows.value).toHaveLength(2);
    expect(list.rows.value[1]).toEqual({ a: "x", b: "" });
  });

  it("删除行触发 remove 事件；异常时中止删除并回调 onError", async () => {
    const remove = vi.fn();
    const onError = vi.fn();
    const { list } = setup([{ id: 1, a: 1 }, { id: 2, a: 2 }], { remove });
    expect(list.deleteRows([list.rows.value[0]])).toBe(true);
    await nextTick();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(list.rows.value).toHaveLength(1);

    const failing = useRowList({
      modelValue: () => [{ id: 3, a: 3 }],
      emitUpdate: () => undefined,
      createEmptyRow: () => ({ a: "" }),
      eventHandlers: () => ({
        remove: () => {
          throw new Error("被引用，不能删除");
        }
      }),
      onError
    });
    expect(failing.deleteRow(failing.rows.value[0])).toBe(false);
    expect(failing.rows.value).toHaveLength(1);
    expect(onError).toHaveBeenCalledWith("remove", expect.any(Error));
  });

  it("setValue 整体替换行数据并回写 modelValue", async () => {
    const { list, model } = setup([{ a: 1 }]);
    list.setValue([{ a: 7 }]);
    await nextTick();
    expect(list.rows.value.map(r => r.a)).toEqual([7]);
    expect(model.value).toEqual([{ a: 7 }]);
  });

  it("单元格更新触发 change（精确 row/field）并过滤事件对象内部属性", async () => {
    const change = vi.fn();
    const { list, emitted } = setup([{ a: 1 }], { change });
    const row = list.rows.value[0];
    list.onCellUpdate(row, "a", 2);
    await nextTick();
    expect(row.a).toBe(2);
    const [rowsArg, rowArg, field, rowIndex] = change.mock.calls[0];
    expect(rowsArg).toHaveLength(1);
    expect(rowArg.a).toBe(2);
    expect(field).toBe("a");
    expect(rowIndex).toBe(0);
    expect(emitted[emitted.length - 1]).toEqual([{ a: 2 }]);
  });

  it("行内数据变化（事件联动）自动回写", async () => {
    const { list, emitted } = setup([{ a: 1 }]);
    list.rows.value[0].a = 5;
    await nextTick();
    expect(emitted.some(value => value[0]?.a === 5)).toBe(true);
  });
});
