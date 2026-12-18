// @vitest-environment jsdom
// 依赖 @/utils 的 handleProp，其在模块顶层初始化 DOMPurify，需要 DOM 环境
import { describe, expect, it } from "vitest";
import { ref } from "vue";
import { isEmptySearchValue, searchDefaultValueOf, searchKeyOf, useSearchDraft } from "../hooks/useSearchDraft";
import type { ColumnProps } from "../interface";

const column = (prop: string, search?: any): ColumnProps<object> => ({ prop, label: prop, search });

describe("ProTable 简约查询草稿", () => {
  it("查询键与搜索控件的绑定口径一致（search.key 优先于 prop）", () => {
    expect(searchKeyOf(column("name", { el: "input" }))).toBe("name");
    expect(searchKeyOf(column("name", { el: "input", key: "userName" }))).toBe("userName");
  });

  it("空值判定：空串、null、undefined、空数组为空；false 与 0 保留", () => {
    expect(isEmptySearchValue(undefined)).toBe(true);
    expect(isEmptySearchValue(null)).toBe(true);
    expect(isEmptySearchValue("")).toBe(true);
    expect(isEmptySearchValue([])).toBe(true);
    expect(isEmptySearchValue(false)).toBe(false);
    expect(isEmptySearchValue(0)).toBe(false);
    expect(isEmptySearchValue([1])).toBe(false);
  });

  it("草稿按当前生效值重建，清空回落到默认值", () => {
    const columns = [column("name", { el: "input", defaultValue: "默认值" }), column("status", { el: "input" })];
    const { draft, openDraft, clearDraft } = useSearchDraft(
      () => columns,
      col => ({ name: "张三" } as Record<string, any>)[col.prop!]
    );

    openDraft();
    expect(draft.name).toBe("张三");
    expect(draft.status).toBe("");

    clearDraft();
    expect(draft.name).toBe("默认值");
    expect(draft.status).toBe("");
  });

  it("默认值支持传入 Ref，取值时解包", () => {
    expect(searchDefaultValueOf(column("range", { el: "date-picker", defaultValue: ref(["2026-01-01"]) }))).toEqual(["2026-01-01"]);
  });
});
