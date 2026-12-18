import type { Component, ComponentPublicInstance, InjectionKey, Ref, VNode } from "vue";
import type { BreakPoint, Responsive } from "@/components/Grid/interface";
import type { TableColumnCtx } from "element-plus/es/components/table/src/table-column/defaults";
import type ProTable from "@/components/ProTable/index.vue";
import type { ProTableProps } from "@/components/ProTable/index.vue";
import type { DefaultRow } from "element-plus/es/components/table/src/table/defaults";

export interface EnumProps {
  label?: string; // 选项框显示的文字
  value?: string | number | boolean | any[]; // 选项框值
  disabled?: boolean; // 是否禁用此选项
  tagType?: string; // 当 tag 为 true 时，此选择会指定 tag 显示类型
  children?: EnumProps[]; // 为树形选择时，可以通过 children 属性指定子选项
  [key: string]: any;
}

export type TypeProps = "index" | "selection" | "radio" | "expand" | "sort";

export type SearchType =
  | "input"
  | "input-number"
  | "input-number-range" //对应的不是elementPlus的组件而是自定义的components/NumberRange/tabs.vue
  | "select"
  | "select-v2"
  | "tree-select"
  | "cascader"
  | "date-picker"
  | "time-picker"
  | "time-select"
  | "switch"
  | "slider";

export type SearchRenderScope = {
  searchParam: { [key: string]: any };
  placeholder: string;
  clearable: boolean;
  options: EnumProps[];
  data: EnumProps[];
};

export type SearchProps = {
  el?: SearchType; // 当前项搜索框的类型
  label?: string; // 当前项搜索框的 label
  props?: any; // 搜索项参数，根据 element plus 官方文档来传递，该属性所有值会透传到组件
  key?: string; // 当搜索项 key 不为 prop 属性时，可通过 key 指定
  tooltip?: string; // 搜索提示
  order?: number; // 搜索项排序（从大到小）
  span?: number; // 搜索项所占用的列数，默认为 1 列
  offset?: number; // 搜索字段左侧偏移列数
  defaultValue?: string | number | boolean | any[] | Ref<any>; // 搜索项默认值
  render?: Component | ((scope: SearchRenderScope) => VNode); // 自定义搜索内容渲染：tsx 渲染函数或组件对象（组件对象由 SearchFormItem 动态 :is 渲染并透传 v-model）
} & Partial<Record<BreakPoint, Responsive>>;

export type FieldNamesProps = {
  label: string;
  value: string;
  children?: string;
};

export type RenderScope<T extends DefaultRow> = {
  row: T;
  $index: number;
  column: TableColumnCtx<T>;
  [key: string]: any;
};

export type HeaderRenderScope<T extends DefaultRow> = {
  $index: number;
  column: TableColumnCtx<T>;
  [key: string]: any;
};

export interface ColumnProps<T extends DefaultRow = DefaultRow> extends Partial<
  Omit<TableColumnCtx<T>, "type" | "children" | "renderCell" | "renderHeader" | "prop">
> {
  prop?: "operation" | keyof T | string; //这边带上string主要是存在多级prop,例如prop: "user.detail.age"，这个泛型不太好写
  type?: TypeProps; // 列类型
  tag?: boolean | Ref<boolean>; // 是否是标签展示
  isShow?: boolean | Ref<boolean>; // 是否显示在表格当中
  isSetting?: boolean | Ref<boolean>; // 是否在 ColSetting 中可配置，若为false则changeIsShow和changeSortable不起作用
  changeIsShow?: boolean; //是否可设置显示与否
  changeSortable?: boolean; //是否可设置排序
  search?: SearchProps | undefined; // 搜索项配置
  enum?: EnumProps[] | Ref<EnumProps[]> | ((params?: any) => Promise<any>); // 枚举字典
  isFilterEnum?: boolean | Ref<boolean>; // 当前单元格值是否根据 enum 格式化（示例：enum 只作为搜索项数据）
  fieldNames?: FieldNamesProps; // 指定 label && value && children 的 key 值
  renderHeader?: (scope: HeaderRenderScope<T>) => VNode; // 自定义表头内容渲染（tsx语法），通过 header slot 渲染，不透传给 el-table-column
  render?: (scope: RenderScope<T>) => VNode | string; // 自定义单元格内容渲染（tsx语法）
  _children?: ColumnProps<T>[]; // 多级表头
}

export type ProTableInstance = Omit<InstanceType<typeof ProTable>, keyof ComponentPublicInstance | keyof ProTableProps<any>>;

/** 简约查询上下文：ProTable provide，列头查询与「更多筛选」消费 */
export interface ProTableSearchContext {
  active: Ref<boolean>; // 是否处于简约查询（simpleSearch 且 showSearch 均未关闭）
  disabled: Ref<boolean>; // 查询交互是否仅视觉展示（设计画布用：列头筛选图标可见但不可点开）
  loading: Ref<boolean>; // 表格请求中
  appliedKeys: Ref<Set<string>>; // 已生效的查询键（口径见 useSearchDraft.isEmptySearchValue）
  headerSearchMap: Ref<Map<string, ColumnProps<object>>>; // 可见列 prop → 承载其查询配置的列
  moreColumns: Ref<ColumnProps<object>[]>; // 无可见列承载的查询项
  getSearchValue: (column: ColumnProps<object>) => any; // 取某列当前生效的查询值
  confirmSearch: (columns: ColumnProps<object>[], draft: Record<string, any>) => void; // 草稿写回并查询
  clearColumns: (columns: ColumnProps<object>[]) => void; // 指定查询项恢复默认值并查询
  clearAll: () => void; // 全部查询参数恢复默认值并查询
}

export const PRO_TABLE_SEARCH_KEY: InjectionKey<ProTableSearchContext> = Symbol("proTableSearch");
