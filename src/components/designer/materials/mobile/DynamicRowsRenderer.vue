<template>
  <div ref="wrapperRef" class="dynamic-rows-mobile" :style="rootStyle">
    <!-- ==================== 设计模式：列配置拖拽区（一列一格） ==================== -->
    <template v-if="isDesign">
      <div class="dr-design">
        <div v-for="(col, index) in columnDefs" :key="col.field || `col-${index}`" class="dr-design-row">
          <div class="dr-design-label" :title="col.label || '(未命名)'">{{ col.label || "(未命名)" }}</div>
          <draggable
            :model-value="getColumnChildren(col.field)"
            :group="getColumnGroup(col.field)"
            :animation="200"
            item-key="id"
            class="dr-design-zone"
            :data-container-type="'dynamicRowsColumn'"
            :data-field="col.field"
            ghost-class="ghost-item"
            :move="handleDragMove"
            @update:model-value="(list: ComponentSchema[]) => onColumnUpdate(col.field, list)"
            @end="handleDragEnd"
          >
            <template #item="{ element }">
              <div class="dr-design-child">
                <span
                  class="dr-design-child-content"
                  :class="{ 'is-selected': designerContext?.selectedComponentId === element.id }"
                  @click.stop="designerContext?.selectComponent(element.id)"
                >
                  <ComponentRenderer :schema="element" mode="design" />
                </span>
                <van-icon
                  v-if="designerContext?.selectedComponentId === element.id"
                  name="delete-o"
                  color="#ee0a24"
                  class="dr-design-child-delete"
                  @mousedown.stop
                  @click.stop="removeColumnChild(element.id)"
                />
              </div>
            </template>
            <template #footer>
              <div v-if="!col.field" class="dr-design-hint">请先在属性面板设置列字段名</div>
              <div v-else-if="!getColumnChildren(col.field).length" class="dr-design-hint">拖入组件到此列</div>
            </template>
          </draggable>
        </div>
        <div class="dr-design-tip">一行一条明细数据；列可在属性面板「列配置」中增删排序</div>
      </div>
    </template>

    <!-- ==================== 预览/渲染模式：卡片式行编辑 ==================== -->
    <template v-else>
      <div v-if="!rows.length" class="dr-empty">
        <van-icon name="orders-o" size="32" color="#c8c9cc" />
        <span>暂无明细{{ showAddButton && canCreateRow && !isDisabled ? "，点击下方按钮新增" : "" }}</span>
      </div>

      <div v-for="(row, index) in rows" :key="index" class="dr-card">
        <div class="dr-card-header">
          <span class="dr-card-index">{{ showIndex ? index + 1 : "" }}</span>
          <span v-if="!isDisabled" class="dr-card-actions">
            <van-icon v-if="showCopyButton && canCreateRow" :name="COPY_ICON" class="dr-action-icon" @click.stop="handleCopyRow(row)" />
            <van-icon
              v-if="showDeleteButton && canDeleteRow"
              name="delete-o"
              color="#ee0a24"
              class="dr-action-icon"
              @click.stop="handleDeleteRow(row)"
            />
          </span>
        </div>
        <div class="dr-card-body">
          <div v-for="col in visibleColumnDefs" :key="col.field" class="dr-field-row">
            <div class="dr-field-label">{{ col.label || "(未命名)" }}</div>
            <div class="dr-field-content">
              <CardFieldCell :rows="rows" :row-model="row" :row-index="index" :field="col.field" :container-id="schema.id">
                <ComponentRenderer
                  v-if="col.field && getChildForColumn(col.field)"
                  :schema="getCellSchema(row, col.field)!"
                  :mode="mode"
                  :model-value="row[col.field]"
                  @update:model-value="val => onCellUpdate(row, col.field, val)"
                />
                <span v-else class="dr-field-empty">--</span>
              </CardFieldCell>
            </div>
          </div>
        </div>
      </div>

      <div v-if="showAddButton && canCreateRow && !isDisabled" class="dr-add" @click="handleAddRow()">
        <van-icon name="plus" />
        <span>新增</span>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * 移动端动态行渲染器（Vant 卡片式行编辑）
 *
 * 与 PC 动态行同一套数据模型：列来自 props.columns，单元格子组件按 child.field 绑定，
 * 行/列权限（props.__rowPerm / props.__columnPerms）、行增删复制、必填校验统一走
 * hooks/useSubTableRows，避免与 PC、卡片列表形成三份实现。
 */
import { computed, inject, ref, watch, defineAsyncComponent } from "vue";
import { showToast } from "vant";
import type { ComponentSchema } from "../../types";
import { DESIGNER_INJECTION_KEY } from "../../hooks/useDesigner";
import { handleDragMove, handleDragEnd } from "../../components/dragRules";
import errorHandler from "@/utils/errorHandler";
import draggable from "vuedraggable-es";
import CardFieldCell from "./CardFieldCell.vue";
import { buildCellSchema, useRowColumnPerms, useRowList, validateRows } from "../hooks/useSubTableRows";
import { usePageValidation, revealFieldError } from "../../renderer/pageValidation";

// 异步加载避免与 ComponentRenderer 循环引用
const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

/** 复制图标（Vant 4 图标库无 copy-o，使用内联 SVG data URI，与卡片列表保持一致） */
const COPY_ICON =
  "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%201024%201024'%20fill='%23969799'%3E%3Cpath%20d='M768%20832a128%20128%200%200%201-128%20128H192A128%20128%200%200%201%2064%20832V384a128%20128%200%200%201%20128-128v64a64%2064%200%200%200-64%2064v448a64%2064%200%200%200%2064%2064h448a64%2064%200%200%200%2064-64h64zM704%2064a64%2064%200%200%201%2064%2064v576a64%2064%200%200%201-64%2064H320a64%2064%200%200%201-64-64V128a64%2064%200%200%201%2064-64h384zM320%20128v576h384V128H320z'/%3E%3C/svg%3E";

defineOptions({ name: "MobileDynamicRowsRenderer" });

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: any[]];
}>();

/** 容器根节点（校验失败时滚动定位用） */
const wrapperRef = ref<HTMLElement>();

const designerContext = inject(DESIGNER_INJECTION_KEY, null);

const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => props.style || {});

// ============================================================
// 列配置
// ============================================================
interface ColumnDef {
  label: string;
  field: string;
  required?: boolean;
}

const columnDefs = computed<ColumnDef[]>(() => {
  const cols = props.schema.props?.columns;
  if (!Array.isArray(cols)) return [];
  return cols.filter((col: any) => col) as ColumnDef[];
});

// 列字段名同步：属性面板改列 field 时同步子组件 field（与 PC 动态行同口径）
let prevColumnFields = columnDefs.value.map(col => col.field);
watch(
  columnDefs,
  newDefs => {
    const newFields = newDefs.map(col => col.field);
    const children = props.schema.children || [];
    let changed = false;
    for (let i = 0; i < Math.min(prevColumnFields.length, newFields.length); i++) {
      const oldField = prevColumnFields[i];
      const newField = newFields[i];
      if (oldField === newField) continue;
      // 上一轮存在重复字段名时无法判定归属，跳过以免误迁移
      if (prevColumnFields.filter(field => field === oldField).length > 1) continue;
      for (const child of children) {
        if (child.field === oldField || (oldField === "" && child.field === "")) {
          child.field = newField;
          changed = true;
        }
      }
    }
    if (changed) props.schema.children = [...children];
    prevColumnFields = newFields;
  },
  { flush: "sync" }
);

// ============================================================
// 属性开关与权限
// ============================================================
const showAddButton = computed(() => props.schema.props?.showAddButton !== false);
const showDeleteButton = computed(() => props.schema.props?.showDeleteButton !== false);
const showCopyButton = computed(() => props.schema.props?.showCopyButton !== false);
const showIndex = computed(() => props.schema.props?.showIndex !== false);
const maxRows = computed(() => Number(props.schema.props?.maxRows) || 0);
const isDisabled = computed(() => !!(props.schema.props?.disabled || props.schema.props?.readonly));
/** 容器权限只读（详情查看态/整表只读）：只读口径传播到单元格 */
const containerReadonly = computed(
  () => props.schema.props?.readonly === true && props.schema.props?.disabled !== true
);

const { columnPerms, canCreateRow, canDeleteRow, isColumnWritable, isColumnHidden, isRowLocked } = useRowColumnPerms(
  () => props.schema
);

/**
 * 渲染列：设计态展示全部列；渲染态剔除隐藏列。
 * 必填以列绑定子组件的 props.required 为准（字段权限 APPLY 后已显式写回），
 * 无子组件时回退列配置的 required。
 */
const visibleColumnDefs = computed<ColumnDef[]>(() => {
  const cols = isDesign.value ? columnDefs.value : columnDefs.value.filter(col => !isColumnHidden(col.field));
  return cols.map(col => {
    const child = getChildForColumn(col.field);
    return { ...col, required: child ? child.props?.required === true : col.required === true };
  });
});

// ============================================================
// 列子组件管理
// ============================================================
function getColumnChildren(field: string): ComponentSchema[] {
  return (props.schema.children || []).filter(child => child.field === field);
}

const groupCache = new Map<string, any>();
function getColumnGroup(field: string) {
  if (!groupCache.has(field)) {
    groupCache.set(field, {
      name: "designer",
      put: () => getColumnChildren(field).length === 0
    });
  }
  return groupCache.get(field);
}

/** 渲染模式取该列第一个子组件（与 PC 一致，一列只允许一个组件） */
function getChildForColumn(field: string): ComponentSchema | undefined {
  return (props.schema.children || []).find(child => child.field === field);
}

function onColumnUpdate(columnField: string, updatedChildren: ComponentSchema[]) {
  const kept = updatedChildren.length > 1 ? [updatedChildren[0]] : updatedChildren;
  const others = (props.schema.children || []).filter(child => child.field !== columnField);
  for (const child of kept) {
    child.field = columnField;
    if (!child.props) child.props = {};
    child.props.showLabel = false;
  }
  props.schema.children = [...others, ...kept];
}

function removeColumnChild(childId: string) {
  props.schema.children = (props.schema.children || []).filter(child => child.id !== childId);
  if (designerContext?.selectedComponentId === childId) designerContext.selectComponent(props.schema.id);
}

// ============================================================
// 行数据（公共逻辑：useSubTableRows）
// ============================================================
function createEmptyRow(): Record<string, any> {
  const row: Record<string, any> = {};
  for (const col of visibleColumnDefs.value) row[col.field] = "";
  return row;
}

const {
  rows,
  onCellUpdate,
  addRow: addRowInternal,
  deleteRow,
  copyRow,
  getValue,
  setValue
} = useRowList({
  modelValue: () => props.modelValue,
  emitUpdate: value => emit("update:modelValue", value),
  eventHandlers: () => props.eventHandlers,
  createEmptyRow,
  canCreate: () => canCreateRow.value,
  canDelete: () => canDeleteRow.value,
  maxRows: () => maxRows.value,
  copyableFields: () => columnDefs.value.filter(col => isColumnWritable(col.field)).map(col => col.field),
  columnPerms: () => columnPerms.value,
  onError: (context, error) => {
    if (context === "remove") showToast(`删除失败: ${(error as any)?.message || error}`);
    else errorHandler(error);
  }
});

function handleAddRow() {
  addRowInternal();
}

function handleDeleteRow(row: any) {
  deleteRow(row);
}

function handleCopyRow(row: any) {
  copyRow(row);
}

// ============================================================
// 单元格 schema 与校验
// ============================================================
/**
 * 单元格 schema：权限限制优先（只读列与锁定行都不可写且必填失效），脚本设置不能解锁；
 * 只读列走只读语义（不灰化），update=false 的已保存行仍禁用灰化，同时命中以行锁定为准。
 */
function getCellSchema(row: any, field: string): ComponentSchema | undefined {
  const child = getChildForColumn(field);
  if (!child) return undefined;
  const columnLocked = !isColumnWritable(field) || containerReadonly.value;
  const rowLocked = isRowLocked(row);
  return buildCellSchema(child, { columnLocked, rowLocked });
}

async function validate(): Promise<{ valid: boolean; message: string }> {
  return validateRows({
    rows: rows.value,
    columns: visibleColumnDefs.value,
    isRowLocked,
    rowNoun: "行",
    customValidate: props.eventHandlers?.customValidate
  });
}

// 注册到整页校验：明细行的值不在主表字段树里，提交时必须由容器自己校验
usePageValidation(() => props.schema.label ?? "明细表", validate, {
  scrollContainerIntoView: () => {
    revealFieldError(wrapperRef.value);
  }
});

// ============================================================
// 暴露 API（与 PC 动态行同名，供 api.callMethod 使用）
// ============================================================
function addRow(rowData?: Record<string, any>, rowIndex?: number) {
  addRowInternal(rowData, rowIndex);
}

function removeRow(index: number) {
  if (index < 0 || index >= rows.value.length) return;
  deleteRow(rows.value[index]);
}

defineExpose({ getValue, setValue, addRow, removeRow, validate });
</script>

<style scoped>
.dynamic-rows-mobile {
  width: 100%;
}

/* ---------- 设计态 ---------- */
.dr-design {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 6px 0;
}

.dr-design-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.dr-design-label {
  flex-shrink: 0;
  width: 72px;
  padding-top: 6px;
  overflow: hidden;
  font-size: 12px;
  color: var(--van-gray-6, #969799);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dr-design-zone {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  gap: 4px;
  min-height: 34px;
  padding: 3px;
  border: 1px dashed var(--van-gray-4, #dcdee0);
  border-radius: 4px;
}

.dr-design-child {
  position: relative;
  display: flex;
  align-items: center;
}

.dr-design-child-content.is-selected {
  outline: 1px solid var(--van-primary-color, #1989fa);
}

.dr-design-child-delete {
  position: absolute;
  top: -6px;
  right: -6px;
  font-size: 14px;
  background: #fff;
  border-radius: 50%;
}

.dr-design-hint {
  font-size: 12px;
  line-height: 26px;
  color: var(--van-gray-5, #c8c9cc);
}

.dr-design-tip {
  margin-top: 4px;
  font-size: 12px;
  color: var(--van-gray-5, #c8c9cc);
}

/* ---------- 卡片行 ---------- */
.dr-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 20px 0;
  font-size: 13px;
  color: var(--van-gray-5, #c8c9cc);
}

.dr-card {
  margin-bottom: 10px;
  overflow: hidden;
  background: var(--van-background-2, #fff);
  border: 1px solid var(--van-border-color, #ebedf0);
  border-radius: 8px;
}

.dr-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  background: var(--van-gray-1, #f7f8fa);
  border-bottom: 1px solid var(--van-border-color, #ebedf0);
}

.dr-card-index {
  font-size: 13px;
  font-weight: 500;
  color: var(--van-gray-7, #646566);
}

.dr-card-actions {
  display: flex;
  gap: 12px;
}

.dr-action-icon {
  font-size: 18px;
  color: var(--van-gray-6, #969799);
}

.dr-card-body {
  padding: 4px 0;
}

.dr-field-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 12px;
}

.dr-field-label {
  flex-shrink: 0;
  width: 76px;
  font-size: 13px;
  color: var(--van-gray-7, #646566);
}

.dr-field-content {
  flex: 1;
  min-width: 0;
}

.dr-field-empty {
  font-size: 13px;
  color: var(--van-gray-5, #c8c9cc);
}

.dr-add {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 10px;
  font-size: 14px;
  color: var(--van-primary-color, #1989fa);
  border: 1px dashed var(--van-primary-color, #1989fa);
  border-radius: 8px;
}
</style>
