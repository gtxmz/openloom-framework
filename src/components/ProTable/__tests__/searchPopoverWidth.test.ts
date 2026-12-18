import { describe, expect, it } from "vitest";
import { resolvePopoverWidth } from "../hooks/searchPopoverWidth";
import type { ColumnProps } from "../interface";

const column = (prop: string, search?: any): ColumnProps<object> => ({ prop, label: prop, search });
const datePicker = (prop: string, type: string) => column(prop, { el: "date-picker", props: { type } });

describe("查询弹层宽度档位", () => {
  it("非范围控件与单个日期走默认 264", () => {
    expect(resolvePopoverWidth([column("name", { el: "input" })])).toBe(264);
    expect(resolvePopoverWidth([column("status", { el: "select" })])).toBe(264);
    expect(resolvePopoverWidth([datePicker("day", "date")])).toBe(264);
    expect(resolvePopoverWidth([datePicker("day", "datetime")])).toBe(264);
  });

  it("日期类范围控件 300", () => {
    for (const type of ["daterange", "monthrange", "quarterrange"]) {
      expect(resolvePopoverWidth([datePicker("range", type)])).toBe(300);
    }
  });

  it("日期时间范围 340", () => {
    expect(resolvePopoverWidth([datePicker("range", "datetimerange")])).toBe(340);
  });

  it("没有查询列时回落到默认宽度", () => {
    expect(resolvePopoverWidth([])).toBe(264);
  });

  it("多列取最宽的一档", () => {
    expect(resolvePopoverWidth([column("name", { el: "input" }), datePicker("day", "daterange")])).toBe(300);
    expect(
      resolvePopoverWidth([datePicker("day", "daterange"), column("name", { el: "input" }), datePicker("time", "datetimerange")])
    ).toBe(340);
    expect(resolvePopoverWidth([datePicker("time", "datetimerange"), datePicker("day", "daterange")])).toBe(340);
  });

  it("非 date-picker 的控件即使 props.type 同名也不扩宽", () => {
    expect(resolvePopoverWidth([column("range", { el: "input", props: { type: "daterange" } })])).toBe(264);
  });
});
