<template>
  <div ref="wrapperRef" class="card-list-wrapper" :style="rootStyle">
    <!-- ==================== 设计模式：字段配置拖拽区（一个字段一行） ==================== -->
    <template v-if="isDesign">
      <div class="card-list-design">
        <div v-for="(field, index) in fieldDefs" :key="field.id || field.field || index" class="field-drop-row">
          <div class="field-drop-label" :title="field.label || '(未命名)'">{{ field.label || "(未命名)" }}</div>
          <draggable
            :model-value="getFieldChildren(field.id)"
            :group="getFieldGroup(field.id)"
            :animation="200"
            item-key="id"
            class="field-drop-zone"
            :data-container-type="'cardListField'"
            :data-field="field.field"
            ghost-class="ghost-item"
            chosen-class="field-child-chosen"
            drag-class="dragging-item"
            :move="handleDragMove"
            @update:model-value="(list: ComponentSchema[]) => onFieldUpdate(field.id, list)"
            @end="handleDragEnd"
          >
            <template #item="{ element }">
              <div class="field-child-item">
                <span
                  class="field-child-content"
                  :class="{ 'is-selected': designerContext?.selectedComponentId === element.id }"
                  @click.stop="designerContext?.selectComponent(element.id)"
                >
                  <ComponentRenderer :schema="element" mode="design" />
                </span>
                <span v-if="designerContext?.selectedComponentId === element.id" class="field-child-toolbar" @mousedown.stop>
                  <!-- 动态组件绑定：静态 el-button 会在渲染函数顶部执行 resolveComponent，移动端未注册 Element Plus 时触发告警 -->
                  <component
                    :is="'el-button'"
                    :icon="Delete"
                    type="danger"
                    size="small"
                    text
                    circle
                    @click.stop="removeFieldChild(element.id)"
                  />
                </span>
              </div>
            </template>
            <template #footer>
              <div v-if="!field.field" class="field-empty-hint">请先在属性面板设置字段名</div>
              <div v-else-if="!getFieldChildren(field.id).length" class="field-empty-hint">拖入组件到此字段</div>
            </template>
          </draggable>
        </div>
        <div class="card-list-design-tip">一条数据一张卡片，卡片内一个字段一行；字段可在属性面板「字段配置」中增删排序</div>
      </div>
    </template>

    <!-- ==================== 预览/渲染模式：卡片列表 ==================== -->
    <template v-else>
      <div v-if="!rows.length" class="card-list-empty">
        <van-icon name="records-o" size="36" color="#c8c9cc" />
        <span>暂无数据{{ showAddButton && !isDisabled ? "，点击下方按钮新增" : "" }}</span>
      </div>

      <div v-for="(row, index) in rows" :key="index" class="card-item">
        <!-- 卡片头部：序号 + 操作按钮 -->
        <div class="card-item-header">
          <span class="card-item-index">{{ showIndex ? index + 1 : "" }}</span>
          <span v-if="!isDisabled" class="card-item-actions">
            <van-icon v-if="showCopyButton && canCreateRow" :name="COPY_ICON" class="card-action-icon" @click.stop="onCopyRow(row)" />
            <van-icon
              v-if="showDeleteButton && canDeleteRow"
              name="delete-o"
              color="#ee0a24"
              class="card-action-icon"
              @click.stop="onDeleteRow(row)"
            />
          </span>
        </div>
        <!-- 卡片体：一个字段一行，内容超过折叠高度时收起 -->
        <div class="card-item-body-wrap">
          <div
            class="card-item-body"
            :class="{ 'is-collapsed': isCollapsed(row) }"
            :style="bodyStyle(row)"
            :ref="el => setBodyEl(row, el)"
          >
            <div v-for="(field, index) in visibleFieldDefs" :key="field.id || field.field || index" class="card-field-row">
              <div class="card-field-label">{{ field.label || "(未命名)" }}</div>
              <div class="card-field-content">
                <CardFieldCell
                  :rows="rows"
                  :row-model="row"
                  :row-index="rows.indexOf(row)"
                  :field="field.field"
                  :container-id="schema.id"
                >
                  <ComponentRenderer
                    v-if="field.field && getChildForFieldId(field.id)"
                    :schema="getCellSchema(row, field)!"
                    :mode="mode"
                    :model-value="row[field.field]"
                    @update:model-value="val => onCellUpdate(row, field.field, val)"
                  />
                  <span v-else class="card-field-empty">--</span>
                </CardFieldCell>
              </div>
            </div>
          </div>
          <!-- 折叠遮罩 + 展开/收起按钮（仅内容超过折叠高度时显示） -->
          <div v-if="isOver(row)" class="card-item-collapse" @click="toggleCollapse(row)">
            <div v-if="isCollapsed(row)" class="collapse-mask" />
            <span class="collapse-btn">
              {{ isCollapsed(row) ? "展开" : "收起" }}
              <van-icon :name="isCollapsed(row) ? 'arrow-down' : 'arrow-up'" />
            </span>
          </div>
        </div>
      </div>

      <!-- 新增按钮 -->
      <div v-if="showAddButton && canCreateRow && !isDisabled" class="card-list-add" @click="onAddButtonClick">
        <van-icon name="plus" />
        <span>新增</span>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { reactive, computed, watch, inject, nextTick, ref, toRaw, defineAsyncComponent } from "vue";
import { Delete } from "@element-plus/icons-vue";
import { showToast, showConfirmDialog } from "vant";
import { VANT_Z_INDEX, resolveVantTeleport } from "./vantLayer";
import draggable from "vuedraggable-es";

/** Vant 的 DialogOptions 类型声明缺少 zIndex 字段（组件 props 实际支持），本地扩展 */
type VantDialogOptions = Parameters<typeof showConfirmDialog>[0] & { zIndex?: number | string };

/** 复制图标（Vant 4 图标库无 copy-o，使用内联 SVG data URI，颜色 #969799 与工具栏图标一致） */
const COPY_ICON =
  "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%201024%201024'%20fill='%23969799'%3E%3Cpath%20d='M768%20832a128%20128%200%200%201-128%20128H192A128%20128%200%200%201%2064%20832V384a128%20128%200%200%201%20128-128v64a64%2064%200%200%200-64%2064v448a64%2064%200%200%200%2064%2064h448a64%2064%200%200%200%2064-64h64zM704%2064a64%2064%200%200%201%2064%2064v576a64%2064%200%200%201-64%2064H320a64%2064%200%200%201-64-64V128a64%2064%200%200%201%2064-64h384zM320%20128v576h384V128H320z'/%3E%3C/svg%3E";
import type { ComponentSchema } from "../../types";
import { DESIGNER_INJECTION_KEY } from "../../hooks/useDesigner";
import { handleDragMove, handleDragEnd } from "../../components/dragRules";
import CardFieldCell from "./CardFieldCell.vue";
import errorHandler from "@/utils/errorHandler";
import { buildCellSchema, useRowColumnPerms, useRowList, validateRows, type CellOverride } from "../hooks/useSubTableRows";
import { usePageValidation, revealFieldError } from "../../renderer/pageValidation";

// 异步加载避免与 ComponentRenderer 循环引用
const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

defineOptions({ name: "CardListRenderer" });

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

// 设计器上下文（设计模式使用）
const designerContext = inject(DESIGNER_INJECTION_KEY, null);

// 设计模式下字段拖拽区需要交互（点击选中、拖入组件），不能禁用指针事件；仅透传外部样式
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => props.style || {});

// ============================================================
// 字段配置（从 props.fields 读取，一个字段对应卡片内一行）
// ============================================================
interface FieldDef {
  label: string;
  field: string;
  /** 字段唯一 ID：子组件通过 fieldId 与之绑定（新增字段时自动生成，字段名可随意修改） */
  id: string;
  required?: boolean;
}

const fieldDefs = computed<FieldDef[]>(() => {
  const fields = props.schema.props?.fields;
  if (Array.isArray(fields)) {
    return fields.filter((f: any) => f);
  }
  return [];
});

// 字段配置变化同步：子组件通过 fieldId 与字段 ID 显式绑定（新增字段时自动生成随机 ID），
// 字段改名/排序不影响绑定；字段被删除时同步移除其对应的子组件
watch(
  fieldDefs,
  newDefs => {
    // 清理已删除字段对应的子组件（fieldId 已不在字段列表中）
    const validIds = new Set(newDefs.map(f => f.id));
    const children = props.schema.children || [];
    const filtered = children.filter(c => !c?.fieldId || validIds.has(c.fieldId));
    if (filtered.length !== children.length) {
      props.schema.children = filtered;
    }
  },
  { flush: "sync" }
);

// ============================================================
// 属性开关
// ============================================================
const showAddButton = computed(() => props.schema.props?.showAddButton !== false);
const showDeleteButton = computed(() => props.schema.props?.showDeleteButton !== false);
const showCopyButton = computed(() => props.schema.props?.showCopyButton === true);
const showIndex = computed(() => props.schema.props?.showIndex !== false);
const maxRows = computed(() => props.schema.props?.maxRows || 0);
const isDisabled = computed(() => (props.schema.props?.disabled || props.schema.props?.readonly) ?? false);
/** 容器权限只读（详情查看态/整表只读）：只读口径传播到单元格 */
const containerReadonly = computed(
  () => props.schema.props?.readonly === true && props.schema.props?.disabled !== true
);

// ============================================================
// 字段权限（运行时由表单页写入 props.__rowPerm / props.__columnPerms）
// 无权限数据（设计态、预览、未启用权限）时按原有行为全放开。
// ============================================================
const { columnPerms, canCreateRow, canDeleteRow, isColumnWritable, isColumnHidden, isRowLocked } = useRowColumnPerms(
  () => props.schema
);

/**
 * 渲染字段：设计态展示全部字段；渲染态剔除隐藏字段。
 * 必填以字段绑定子组件的 props.required 为准（字段权限 APPLY 后已显式写回），
 * 无子组件时回退字段配置的 required。
 */
const visibleFieldDefs = computed<FieldDef[]>(() => {
  const fields = isDesign.value ? fieldDefs.value : fieldDefs.value.filter(f => !isColumnHidden(f.field));
  return fields.map(f => {
    const child = getChildForFieldId(f.id);
    return { ...f, required: child ? child.props?.required === true : f.required === true };
  });
});

const collapseHeight = computed(() => {
  const h = Number(props.schema.props?.collapseHeight);
  return isNaN(h) || h <= 0 ? 200 : h;
});
/** 「默认收起」配置：仅作为行首次创建时的初始折叠状态，之后由用户操作决定 */
const defaultCollapsed = computed(() => props.schema.props?.collapsed !== false);

// ============================================================
// 字段子组件管理（一个字段只能拖入一个组件，子组件通过 fieldId 与字段 ID 绑定）
// ============================================================

/** 按字段 ID 获取某字段的子组件（字段 ID 为空时不匹配，避免空字段误绑其他组件的 fieldId） */
function getChildForFieldId(fieldId?: string): ComponentSchema | undefined {
  if (!fieldId) return undefined;
  return (props.schema.children || []).find(c => c?.fieldId === fieldId);
}

/** 获取某字段的子组件列表（设计模式拖拽区使用） */
function getFieldChildren(fieldId?: string): ComponentSchema[] {
  const child = getChildForFieldId(fieldId);
  return child ? [child] : [];
}

/** 缓存 group 对象，避免每次渲染创建新引用导致 vuedraggable 重新初始化 */
const groupCache = new Map<string, any>();
function getFieldGroup(fieldId: string) {
  if (!groupCache.has(fieldId)) {
    groupCache.set(fieldId, {
      name: "designer",
      put: () => getFieldChildren(fieldId).length === 0
    });
  }
  return groupCache.get(fieldId);
}

/** 字段 draggable 更新回调：组件与字段 ID 绑定 */
function onFieldUpdate(fieldId: string, updatedChildren: ComponentSchema[]) {
  // 每个字段限一个组件，超出时只保留第一个
  const child = updatedChildren[0];
  const result = (props.schema.children || []).filter(c => c?.fieldId !== fieldId);
  if (child) {
    child.fieldId = fieldId;
    result.push(child);
  }
  props.schema.children = result;
}

/** 移除字段中的子组件 */
function removeFieldChild(childId: string) {
  props.schema.children = (props.schema.children || []).filter(c => c?.id !== childId);
  if (designerContext?.selectedComponentId === childId) {
    designerContext.selectComponent(props.schema.id);
  }
}

// ============================================================
// 折叠状态管理（以行对象为 key，避免删除行后索引错位）
// 注意：必须在任何 immediate watch 之前声明，否则 TDZ 报错
// ============================================================
interface CollapseState {
  /** 内容是否超过折叠高度（决定是否显示展开/收起按钮） */
  over: boolean;
  /**
   * 当前是否处于收起状态：
   * - 首次创建时取「默认收起」配置值
   * - measure 在内容未超阈值时重置为 false（无法收起低于阈值的内容）
   * - 用户点击 toggleCollapse 切换
   * - 行重建时通过 migrateCollapseStates 按索引迁移（不读配置）
   */
  collapsed: boolean;
}

const collapseStates = new Map<any, CollapseState>();
const bodyEls = new Map<any, HTMLElement>();

// ============================================================
// 行数据管理
// ============================================================
function createEmptyRow(): Record<string, any> {
  const row: Record<string, any> = {};
  for (const field of visibleFieldDefs.value) {
    row[field.field] = "";
  }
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
  copyableFields: () => fieldDefs.value.filter(f => isColumnWritable(f.field)).map(f => f.field),
  columnPerms: () => columnPerms.value,
  rowsWatchFlush: "post",
  // 行对象被外部回写重建时按索引迁移折叠状态（保持用户已做出的展开/收起选择）
  onRowsReplaced: (next, prev) => {
    migrateCollapseStates(next, prev);
    measureAll();
  },
  // 行内值变化可能改变卡片高度（如输入多行文字），重新测量折叠状态
  onRowsChanged: measureAll,
  onError: (context, e) => {
    if (context === "remove") {
      showToast({ message: `删除失败: ${(e as any)?.message || e}`, zIndex: VANT_Z_INDEX, teleport: resolveVantTeleport() });
    } else {
      errorHandler(e);
    }
  }
});

function handleAddRow() {
  addRowInternal();
}

function handleDeleteRow(row: Record<string, any>) {
  deleteRow(row);
}

function handleCopyRow(row: Record<string, any>) {
  copyRow(row);
}

/** 新增按钮点击：如果配置了 addClick 事件则覆盖默认行为 */
function onAddButtonClick() {
  if (maxRows.value > 0 && rows.value.length >= maxRows.value) {
    showToast({ message: `最多只能新增 ${maxRows.value} 张卡片`, zIndex: VANT_Z_INDEX, teleport: resolveVantTeleport() });
    return;
  }
  if (props.eventHandlers?.addClick) {
    props.eventHandlers.addClick(rows.value);
    return;
  }
  handleAddRow();
}

/** 删除按钮点击：如果配置了 deleteClick 事件则覆盖默认行为 */
async function onDeleteRow(row: Record<string, any>) {
  if (props.eventHandlers?.deleteClick) {
    props.eventHandlers.deleteClick(rows.value, toRaw(row), rows.value.indexOf(row));
    return;
  }
  // 删除前弹出确认框，用户取消时静默返回
  const dialogOptions: VantDialogOptions = {
    title: "删除确认",
    message: "确定删除该条数据吗？",
    zIndex: VANT_Z_INDEX,
    teleport: resolveVantTeleport()
  };
  try {
    await showConfirmDialog(dialogOptions);
  } catch {
    return;
  }
  handleDeleteRow(row);
}

/** 复制按钮点击 */
function onCopyRow(row: Record<string, any>) {
  handleCopyRow(row);
}

// ============================================================
// 折叠状态管理（声明已上移至「行数据管理」之前，见上文）
// ============================================================

function ensureState(row: any): CollapseState {
  let s = collapseStates.get(row);
  if (!s) {
    // 初始折叠状态取「默认收起」配置值：仅在此行首次创建时应用一次，
    // 之后折叠状态完全由用户主动点击和 measure（内容未超阈值时重置为展开）决定，
    // 数据回写/行重建通过 migrateCollapseStates 按索引迁移，不读配置值
    s = reactive({
      over: false,
      collapsed: defaultCollapsed.value
    });
    collapseStates.set(row, s);
  }
  return s;
}

/** 清理已不存在的行对应的折叠状态与元素引用 */
function cleanupCollapseStates() {
  const current = new Set(rows.value);
  for (const key of collapseStates.keys()) {
    if (!current.has(key)) collapseStates.delete(key);
  }
  for (const key of bodyEls.keys()) {
    if (!current.has(key)) bodyEls.delete(key);
  }
}

/** 按索引迁移折叠状态：行对象被重建（modelValue 回写 / setValue）时保留用户已做出的展开/收起选择 */
function migrateCollapseStates(newRows: any[], oldRows: any[]) {
  const oldStates = oldRows.map(r => collapseStates.get(r));
  collapseStates.clear();
  bodyEls.clear();
  newRows.forEach((row, i) => {
    const oldState = oldStates[i];
    if (oldState) {
      collapseStates.set(row, reactive({ over: oldState.over, collapsed: oldState.collapsed }));
    }
  });
}

/** 函数式 ref：收集卡片 body 元素，供高度测量 */
function setBodyEl(row: any, el: any) {
  if (el) {
    bodyEls.set(row, el as HTMLElement);
    nextTick(() => measure(row));
  } else {
    bodyEls.delete(row);
  }
}

/** 测量单张卡片内容是否超过折叠高度 */
function measure(row: any) {
  const el = bodyEls.get(row);
  if (!el) return;
  const s = ensureState(row);
  // scrollHeight 返回内容完整高度（不受 max-height + overflow 裁剪影响）
  const over = el.scrollHeight > collapseHeight.value;
  s.over = over;
  // 内容未超阈值时必须展开（低于阈值无法收起）；
  // 内容超阈值时不改变 collapsed —— 避免内容增长跨越阈值时自动收起影响体验
  // （首次加载时 collapsed 由 ensureState 取「默认收起」配置值，此处不覆盖）
  if (!over) s.collapsed = false;
}

/** 重新测量所有卡片（行数据变化、字段配置变化后调用） */
function measureAll() {
  nextTick(() => {
    cleanupCollapseStates();
    bodyEls.forEach((_el, row) => measure(row));
  });
}

function isOver(row: any): boolean {
  return ensureState(row).over;
}

function isCollapsed(row: any): boolean {
  return ensureState(row).collapsed;
}

function toggleCollapse(row: any) {
  const s = ensureState(row);
  s.collapsed = !s.collapsed;
}

function bodyStyle(row: any) {
  const s = ensureState(row);
  return {
    maxHeight: s.collapsed && s.over ? `${collapseHeight.value}px` : "none"
  };
}

// 字段配置变化后重新测量（字段增删会改变卡片高度）
watch(fieldDefs, () => measureAll(), { deep: true, flush: "post" });
// 折叠高度变化后重新测量
watch(collapseHeight, () => measureAll(), { flush: "post" });

// ============================================================
// 单元格级别状态管理（支持按行设置 disabled / readonly）
// ============================================================
const cellOverrides = reactive<Record<string, CellOverride>>({});

/**
 * 获取字段单元格的 schema（清空 label 避免与字段行标题重复显示 + 合并字段权限与 per-row 状态覆盖）。
 * 权限限制优先：只读字段与锁定卡片都不可写，脚本不能解锁；只读字段走只读语义（不灰化），
 * update=false 的已保存卡片仍禁用灰化，同时命中以卡片锁定为准；锁定卡片上的必填标记同样失效。
 */
function getCellSchema(row: any, field: FieldDef): ComponentSchema | undefined {
  const child = getChildForFieldId(field.id);
  if (!child) return undefined;
  const rowIndex = rows.value.indexOf(row);
  const override = rowIndex >= 0 && field.field ? cellOverrides[`${rowIndex}:${field.field}`] : undefined;
  const columnLocked = field.field ? !isColumnWritable(field.field) || containerReadonly.value : false;
  const rowLocked = field.field ? isRowLocked(row) : false;
  // 卡片字段行已显示字段标题，子组件隐藏自带 label（避免重复显示）
  return buildCellSchema(child, { override, columnLocked, rowLocked, label: "" });
}

/** 按行设置指定字段的禁用状态 */
function setCellDisabled(rowIndex: number, fieldOrId: string, disabled: boolean) {
  const field = resolveField(fieldOrId);
  if (!field) return;
  cellOverrides[`${rowIndex}:${field}`] = { ...(cellOverrides[`${rowIndex}:${field}`] || {}), disabled };
}

/** 按行设置指定字段的只读状态 */
function setCellReadonly(rowIndex: number, fieldOrId: string, readonly: boolean) {
  const field = resolveField(fieldOrId);
  if (!field) return;
  cellOverrides[`${rowIndex}:${field}`] = { ...(cellOverrides[`${rowIndex}:${field}`] || {}), readonly };
}

/** 将字段名或组件 ID 解析为字段名 */
function resolveField(fieldOrId: string): string | undefined {
  // 优先作为字段名查找
  if (fieldDefs.value.some(f => f.field === fieldOrId)) return fieldOrId;
  // 作为子组件 ID 查找：通过 fieldId 反查其所属字段
  const child = (props.schema.children || []).find(c => c.id === fieldOrId);
  if (!child) return undefined;
  return fieldDefs.value.find(f => f.id === child.fieldId)?.field;
}

// ============================================================
// 暴露 API 方法
// ============================================================
function addRow(rowData?: Record<string, any>) {
  addRowInternal(rowData);
}

function removeRow(index: number) {
  const row = rows.value[index];
  if (!row) return;
  deleteRow(row);
}

async function validate(): Promise<{ valid: boolean; message: string }> {
  return validateRows({
    rows: rows.value,
    columns: visibleFieldDefs.value,
    isRowLocked,
    rowNoun: "张卡片",
    customValidate: props.eventHandlers?.customValidate
  });
}

// 注册到整页校验：卡片列表的值不在主表字段树里，提交时必须由容器自己校验
usePageValidation(() => props.schema.label ?? "卡片列表", validate, {
  scrollContainerIntoView: () => {
    revealFieldError(wrapperRef.value);
  }
});

defineExpose({ getValue, setValue, addRow, removeRow, validate, setCellDisabled, setCellReadonly });
</script>

<style scoped>
.card-list-wrapper {
  width: 100%;
}

/* ==================== 设计模式 ==================== */
.card-list-design {
  border: 1px dashed #dcdfe6;
  border-radius: 6px;
  padding: 8px;
  background: #fafafa;
}

.field-drop-row {
  display: flex;
  align-items: stretch;
  gap: 8px;
  margin-bottom: 8px;
}

.field-drop-row:last-of-type {
  margin-bottom: 0;
}

.field-drop-label {
  flex-shrink: 0;
  width: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  color: #606266;
  background: #fff;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  padding: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.field-drop-zone {
  flex: 1;
  min-height: 40px;
  padding: 4px;
  background: #fff;
  border: 1px dashed #dcdfe6;
  border-radius: 4px;
  transition:
    border-color 0.2s,
    background-color 0.2s;
}

.field-empty-hint {
  color: #909399;
  font-size: 12px;
  text-align: center;
  padding: 10px 0;
}

.field-child-item {
  position: relative;
  padding: 4px;
  border: 1px solid transparent;
  border-radius: 4px;
  cursor: grab;
  transition:
    border-color 0.2s,
    box-shadow 0.2s;
}

.field-child-item:hover {
  border-color: var(--el-color-primary);
}

.field-child-content {
  display: block;
  cursor: pointer;
}

.field-child-content.is-selected {
  outline: 2px solid var(--el-color-primary);
  border-radius: 4px;
}

.field-child-toolbar {
  position: absolute;
  top: -8px;
  right: -4px;
  z-index: 10;
  display: flex;
  gap: 2px;
  background: #fff;
  border-radius: 4px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.15);
  padding: 1px;
}

.card-list-design-tip {
  margin-top: 8px;
  font-size: 12px;
  color: #909399;
  text-align: center;
}

/* 拖拽过程中的幽灵占位 */
:deep(.ghost-item) {
  opacity: 0.4;
  border: 2px dashed #409eff !important;
  border-radius: 4px;
  background: rgba(64, 158, 255, 0.08);
}

/* 被选中的拖拽元素 */
:deep(.field-child-chosen) {
  box-shadow: 0 2px 12px rgba(64, 158, 255, 0.3);
  border-color: #409eff;
}

/* ==================== 预览/渲染模式 ==================== */
.card-list-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 32px 0;
  color: #969799;
  font-size: 13px;
}

.card-item {
  background: #fff;
  border-radius: 8px;
  margin-bottom: 12px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
  overflow: hidden;
}

.card-item-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 12px;
  border-bottom: 1px solid #f2f3f5;
  font-size: 12px;
  color: #969799;
  background: #fafafa;
}

.card-item-index {
  font-weight: 500;
}

.card-item-actions {
  display: flex;
  align-items: center;
  gap: 14px;
}

.card-action-icon {
  font-size: 18px;
  color: #969799;
  padding: 2px;
}

.card-action-icon:active {
  opacity: 0.6;
}

.card-item-body-wrap {
  position: relative;
}

.card-item-body {
  transition: max-height 0.3s ease;
  overflow: hidden;
}

.card-field-row {
  display: flex;
  align-items: flex-start;
  padding: 9px 12px;
  font-size: 14px;
}

.card-field-row + .card-field-row {
  border-top: 1px solid #f2f3f5;
}

.card-field-label {
  flex-shrink: 0;
  width: 76px;
  margin-right: 8px;
  color: #969799;
  line-height: 24px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-field-content {
  flex: 1;
  min-width: 0;
  line-height: 24px;
}

.card-field-empty {
  color: #c8c9cc;
}

.card-item-collapse {
  position: relative;
  text-align: center;
}

.collapse-mask {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 100%;
  height: 36px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0), #ffffff);
  pointer-events: none;
}

.collapse-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 6px 0 8px;
  color: #1989fa;
  font-size: 13px;
  cursor: pointer;
}

.collapse-btn:active {
  opacity: 0.6;
}

.card-list-add {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 10px 0;
  border: 1px dashed #c8c9cc;
  border-radius: 8px;
  background: #fff;
  color: #1989fa;
  font-size: 14px;
  cursor: pointer;
}

.card-list-add:active {
  opacity: 0.7;
}

/* 卡片内 Vant 字段组件去除自身 label 区域（字段标题由卡片行展示），
   同时避免字段上下默认边距导致行内撑高 */
:deep(.card-field-content .van-field) {
  padding: 0;
  line-height: 24px;
}

:deep(.card-field-content .van-cell::after) {
  display: none;
}

:deep(.card-field-content .van-field__label) {
  display: none;
}

/* 卡片内字段组件若带 label（未清除成功的情况）也隐藏 */
:deep(.card-field-content .van-field--left .van-field__label) {
  display: none;
}
</style>
