import { reactive, unref } from "vue";
import type { ColumnProps } from "@/components/ProTable/interface";
import { handleProp } from "@/utils";
import { deepClone } from "@/utils/dataUtil";

/** 查询键：与 SearchFormItem 的 v-model、useTable.updatedTotalParam 同源 */
export function searchKeyOf(column: ColumnProps<object>): string {
  return column.search?.key ?? handleProp(column.prop!);
}

/** 查询值是否为空：空值不下发、不点亮列头标识 */
export function isEmptySearchValue(value: any): boolean {
  return value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
}

/** 列默认值：search.defaultValue 允许传 Ref，统一解包并深拷贝 */
export function searchDefaultValueOf(column: ColumnProps<object>): any {
  const value = unref(column.search?.defaultValue);
  return value === undefined || value === null ? "" : deepClone(value);
}

/**
 * 查询项草稿：弹层内编辑草稿，确认后才写回 searchParam
 * 列头弹层与「更多筛选」共用，保证「确认才生效、关闭丢弃」行为一致
 * @param columns 当前弹层承载的查询列
 * @param getValue 取某列当前生效的查询值（由 ProTable 提供，避免持有 searchParam 引用）
 */
export function useSearchDraft(columns: () => ColumnProps<object>[], getValue: (column: ColumnProps<object>) => any) {
  const draft = reactive<Record<string, any>>({});

  /** 按当前生效值重建草稿（打开弹层时调用，丢弃上次未确认的编辑） */
  const openDraft = () => {
    columns().forEach(column => {
      draft[searchKeyOf(column)] = deepClone(getValue(column)) ?? "";
    });
  };

  /** 草稿回落到列默认值 */
  const clearDraft = () => {
    columns().forEach(column => {
      draft[searchKeyOf(column)] = searchDefaultValueOf(column);
    });
  };

  return { draft, openDraft, clearDraft };
}
