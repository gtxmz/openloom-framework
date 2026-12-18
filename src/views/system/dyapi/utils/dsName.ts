/** 默认数据源在下拉中的哨兵值（el-select 将空串视为无值会显示 placeholder，故用保留值承载选中态） */
export const DEFAULT_DS_VALUE = "__default__";

/** 下拉显示值 → 后端值（哨兵转空串；后端空串即默认数据源） */
export const toBackendDsName = (value: string | undefined) => (value === DEFAULT_DS_VALUE ? "" : value);

/** 后端值 → 下拉显示值（空值转哨兵，保证选中态正常回显） */
export const fromBackendDsName = (value: string | undefined) => (value ? value : DEFAULT_DS_VALUE);
