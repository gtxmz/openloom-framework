<!-- 📚📚📚 Pro-Table 文档: https://juejin.cn/post/7166068828202336263 -->

<template>
  <div class="pro-table-wrapper">
    <!-- 查询表单 -->
    <SearchForm
      v-show="showSearchForm"
      :columns="searchColumns"
      :default-expand="defaultExpand"
      :loading="loading"
      :reset="_reset"
      :search="_search"
      :search-col="searchCol"
      :search-param="searchParam"
    />
    <!-- 表格主体 -->
    <div class="card table-main">
      <!-- 表格头部 操作按钮 -->
      <div class="table-header">
        <div class="header-button-lf">
          <slot :is-selected="isSelected" :selected-list="selectedList" :selected-list-ids="selectedListIds" name="tableHeader" />
        </div>
        <div v-if="toolButton" class="header-button-ri">
          <slot name="toolButton">
            <el-button v-if="showToolButton('import')" :disabled="loading" circle>
              <Icon icon="ep:upload" width="18" />
            </el-button>
            <el-button v-if="showToolButton('export')" :disabled="loading" circle>
              <Icon icon="ep:download" width="18" />
            </el-button>
            <el-button v-if="showToolButton('refresh')" :disabled="loading" circle @click="onRefreshClick">
              <Icon icon="ep:refresh" width="18" />
            </el-button>
            <template v-if="simpleActive && searchColumns.length">
              <el-tooltip :enterable="false" content="清空查询参数" effect="dark" placement="top">
                <span class="pt-button-tip">
                  <el-button :disabled="loading || !appliedKeys.size" circle @click="_reset">
                    <Icon icon="ep:brush" width="18" />
                  </el-button>
                </span>
              </el-tooltip>
              <MoreSearch v-if="moreColumns.length" :columns="moreColumns" />
            </template>
            <el-button v-if="showToolButton('setting') && columns.length" :disabled="loading" circle @click="openColSetting">
              <Icon icon="ep:operation" width="18" />
            </el-button>
            <el-button v-if="showToolButton('search') && searchColumns?.length" circle @click="isShowSearch = !isShowSearch">
              <Icon icon="ep:search" width="18" />
            </el-button>
          </slot>
        </div>
      </div>
      <!-- 表格主体 -->
      <el-table
        :id="uuid"
        ref="tableRef"
        v-loading="loading"
        :border="border"
        :data="processTableData"
        :row-key="rowKey"
        v-bind="$attrs"
        :default-sort="props.defaultSort"
        @selection-change="onSelectionChange"
        @sort-change="onSortChange"
        @current-change="onCurrentChange"
        @row-click="onRowClick"
        @select="onSelect"
        @select-all="onSelectAll"
        :row-class-name="rowClassName"
        :cell-class-name="cellClassName"
      >
        <!-- 默认插槽 -->
        <slot />
        <template v-for="item in tableColumns" :key="item.prop ?? item.type ?? item.label">
          <!-- selection || radio || index || expand || sort -->
          <el-table-column
            v-if="item.type && columnTypes.includes(item.type)"
            :align="item.align ?? 'center'"
            :reserve-selection="reserveSelection && item.type === 'selection'"
            v-bind="item"
          >
            <template #default="scope">
              <!-- expand -->
              <template v-if="item.type === 'expand'">
                <component :is="item.render" v-if="item.render" v-bind="scope" />
                <slot v-else :name="item.type" v-bind="scope" />
              </template>
              <!-- radio -->
              <el-radio v-if="item.type === 'radio'" v-model="radio" :label="scope.row[rowKey]" @change="onRadioChange(scope.row)">
                <i />
              </el-radio>
              <!-- sort -->
              <el-tag v-if="item.type === 'sort'" class="move">
                <el-icon>
                  <DCaret />
                </el-icon>
              </el-tag>
            </template>
          </el-table-column>
          <!-- other -->
          <TableColumn v-else :column="item">
            <template v-for="slot in Object.keys($slots)" #[slot]="scope">
              <slot :name="slot" v-bind="scope" />
            </template>
          </TableColumn>
        </template>
        <!-- 插入表格最后一行之后的插槽 -->
        <template #append>
          <slot name="append" />
        </template>
        <!-- 无数据 -->
        <template #empty>
          <div class="table-empty">
            <slot name="empty">
              <img alt="notData" src="@/assets/images/notData.png" />
              <div>暂无数据</div>
            </slot>
          </div>
        </template>
      </el-table>
      <!-- 分页组件 -->
      <slot name="pagination">
        <Pagination
          v-if="pagination"
          :handle-current-change="handleCurrentChange"
          :handle-size-change="handleSizeChange"
          :pageable="pageable"
        />
      </slot>
    </div>
    <!-- 列设置 -->
    <ColSetting v-if="toolButton" ref="colRef" v-model:col-setting="colSetting" />
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, provide, reactive, ref, unref, watch } from "vue";
import { useRoute } from "vue-router";
import { CellCls, ColumnCls, ElTable, Sort, TableInstance } from "element-plus";
import { useTable } from "@/hooks/useTable";
import { useSelection } from "@/hooks/useSelection";
import { BreakPoint } from "@/components/Grid/interface";
import { ColumnProps, PRO_TABLE_SEARCH_KEY, ProTableSearchContext, TypeProps } from "@/components/ProTable/interface";
import { isEmptySearchValue, searchDefaultValueOf, searchKeyOf } from "@/components/ProTable/hooks/useSearchDraft";
import { DCaret } from "@element-plus/icons-vue";
import { generateUUID, handleProp, localGet, localSet } from "@/utils";
import { PERSIST_PREFIX } from "@/config";
import SearchForm from "@/components/SearchForm/index.vue";
import Pagination from "./components/Pagination.vue";
import ColSetting from "./components/ColSetting.vue";
import TableColumn from "./components/TableColumn.vue";
import MoreSearch from "./components/MoreSearch.vue";
import Sortable from "sortablejs";
import { Icon } from "@iconify/vue/dist/offline";
import type { DefaultRow } from "element-plus/es/components/table/src/table/defaults";

export interface ProTableProps<T extends DefaultRow> {
  columns: ColumnProps<T>[]; // 列配置项  ==> 必传
  data?: any[]; // 静态 table data 数据，若存在则不会使用 requestApi 返回的 data ==> 非必传
  requestApi?: (params: any) => Promise<any>; // 请求表格数据的 api ==> 非必传
  requestAuto?: boolean; // 是否自动执行请求 api ==> 非必传（默认为true）
  requestError?: (params: any) => void; // 表格 api 请求错误监听 ==> 非必传
  dataCallback?: (data: any) => any; // 返回数据的回调函数，可以对数据进行处理 ==> 非必传
  title?: string; // 表格标题 ==> 非必传
  pagination?: boolean; // 是否需要分页组件 ==> 非必传（默认为true）
  pageSize?: number; // 分页大小 ==> 非必传（默认为25）
  initParam?: any; // 初始化请求参数 ==> 非必传（默认为{}）
  defaultSort?: Sort; // 默认排序规则
  border?: boolean; // 是否带有纵向边框 ==> 非必传（默认为true）
  toolButton?: ("refresh" | "setting" | "search" | "import" | "export")[] | boolean; // 是否显示表格功能按钮 ==> 非必传（默认为true）
  rowKey?: string; // 行数据的 Key，用来优化 Table 的渲染，当表格数据多选时，所指定的 id ==> 非必传（默认为 id）
  searchCol?: number | Record<BreakPoint, number>; // 表格搜索项 每列占比配置 ==> 非必传 { xs: 1, sm: 2, md: 2, lg: 3, xl: 4 }
  showSearch?: boolean;
  simpleSearch?: boolean; // 简约查询：查询控件收在列头，不显示顶部查询参数栏 ==> 非必传（默认为true）
  searchDisabled?: boolean; // 查询交互是否禁用（仅视觉展示）：设计画布用，列头筛选图标可见但不可点开 ==> 非必传（默认为false）
  reserveSelection?: boolean; // 是否保留跨分页选中状态 ==> 非必传（默认为true）
  defaultExpand?: boolean; // 是否默认展开所有行 ==> 非必传（默认为false）
  rowClassName?: ColumnCls<any>;
  cellClassName?: CellCls<any>;
}
// 接受父组件参数，配置默认值
const props = withDefaults(defineProps<ProTableProps<any>>(), {
  columns: () => [],
  requestAuto: true,
  pagination: true,
  pageSize: 25,
  initParam: {},
  border: true,
  toolButton: true,
  rowKey: "id",
  showSearch: true,
  simpleSearch: true,
  searchDisabled: false,
  reserveSelection: true,
  searchCol: () => ({ xs: 2, sm: 2, md: 3, lg: 4, xl: 5 }),
  rowClassName: "",
  cellClassName: ""
});
// table 实例
const tableRef = ref<TableInstance>();
// 生成组件唯一id
const uuid = ref("id-" + generateUUID());
// column 列类型
const columnTypes: TypeProps[] = ["selection", "radio", "index", "expand", "sort"];

// 是否显示搜索模块
const isShowSearch = ref(true);
// 简约查询是否生效：simpleSearch 与 showSearch 任一显式关闭即不启用
const simpleActive = computed(() => props.simpleSearch && props.showSearch);
// 查询交互禁用（设计画布）：仅视觉展示，列头筛选图标不可点开
const searchDisabled = computed(() => props.searchDisabled === true);
const showSearchForm = computed(() => !simpleActive.value && isShowSearch.value && props.showSearch);
// 控制 ToolButton 显示
const showToolButton = (key: "refresh" | "setting" | "search" | "import" | "export") => {
  // 简约模式下查询栏不显示，显隐切换按钮无意义
  if (key === "search" && simpleActive.value) return false;
  if (Array.isArray(props.toolButton)) {
    return props.toolButton.includes(key);
  } else {
    if (props.toolButton) {
      return ["refresh", "setting", "search"].includes(key);
    }
    return false;
  }
};

// 单选值
const radio = ref<string | number>("");

// 表格多选 Hooks
const { selectionChange, selectedList, selectedListIds, isSelected } = useSelection(props.rowKey);

// 表格操作 Hooks
const {
  tableData,
  loading,
  pageable,
  searchParam,
  searchInitParam,
  totalParam,
  getTableList,
  search,
  reset,
  handleSizeChange,
  handleCurrentChange,
  updatedTotalParam,
  handleSortChange
} = useTable(props.requestApi, props.initParam, props.pagination, props.pageSize, props.dataCallback, props.requestError);

// 工具栏刷新：刷新表格数据并通知外部同步刷新附属信息
const onRefreshClick = () => {
  emit("refresh");
  getTableList();
};

// 清空选中数据列表
const clearSelection = () => tableRef.value!.clearSelection();
watch(
  () => props.defaultSort,
  (newVal, oldVal) => {
    handleSortChange({ column: null, prop: newVal?.prop, order: newVal?.order });
  }
);
// 初始化表格数据 && 拖拽排序
onMounted(() => {
  dragSort();
  if (props.defaultSort) handleSortChange({ column: null, prop: props.defaultSort.prop, order: props.defaultSort.order });
  props.requestAuto && getTableList();
  props.data && (pageable.value.total = props.data.length);
});
// 处理表格数据
const processTableData = computed(() => {
  if (!props.data) return tableData.value;
  if (!props.pagination) return props.data;
  return props.data.slice(
    (pageable.value.pageNum - 1) * pageable.value.pageSize,
    pageable.value.pageSize * pageable.value.pageNum
  );
});

// 监听页面 initParam 改化，重新获取表格数据
watch(() => props.initParam, getTableList, { deep: true });

// 接收 columns 并设置为响应式
const tableColumns = reactive<ColumnProps<object>[]>(props.columns);

// 扁平化 columns
const flatColumns = computed(() => flatColumnsFunc(tableColumns as any));

// 本表是否启用单选列：行点击需与 radio 选中态桥接，无单选列的表保持原行为
const hasRadioColumn = computed(() => flatColumns.value.some(col => col.type === "radio"));

// 定义 enumMap 存储 enum 值（避免异步请求无法格式化单元格内容 || 无法填充搜索下拉选择）
const enumMap = ref(new Map<string, { [key: string]: any }[]>());
const setEnumMap = async ({ prop, enum: enumValue }: ColumnProps<object>) => {
  if (!enumValue) return;

  // 如果当前 enumMap 存在相同的值 return
  if (enumMap.value.has(prop!) && (typeof enumValue === "function" || enumMap.value.get(prop!) === enumValue)) return;

  // 当前 enum 为静态数据，则直接存储到 enumMap
  if (typeof enumValue !== "function") return enumMap.value.set(prop!, unref(enumValue!));

  // 为了防止接口执行慢，而存储慢，导致重复请求，所以预先存储为[]，接口返回后再二次存储
  enumMap.value.set(prop!, []);

  // 当前 enum 为后台数据需要请求数据，则调用该请求接口，并存储到 enumMap
  const { data } = await enumValue();
  enumMap.value.set(prop!, data);
};

// 注入 enumMap
provide("enumMap", enumMap);

// 扁平化 columns 的方法
const flatColumnsFunc = (columns: ColumnProps<object>[], flatArr: ColumnProps<object>[] = []): ColumnProps<object>[] => {
  columns.forEach(async col => {
    if (col._children?.length) flatArr.push(...flatColumnsFunc(col._children));
    flatArr.push(col);
    // column 添加默认 isShow && isSetting && isFilterEnum &changeIsShow 属性值
    col.isShow = col.isShow ?? true;
    col.isSetting = col.isSetting ?? true;
    col.isFilterEnum = col.isFilterEnum ?? true;
    col.changeIsShow = col.changeIsShow ?? true;

    // 设置 enumMap
    await setEnumMap(col);
  });
  return flatArr.filter(item => !item._children?.length);
};

// 过滤需要搜索的配置项 && 排序
const searchColumns = computed(() => {
  return flatColumns.value
    ?.filter(item => item.search?.el || item.search?.render)
    .sort((a, b) => a.search!.order! - b.search!.order!);
});

// 设置 搜索表单默认排序 && 搜索表单项的默认值
searchColumns.value?.forEach((column, index) => {
  column.search!.order = column.search?.order ?? index + 2;
  const key = column.search?.key ?? handleProp(column.prop!);
  const defaultValue = column.search?.defaultValue;
  if (defaultValue !== undefined && defaultValue !== null) {
    searchParam.value[key] = defaultValue;
    searchInitParam.value[key] = defaultValue;
  }
});

// 简约查询：可见列 → 承载其查询配置的列（可见列自身带 search 时优先，否则取同 prop 的查询伪列）
const headerSearchMap = computed(() => {
  const map = new Map<string, ColumnProps<object>>();
  if (!simpleActive.value) return map;
  flatColumns.value.forEach(col => {
    if (!col.prop || col.isShow === false || columnTypes.includes(col.type!) || col.prop === "operation") return;
    const matched = searchColumns.value.find(item => item.prop === col.prop);
    if (matched) map.set(col.prop, matched);
  });
  return map;
});

// 简约查询：无可见列承载的查询项（含业务列表"只查询不显示"的字段），收进工具栏「更多筛选」
const moreColumns = computed(() => {
  if (!simpleActive.value) return [];
  return searchColumns.value.filter(item => !headerSearchMap.value.has(item.prop!));
});

// 已生效的查询键：空值视为未生效，口径与写回、updatedTotalParam 一致
const appliedKeys = computed(() => {
  const keys = new Set<string>();
  const param = searchParam.value;
  Object.keys(param).forEach(key => {
    if (!isEmptySearchValue(param[key])) keys.add(key);
  });
  return keys;
});

// 列设置 ==> 需要过滤掉不需要设置的列
const colRef = ref();
const colSetting = tableColumns!.filter((item: any) => {
  const { type, prop, isSetting } = item;
  return !columnTypes.includes(type!) && prop !== "operation" && isSetting;
});
const openColSetting = () => colRef.value.openColSetting();

// 列设置本地持久化：存储键 = 前缀 + 路由 + 可配置列 prop 签名（同路由多表格如设计器画布可区分）
const colSettingFlatten = (columns: any[]): ColumnProps<object>[] =>
  columns.flatMap(col => [col, ...(col._children?.length ? colSettingFlatten(col._children) : [])]);
const colSettingColumns = colSettingFlatten(colSetting);
const colSettingStorageKey = `${PERSIST_PREFIX}col-setting:${useRoute().path}:${colSettingColumns
  .map(col => col.prop)
  .filter(Boolean)
  .join(",")}`;

// 恢复：仅覆写存储中命中的列（列增删后未命中的回落代码默认值）；页面锁定列（changeIsShow/changeSortable 为 false）不恢复
const savedColSetting = localGet(colSettingStorageKey) as Record<string, { isShow?: boolean; sortable?: boolean }> | null;
if (savedColSetting) {
  colSettingColumns.forEach(col => {
    const saved = col.prop ? savedColSetting[col.prop] : null;
    if (!saved) return;
    if (col.changeIsShow !== false && typeof saved.isShow === "boolean") col.isShow = saved.isShow;
    if (col.changeSortable !== false && typeof saved.sortable === "boolean") col.sortable = saved.sortable;
  });
}

// 保存：显示/排序开关变化即全量快照写回本地存储（与列设置抽屉的两个开关一致）
watch(
  () => colSettingColumns.map(col => `${col.prop}:${col.isShow}:${col.sortable}`).join("|"),
  () => {
    const snapshot: Record<string, { isShow: boolean; sortable: boolean | string | undefined }> = {};
    colSettingColumns.forEach(col => {
      if (!col.prop) return;
      snapshot[col.prop] = { isShow: !!col.isShow, sortable: col.sortable };
    });
    localSet(colSettingStorageKey, snapshot);
  }
);

// 定义 emit 事件
const emit = defineEmits<{
  refresh: [];
  search: [];
  reset: [];
  dragSort: [{ newIndex?: number; oldIndex?: number }];
  selectionChange: [selection: any[]];
  sortChange: [payload: { column: any; prop: string | null; order: string | null }];
  currentChange: [currentRow: any, oldCurrentRow: any];
  rowClick: [row: any, column: any, event: MouseEvent];
  select: [selection: any[], row: any];
  selectAll: [selection: any[]];
}>();

// 转发 el-table 事件
const onSelectionChange = (selection: any[]) => {
  selectionChange(selection);
  emit("selectionChange", selection);
};
const onSortChange = (payload: { column: any; prop: string | null; order: string | null }) => {
  handleSortChange(payload as any);
  emit("sortChange", payload);
};
const onCurrentChange = (currentRow: any, oldCurrentRow: any) => {
  emit("currentChange", currentRow, oldCurrentRow);
};
// radio 圆点自带阻止冒泡，点圆点不会触发行的 current-row，这里手动同步高亮
const onRadioChange = (row: any) => {
  tableRef.value?.setCurrentRow(row);
};
const onRowClick = (row: any, column: any, event: MouseEvent) => {
  if (hasRadioColumn.value) radio.value = row?.[props.rowKey] ?? "";
  emit("rowClick", row, column, event);
};
const onSelect = (selection: any[], row: any) => {
  emit("select", selection, row);
};
const onSelectAll = (selection: any[]) => {
  emit("selectAll", selection);
};

const _search = () => {
  emit("search");
  search();
};

const _reset = () => {
  reset();
  emit("reset");
};

// ============================================================
// 简约查询上下文：列头查询与「更多筛选」共用同一套草稿写回逻辑
// ============================================================
const getSearchValue = (column: ColumnProps<object>) => searchParam.value[searchKeyOf(column)];

/** 草稿写回：空值删键（与 updatedTotalParam 的下发口径一致） */
const writeSearchDraft = (columns: ColumnProps<object>[], draft: Record<string, any>) => {
  columns.forEach(column => {
    const key = searchKeyOf(column);
    if (isEmptySearchValue(draft[key])) delete searchParam.value[key];
    else searchParam.value[key] = draft[key];
  });
};

const confirmSearch = (columns: ColumnProps<object>[], draft: Record<string, any>) => {
  writeSearchDraft(columns, draft);
  _search();
};

/** 指定查询项恢复默认值：与工具栏「一键清空」同口径 */
const clearColumns = (columns: ColumnProps<object>[]) => {
  const draft: Record<string, any> = {};
  columns.forEach(column => {
    const value = searchDefaultValueOf(column);
    if (!isEmptySearchValue(value)) draft[searchKeyOf(column)] = value;
  });
  writeSearchDraft(columns, draft);
  _search();
};

provide<ProTableSearchContext>(PRO_TABLE_SEARCH_KEY, {
  active: simpleActive,
  disabled: searchDisabled,
  loading,
  appliedKeys,
  headerSearchMap,
  moreColumns,
  getSearchValue,
  confirmSearch,
  clearColumns,
  clearAll: _reset
});

// 表格拖拽排序
const dragSort = () => {
  const tbody = document.querySelector(`#${uuid.value} tbody`) as HTMLElement;
  Sortable.create(tbody, {
    handle: ".move",
    animation: 300,
    onEnd({ newIndex, oldIndex }) {
      const [removedItem] = processTableData.value.splice(oldIndex!, 1);
      processTableData.value.splice(newIndex!, 0, removedItem);
      emit("dragSort", { newIndex, oldIndex });
    }
  });
};

// 暴露给父组件的参数和方法 (外部需要什么，都可以从这里暴露出去)
defineExpose({
  element: tableRef,
  tableData: processTableData,
  radio,
  pageable,
  searchParam,
  searchInitParam,
  totalParam,
  isSelected,
  selectedList,
  selectedListIds,
  loading,

  // 下面为 function
  getTableList: () => {
    clearSelection();
    getTableList();
  },
  search,
  reset,
  handleSizeChange,
  handleCurrentChange,
  clearSelection,
  updatedTotalParam,
  enumMap
});
</script>
<style lang="scss" scoped>
.pro-table-wrapper {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;

  .table-main {
    flex: 1;
    min-height: 0;
    height: auto;
  }
}

/* 简约查询：列头文字 + 查询图标，跟随列 align（inline-flex 作为行内元素受父级 text-align 控制） */
:deep(.pt-header) {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  max-width: 100%;
}

:deep(.pt-header__label) {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

/* 工具栏按钮外包 span 承接 disabled 按钮的悬停提示，补齐被 span 拆断的 el-button 相邻间距 */
.header-button-ri {
  > .el-button + span,
  > span + span,
  > span + .el-button {
    margin-left: 12px;
  }

  .pt-button-tip {
    display: inline-flex;
    align-items: center;
  }
}

:deep(.el-table--default .el-table__cell) {
  padding: 2px 0;
}

:deep(.el-table--small .el-table__cell) {
  padding: 0;
}

:deep(.el-table--large .el-table__cell) {
  padding: 4px 0;
}
/* 预设行样式：直接作用于 td 并使用高优先级选择器，
   避免行上同时存在斑马纹（el-table__row--striped）/悬停等内置类名时，
   其 td 级背景规则覆盖 tr 级的 --el-table-tr-bg-color 变量导致样式失效 */
:deep(.el-table .el-table__body tr.el-table__row.warning-row > td.el-table__cell) {
  background-color: var(--el-color-warning-light-3);
}
:deep(.el-table .el-table__body tr.el-table__row.success-row > td.el-table__cell) {
  background-color: var(--el-color-success-light-3);
}
:deep(.el-table .el-table__body tr.el-table__row.danger-row > td.el-table__cell) {
  background-color: var(--el-color-danger-light-3);
}
/* 预设单元格样式：颜色与预设行样式一致，类名直接挂在 td 上 */
:deep(.el-table .el-table__body tr.el-table__row > td.el-table__cell.warning-cell) {
  background-color: var(--el-color-warning-light-3);
}
:deep(.el-table .el-table__body tr.el-table__row > td.el-table__cell.success-cell) {
  background-color: var(--el-color-success-light-3);
}
:deep(.el-table .el-table__body tr.el-table__row > td.el-table__cell.danger-cell) {
  background-color: var(--el-color-danger-light-3);
}
</style>
