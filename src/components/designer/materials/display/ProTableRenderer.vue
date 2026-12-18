<template>
  <div class="pro-table-renderer" :class="[{ 'is-design': mode === 'design' }, rowStyleScopeClass]" :style="style">
    <ProTable
      ref="proTableRef"
      :key="columnsVersion"
      :columns="parsedColumns"
      :data="tableData"
      :pagination="pagination"
      :page-size="pageSize"
      :border="border"
      :stripe="stripe"
      :show-header="showHeader"
      :highlight-current-row="highlightCurrentRow"
      :reserve-selection="reserveSelection"
      :tool-button="toolButton"
      :row-key="rowKey"
      :row-class-name="rowClassName"
      :cell-class-name="cellClassName"
      :span-method="spanMethod"
      :show-search="showSearch"
      :simple-search="mode === 'design' ? false : simpleSearch"
      :init-param="initParam"
      :request-auto="requestAuto"
      :request-api="requestApi"
      :data-callback="dataCallback"
      v-bind="extraTableProps"
      @search="onSearch"
      @reset="onReset"
      @drag-sort="onDragSort"
      @selection-change="onSelectionChange"
      @sort-change="onSortChange"
      @current-change="onCurrentChange"
      @row-click="onRowClick"
      @select="onSelect"
      @select-all="onSelectAll"
    >
      <template #tableHeader>
        <!-- 设计模式：可拖拽区域 -->
        <div v-if="mode === 'design'" class="table-header-zone" :class="{ 'is-empty': !headerChildren.length }">
          <draggable
            :model-value="headerChildren"
            :group="{ name: 'designer', put: true }"
            :animation="200"
            item-key="id"
            class="header-zone-draggable"
            data-container-type="tableHeader"
            ghost-class="ghost-item"
            :move="handleDragMove"
            @end="handleDragEnd"
            @update:model-value="onHeaderChildrenUpdate"
          >
            <template #item="{ element }">
              <span
                class="header-child-item"
                :class="{ 'is-selected': designerContext?.selectedComponentId === element.id }"
                @click.stop="designerContext?.selectComponent(element.id)"
              >
                <span
                  v-if="designerContext?.selectedComponentId === element.id"
                  class="header-child-toolbar"
                  @mousedown.stop
                  @click.stop
                >
                  <span class="toolbar-label">{{ getComponentDisplayName(element) }}</span>
                  <span class="toolbar-actions">
                    <el-icon title="复制" @click.stop="designerContext?.copyComponent(element.id)"><CopyDocument /></el-icon>
                    <el-icon title="删除" @click.stop="removeHeaderChild(element.id)"><Delete /></el-icon>
                  </span>
                </span>
                <span class="header-child-content">
                  <ComponentRenderer :schema="element" mode="design" />
                </span>
              </span>
            </template>
          </draggable>
          <span v-if="!headerChildren.length" class="header-empty-hint">拖拽按钮等组件到此处</span>
        </div>
        <!-- 预览/渲染模式：渲染 headerChildren；需外层容器补间距，ProTable 头部为浮动容器，
             各组件自成根节点，el-button 相邻间距规则不生效 -->
        <div v-else-if="headerChildren.length" class="header-zone-preview">
          <ComponentRenderer v-for="child in headerChildren" :key="child.id" :schema="child" :mode="mode" />
        </div>
      </template>
    </ProTable>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, inject, defineAsyncComponent, resolveComponent, onBeforeUnmount, type Ref } from "vue";
import type { CellCls } from "element-plus";
import { h } from "vue";
import { CopyDocument, Delete } from "@element-plus/icons-vue";
import draggable from "vuedraggable-es";
import type { ComponentSchema, PageSchema, ApiDefinition } from "../../types";
import { getComponentDisplayName } from "../../components";
import { executeApi, clearApiCache } from "../../hooks/useApiExecutor";
import { createComponentAPI, activateExecution, deactivateExecution } from "../../hooks/useComponentAPI";
import { RUNTIME_STATES_KEY } from "../../hooks/useRuntimeState";
import { handleDragMove, handleDragEnd } from "../../components/dragRules";
import { DESIGNER_INJECTION_KEY, useCurrentDevice } from "../../hooks/useDesigner";
import ProTable from "@/components/ProTable/index.vue";
import http from "@/api";

const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

defineOptions({ name: "ProTableRenderer" });

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  style?: Record<string, any>;
  eventHandlers?: Record<string, (...args: any[]) => void>;
}>();

const emit = defineEmits(["update:modelValue"]);

// ============================================================
// 注入设计器上下文
// ============================================================
const pageSchema = inject<Ref<PageSchema>>("designerPageSchema", undefined!);
const formData = inject<Record<string, any>>("designerFormData", undefined!);
const setField = inject<(field: string, value: any) => void>("designerSetField", undefined!);
const designerContext = inject(DESIGNER_INJECTION_KEY, null);
// 当前渲染设备（mobile 时 api.message/dialog/notify 使用 Vant）
const currentDevice = useCurrentDevice();
// inject 运行时状态（由预览/渲染入口 provide），供列配置 api.setVisible/setDisabled 等方法使用
const runtimeStates = inject(RUNTIME_STATES_KEY, null);

// ============================================================
// 表格头部子组件（tableHeader 插槽）
// ============================================================
const headerChildren = computed<ComponentSchema[]>(() => props.schema.headerChildren ?? []);

function onHeaderChildrenUpdate(children: ComponentSchema[]) {
  props.schema.headerChildren = children;
  designerContext?.pushHistory("更新表格头部组件");
}

function removeHeaderChild(id: string) {
  const children = props.schema.headerChildren ?? [];
  props.schema.headerChildren = children.filter(c => c.id !== id);
  designerContext?.pushHistory("移除表格头部组件");
  if (designerContext?.selectedComponentId === id) {
    designerContext.selectComponent(props.schema.id);
  }
}

// ============================================================
// 解析 schema.props
// ============================================================
const p = computed(() => props.schema.props || {});

const pagination = computed(() => p.value.pagination !== false);
const pageSize = computed(() => p.value.pageSize || 25);
const border = computed(() => p.value.border !== false);
const stripe = computed(() => p.value.stripe !== false);
const showHeader = computed(() => p.value.showHeader !== false);
const rowKey = computed(() => p.value.rowKey || "id");
const showSearch = computed(() => p.value.showSearch !== false);
// 简约查询：设计态保留顶部查询栏（画布弹层会拦点选、静态数据也无法真正过滤），预览与运行态按配置
const simpleSearch = computed(() => p.value.simpleSearch !== false);
const requestAuto = computed(() => p.value.requestAuto === true);
const toolButton = computed(() => {
  const tb = p.value.toolButton;
  if (Array.isArray(tb)) return tb;
  return tb !== false;
});

const selectionMode = computed(() => p.value.selectionMode || "none");
const highlightCurrentRow = computed(() => selectionMode.value === "single");
const reserveSelection = computed(() => p.value.reserveSelection !== false);

// 默认排序
const initParam = computed(() => {
  const ds = p.value.defaultSort;
  if (ds && ds.prop) return { sortField: ds.prop, sortOrder: ds.order };
  return {};
});

// 行样式：解析 rowClassNameCode 代码，根据行数据返回 CSS 类名（预设类：warning-row / success-row / danger-row）
const rowClassName = computed<string | ((data: { row: Record<string, unknown>; rowIndex: number }) => string)>(() => {
  const code = p.value.rowClassNameCode;
  if (!code || !code.trim()) return "";
  try {
    const fn = new Function("row", "rowIndex", code);
    return ({ row, rowIndex }) => {
      try {
        const result: unknown = fn(row, rowIndex);
        return typeof result === "string" ? result : "";
      } catch (err) {
        console.warn("ProTable 行样式代码执行失败:", err);
        return "";
      }
    };
  } catch (err) {
    console.warn("ProTable 行样式代码编译失败:", err);
    return "";
  }
});

// 单元格样式：解析 cellClassNameCode 代码，根据行数据和列信息返回 CSS 类名（类名的具体样式在「自定义单元格样式」中定义）
const cellClassName = computed<CellCls<Record<string, unknown>>>(() => {
  const code = p.value.cellClassNameCode;
  if (!code || !code.trim()) return "";
  try {
    const fn = new Function("row", "column", "rowIndex", "columnIndex", code);
    return ({ row, column, rowIndex, columnIndex }) => {
      try {
        const result: unknown = fn(row, column, rowIndex, columnIndex);
        return typeof result === "string" ? result : "";
      } catch (err) {
        console.warn("ProTable 单元格样式代码执行失败:", err);
        return "";
      }
    };
  } catch (err) {
    console.warn("ProTable 单元格样式代码编译失败:", err);
    return "";
  }
});

// 合并行/列：解析 spanMethodCode 代码，控制单元格合并（返回 [rowspan, colspan] 或 { rowspan, colspan }）
const spanMethod = computed<((data: { row: any; column: any; rowIndex: number; columnIndex: number }) => any) | undefined>(() => {
  const code = p.value.spanMethodCode;
  if (!code || !code.trim()) return undefined;
  try {
    const fn = new Function("row", "column", "rowIndex", "columnIndex", "data", code);
    return ({ row, column, rowIndex, columnIndex }) => {
      try {
        const tableData = proTableRef.value?.tableData ?? [];
        return fn(row, column, rowIndex, columnIndex, tableData);
      } catch (err) {
        console.warn("ProTable 合并行/列代码执行失败:", err);
        return [1, 1];
      }
    };
  } catch (err) {
    console.warn("ProTable 合并行/列代码编译失败:", err);
    return undefined;
  }
});

// 自定义行/单元格样式：解析代码配置（返回 类名→样式对象 映射），编译为高优先级 CSS 并按组件作用域注入 <style> 标签，
// 无需修改工程代码即可扩展样式；作用域类名避免多个表格使用同名类时相互污染
const rowStyleScopeClass = computed(() => `rst-${props.schema.id}`);

/** 将 类名→样式对象 映射编译为高优先级 CSS 规则，targetSelector 决定类名的作用位置（行 tr / 单元格 td） */
function buildStyleCss(code: string | undefined, targetSelector: (cls: string) => string): string {
  if (!code || !code.trim()) return "";
  try {
    const fn = new Function(code);
    const result: unknown = fn();
    if (!result || typeof result !== "object" || Array.isArray(result)) return "";
    const scope = `.${rowStyleScopeClass.value}`;
    const rules: string[] = [];
    for (const [cls, styleVal] of Object.entries(result)) {
      if (!styleVal || typeof styleVal !== "object" || Array.isArray(styleVal)) continue;
      const decls = Object.entries(styleVal)
        .filter(([, v]) => v !== undefined && v !== null && v !== "")
        .map(([k, v]) => `${k.replace(/[A-Z]/g, m => `-${m.toLowerCase()}`)}: ${String(v)}`)
        .join("; ");
      if (decls) {
        // 高优先级选择器：直接作用于 td，覆盖斑马纹/悬停/当前行等内置背景规则
        rules.push(`${scope} .el-table .el-table__body ${targetSelector(cls)} { ${decls}; }`);
      }
    }
    return rules.join("\n");
  } catch (err) {
    console.warn("ProTable 自定义样式代码执行失败:", err);
    return "";
  }
}

// 行样式规则（类名在 tr 上）
const customRowStyleCss = computed(() =>
  buildStyleCss(p.value.rowStyleCode, cls => `tr.el-table__row.${cls} > td.el-table__cell`)
);
// 单元格样式规则（类名在 td 上；排在行样式之后，同一单元格同时命中行样式和单元格样式时单元格样式优先）
const customCellStyleCss = computed(() =>
  buildStyleCss(p.value.cellStyleCode, cls => `tr.el-table__row > td.el-table__cell.${cls}`)
);
// 合并后注入的 CSS（行样式在前、单元格样式在后）
const customInjectedCss = computed(() => [customRowStyleCss.value, customCellStyleCss.value].filter(Boolean).join("\n"));

// 注入/更新/移除自定义行/单元格样式 <style> 标签
let rowStyleEl: HTMLStyleElement | null = null;
function syncRowStyleTag() {
  const css = customInjectedCss.value;
  if (!css) {
    rowStyleEl?.remove();
    rowStyleEl = null;
    return;
  }
  const styleId = `pro-table-row-style-${props.schema.id}`;
  if (!rowStyleEl) {
    rowStyleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  }
  if (!rowStyleEl) {
    rowStyleEl = document.createElement("style");
    rowStyleEl.id = styleId;
    document.head.appendChild(rowStyleEl);
  }
  rowStyleEl.textContent = css;
}
watch(customInjectedCss, syncRowStyleTag, { immediate: true });
onBeforeUnmount(() => {
  rowStyleEl?.remove();
  rowStyleEl = null;
});

// 过滤掉已处理的自定义属性，其余透传给 ProTable
const extraTableProps = computed(() => {
  const {
    columnsCode: _cc,
    dataSourceType: _dst,
    data: _data,
    apiId: _ai,
    dataField: _df,
    totalField: _tf,
    requestAuto: _ra,
    pagination: _pg,
    pageSize: _ps,
    toolButton: _tb,
    border: _bd,
    stripe: _st,
    rowKey: _rk,
    showHeader: _sh,
    showSearch: _ss,
    selectionMode: _sm,
    reserveSelection: _rs,
    defaultSort: _ds,
    rowClassNameCode: _rcn,
    rowStyleCode: _rsc,
    cellClassNameCode: _ccn,
    cellStyleCode: _csc,
    spanMethodCode: _spmc,
    hidden: _hd,
    columns: _cols,
    ...rest
  } = p.value;
  return rest;
});

// ============================================================
// 组件操作 API（供列配置 render 函数使用，必须在 parsedColumns 之前定义）
// ============================================================
const componentAPI = computed(() => {
  const ps = pageSchema?.value;
  if (!ps) return {} as any;
  return createComponentAPI(ps, formData || {}, runtimeStates, setField, () => currentDevice.value);
});

// ============================================================
// 列配置解析（代码编辑器模式）
// ============================================================
/**
 * 创建列配置专用的 API 包装器。
 * 与原始 api 不同，此包装器在访问方法时自动激活执行令牌，
 * 使操作列点击回调等异步场景中也能正常使用 api 对象。
 *
 * 原理：Proxy 拦截属性访问时激活令牌 → 获取原始方法引用 → 停用令牌。
 * 因为 api 内部方法执行期间不再检查令牌，所以方法可以正常执行。
 */
function createColumnAPI(rawAPI: any): any {
  return new Proxy(rawAPI, {
    get(target, prop, receiver) {
      // 激活令牌以通过 Proxy 校验，获取原始值后立即停用
      const token = activateExecution();
      try {
        const value = Reflect.get(target, prop, receiver);
        // 嵌套对象（如 message、dialog、notify）也需要包装
        if (value && typeof value === "object" && !Array.isArray(value)) {
          return createColumnAPI(value);
        }
        return value;
      } finally {
        deactivateExecution(token);
      }
    }
  });
}

const parsedColumns = computed(() => {
  const code = p.value.columnsCode;
  if (!code || !code.trim()) return [];
  const token = activateExecution();
  try {
    const fn = new Function("h", "api", "resolveComponent", "reactive", "ref", code);
    const result = fn(h, createColumnAPI(componentAPI.value), resolveComponent, reactive, ref);
    let columns = Array.isArray(result) ? result : [];
    // 移除用户代码中的 selection/radio 列，由 selectionMode 统一管理
    columns = columns.filter((c: any) => c.type !== "selection" && c.type !== "radio");
    // 根据选择模式自动注入列
    if (selectionMode.value === "multiple") {
      columns = [{ type: "selection", fixed: "left", width: 50 }, ...columns];
    } else if (selectionMode.value === "single") {
      columns = [{ type: "radio", fixed: "left", width: 50 }, ...columns];
    }
    return columns;
  } catch (err) {
    console.warn("ProTable 列配置代码执行失败:", err);
    return [];
  } finally {
    deactivateExecution(token);
  }
});

// 列变化时递增版本号，强制 ProTable 重新挂载以更新内部 tableColumns
const columnsVersion = ref(0);
watch(parsedColumns, () => {
  columnsVersion.value++;
});

// ============================================================
// 数据源处理
// ============================================================
const dataSourceType = computed(() => p.value.dataSourceType || "static");

// 静态数据
const staticData = computed(() => p.value.data || []);

// API 数据源状态
const apiData = ref<any[]>([]);
const apiTotal = ref(0);
const apiLoading = ref(false);

/** 从全局接口管理中查找并执行接口 */
async function fetchApiData(params?: any) {
  if (props.mode === "design") return { list: staticData.value, total: staticData.value.length };

  const apiId = p.value.apiId;
  if (!apiId) return { list: staticData.value, total: staticData.value.length };

  const apis = pageSchema?.value?.apis || [];
  const apiDef = apis.find((a: ApiDefinition) => a.id === apiId);
  if (!apiDef) return { list: [], total: 0 };

  apiLoading.value = true;
  try {
    const realFormData = formData || {};
    const compAPI = createComponentAPI(
      pageSchema?.value ?? ({} as PageSchema),
      realFormData,
      null,
      setField,
      () => currentDevice.value
    );
    const res = await executeApi(apiDef, {
      formData: realFormData,
      api: compAPI,
      http,
      globalApiCacheDuration: pageSchema?.value?.globalApiCacheDuration,
      params
    });

    // 提取数据列表
    const dataField = p.value.dataField || "data";
    let listData = res;
    if (dataField && dataField.trim()) {
      const paths = dataField.split(".");
      for (const path of paths) {
        listData = listData?.[path];
      }
    }
    const list = Array.isArray(listData) ? listData : [];

    // 提取总数
    const totalField = p.value.totalField || "total";
    let totalData = res;
    if (totalField && totalField.trim()) {
      const paths = totalField.split(".");
      for (const path of paths) {
        totalData = totalData?.[path];
      }
    }
    const total = Number(totalData) || list.length;

    apiData.value = list;
    apiTotal.value = total;

    return { list, total };
  } catch (err) {
    console.error("ProTable 接口数据加载失败:", err);
    return { list: [], total: 0 };
  } finally {
    apiLoading.value = false;
  }
}

/** ProTable 的 requestApi 回调 */
async function requestApi(params: any) {
  if (dataSourceType.value === "api") {
    const result = await fetchApiData(params);
    return { data: { data: result.list, total: result.total } };
  }
  // 静态模式：ProTable 内部会自动处理 data prop 的分页
  return { data: { data: staticData.value, total: staticData.value.length } };
}

/** 数据回调：处理返回数据格式 */
function dataCallback(data: any) {
  return data;
}

// 表格数据（静态模式直接用 staticData，API 模式由 requestApi 驱动）
const tableData = computed(() => {
  if (dataSourceType.value === "api") return undefined;
  return staticData.value;
});

// ============================================================
// 事件转发
// ============================================================
function onSearch() {
  props.eventHandlers?.["search"]?.();
}

function onReset() {
  props.eventHandlers?.["reset"]?.();
}

function onDragSort(params: { newIndex?: number; oldIndex?: number }) {
  props.eventHandlers?.["drag-sort"]?.(params);
}

function onSelectionChange(selection: any[]) {
  props.eventHandlers?.["selection-change"]?.(selection);
}

function onSortChange(payload: { column: any; prop: string | null; order: string | null }) {
  props.eventHandlers?.["sort-change"]?.(payload.column, payload.prop, payload.order);
}

function onCurrentChange(currentRow: any, oldCurrentRow: any) {
  props.eventHandlers?.["current-change"]?.(currentRow, oldCurrentRow);
}

function onRowClick(row: any, column: any, event: MouseEvent) {
  props.eventHandlers?.["row-click"]?.(row, column, event);
}

function onSelect(selection: any[], row: any) {
  props.eventHandlers?.["select"]?.(selection, row);
}

function onSelectAll(selection: any[]) {
  props.eventHandlers?.["select-all"]?.(selection);
}

// ============================================================
// 暴露方法
// ============================================================
const proTableRef = ref<InstanceType<typeof ProTable>>();

function getTableList() {
  proTableRef.value?.getTableList();
}

function search() {
  proTableRef.value?.search();
}

function reset() {
  proTableRef.value?.reset();
}

function clearSelection() {
  proTableRef.value?.clearSelection();
}

function getSelectionRows() {
  return proTableRef.value?.selectedList;
}

function setCurrentRow(row: any) {
  proTableRef.value?.element?.setCurrentRow(row);
}

function toggleRowSelection(row: any, selected?: boolean) {
  proTableRef.value?.element?.toggleRowSelection(row, selected);
}

/** 获取 ProTable 组件实例，用于高级操作 */
function getProTableRef() {
  return proTableRef.value;
}

defineExpose({
  getTableList,
  search,
  reset,
  clearSelection,
  getSelectionRows,
  setCurrentRow,
  toggleRowSelection,
  getProTableRef
});

// ============================================================
// 监听 API 配置变化，重新获取数据
// ============================================================
watch(
  () => [p.value.apiId, p.value.dataField, p.value.totalField],
  () => {
    if (dataSourceType.value === "api" && props.mode !== "design") {
      clearApiCache();
      getTableList();
    }
  }
);
</script>

<style scoped>
.pro-table-renderer {
  width: 100%;
}

.pro-table-renderer :deep(.table-search) {
  box-sizing: border-box;
  padding: var(--element-spacing);
  padding-bottom: 0;
  overflow-x: hidden;
  background-color: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  box-shadow: 0 0 12px rgb(0 0 0 / 5%);
  margin-bottom: 10px;
}

.is-design {
  pointer-events: none;
}

/* 表格头部可拖拽区域：覆盖父级 pointer-events:none，确保拖拽可交互 */
.table-header-zone {
  pointer-events: auto;
  position: relative;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  min-height: 16px;
  padding: 2px 0;
}

.table-header-zone.is-empty {
  border: 1px dashed #dcdfe6;
  border-radius: 4px;
  padding: 2px 8px;
  min-height: 20px;
  transition:
    border-color 0.2s,
    background-color 0.2s;
}

.table-header-zone.is-empty:hover {
  border-color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 5%, transparent);
}

.header-zone-draggable {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  min-height: 16px;
  width: 100%;
}

/* 预览/渲染态工具栏：各组件自成根节点，靠容器 gap 提供按钮间距 */
.header-zone-preview {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  max-width: 100%;
}

.header-empty-hint {
  font-size: 12px;
  color: #909399;
  pointer-events: none;
  user-select: none;
}

.header-child-item {
  position: relative;
  display: inline-flex;
  align-items: center;
  padding: 1px 2px;
  border: 1px solid transparent;
  border-radius: 3px;
  cursor: pointer;
  transition:
    border-color 0.2s,
    background 0.2s;
}

.header-child-item,
.header-child-item * {
  cursor: pointer !important;
  pointer-events: auto;
}

.header-child-item:hover {
  border-color: var(--el-color-primary);
}

.header-child-item.is-selected {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.header-child-toolbar {
  position: absolute;
  bottom: -20px;
  left: 0;
  height: 18px;
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--el-color-primary);
  color: white;
  font-size: 11px;
  padding: 0 6px;
  border-radius: 0 0 4px 4px;
  z-index: 10;
  white-space: nowrap;
}

.header-child-toolbar .toolbar-actions .el-icon {
  cursor: pointer !important;
  margin-left: 3px;
  font-size: 14px;
}

.header-child-toolbar .toolbar-actions .el-icon:hover {
  opacity: 0.7;
}

.header-child-content {
  display: inline-flex;
  align-items: center;
}

.ghost-item {
  opacity: 0.5;
}
</style>
