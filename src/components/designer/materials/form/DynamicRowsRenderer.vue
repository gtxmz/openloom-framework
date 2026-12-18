<template>
  <el-form-item
    :label-width="effectiveLabelWidth"
    :prop="schema.field"
    :required="formRequired"
    :rules="formRules"
    :style="style"
  >
    <template #label>
      <FormItemLabelRenderer
        :label-children="labelChildren"
        :has-label-children="hasLabelChildren"
        :label="formLabel"
        :form-size="formSize"
        :required="required"
        :mode="mode"
        :show-label="showLabel"
        :style="style"
        @update:label-children="onLabelChildrenUpdate"
      />
    </template>
    <div ref="wrapperRef" class="dynamic-rows-wrapper" :class="{ 'is-design': mode === 'design' }">
      <template v-if="mode === 'design'">
        <!-- 设计模式工具栏：左侧可拖入组件 + 右侧操作按钮（不可点击） -->
        <div v-if="showToolbar" class="dynamic-rows-toolbar design-toolbar">
          <draggable
            :model-value="getToolbarChildren()"
            :group="getToolbarGroup()"
            :animation="200"
            item-key="id"
            class="toolbar-drop-zone"
            :data-container-type="'dynamicRowsToolbar'"
            ghost-class="ghost-item"
            :move="handleDragMove"
            @update:model-value="onToolbarDropZoneUpdate"
            @end="handleDragEnd"
          >
            <template #item="{ element }">
              <div class="toolbar-drop-item">
                <span
                  class="toolbar-drop-content"
                  :class="{ 'is-selected': designerContext?.selectedComponentId === element.id }"
                  @click.stop="designerContext?.selectComponent(element.id)"
                >
                  <ComponentRenderer :schema="element" mode="design" />
                </span>
                <span v-if="designerContext?.selectedComponentId === element.id" class="toolbar-child-toolbar" @mousedown.stop>
                  <el-button :icon="Delete" type="danger" size="small" text circle @click.stop="removeToolbarChild(element.id)" />
                </span>
              </div>
            </template>
            <template #footer>
              <span v-if="!getToolbarChildren().length" class="toolbar-drop-hint">拖入组件到工具栏</span>
            </template>
          </draggable>
          <span class="toolbar-actions">
            <el-button v-if="showAddButton" circle plain disabled>
              <Icon icon="ep:plus" width="20" />
            </el-button>
            <el-button v-if="showDeleteButton" circle plain type="danger" disabled>
              <Icon icon="ep:delete" width="20" />
            </el-button>
            <el-button v-if="showCopyButton" circle plain disabled>
              <Icon icon="ep:copy-document" width="20" />
            </el-button>
            <el-button v-for="btn in toolbarButtons" :key="btn.id" circle plain :type="(btn.type as any) || ''" disabled>
              <IconValue v-if="getButtonIcon(btn)" :icon="getButtonIcon(btn)" :size="20" />
            </el-button>
          </span>
        </div>
        <!-- 设计模式：表格 + 每列一个 draggable 可拖拽区域 -->
        <el-table :data="designSampleData" :border="true" :size="tableSize" style="width: 100%">
          <el-table-column v-if="showIndex" type="index" label="#" width="50" align="center" />
          <el-table-column
            v-for="(col, index) in columnDefs"
            :key="col.field || index"
            :label="col.label || '(未命名)'"
            :width="col.width || undefined"
            min-width="150"
            :align="col.align || 'center'"
          >
            <template #default>
              <draggable
                :model-value="getColumnChildren(col.field)"
                :group="getColumnGroup(col.field)"
                :animation="200"
                item-key="id"
                class="column-drop-zone"
                :data-container-type="'dynamicRowsColumn'"
                :data-column-field="col.field"
                ghost-class="ghost-item"
                chosen-class="column-child-chosen"
                drag-class="dragging-item"
                :move="handleDragMove"
                @update:model-value="(list: ComponentSchema[]) => onColumnUpdate(col.field, list)"
                @end="handleDragEnd"
              >
                <template #item="{ element }">
                  <div class="column-child-item">
                    <span
                      class="column-child-content"
                      :class="{ 'is-selected': designerContext?.selectedComponentId === element.id }"
                      @click.stop="designerContext?.selectComponent(element.id)"
                    >
                      <ComponentRenderer :schema="element" mode="design" />
                    </span>
                    <span v-if="designerContext?.selectedComponentId === element.id" class="column-child-toolbar" @mousedown.stop>
                      <el-button
                        :icon="Delete"
                        type="danger"
                        size="small"
                        text
                        circle
                        @click.stop="removeColumnChild(element.id)"
                      />
                    </span>
                  </div>
                </template>
                <template #footer>
                  <div v-if="!col.field" class="column-empty-hint column-field-hint">请先设置字段名</div>
                  <div v-else-if="!getColumnChildren(col.field).length" class="column-empty-hint column-drop-placeholder">
                    拖入组件到此列
                  </div>
                </template>
              </draggable>
            </template>
          </el-table-column>
          <!-- 设计模式：操作列（可拖入多个组件，不对应字段数据） -->
          <el-table-column
            v-if="showOperationColumn"
            label="操作"
            :width="operationColumnWidth"
            :fixed="operationColumnFixed ? 'right' : false"
            :align="operationColumnAlign"
            min-width="150"
          >
            <template #default>
              <draggable
                :model-value="getOperationColumnChildren()"
                :group="getOperationColumnGroup()"
                :animation="200"
                item-key="id"
                class="column-drop-zone operation-drop-zone"
                :data-container-type="'dynamicRowsColumn'"
                :data-column-field="'_operation'"
                ghost-class="ghost-item"
                chosen-class="column-child-chosen"
                drag-class="dragging-item"
                :move="handleDragMove"
                @update:model-value="(list: ComponentSchema[]) => onOperationColumnUpdate(list)"
                @end="handleDragEnd"
              >
                <template #item="{ element }">
                  <div class="column-child-item">
                    <span
                      class="column-child-content"
                      :class="{ 'is-selected': designerContext?.selectedComponentId === element.id }"
                      @click.stop="designerContext?.selectComponent(element.id)"
                    >
                      <ComponentRenderer :schema="element" mode="design" />
                    </span>
                    <span v-if="designerContext?.selectedComponentId === element.id" class="column-child-toolbar" @mousedown.stop>
                      <el-button
                        :icon="Delete"
                        type="danger"
                        size="small"
                        text
                        circle
                        @click.stop="removeOperationColumnChild(element.id)"
                      />
                    </span>
                  </div>
                </template>
                <template #footer>
                  <div v-if="!getOperationColumnChildren().length" class="column-empty-hint column-drop-placeholder">
                    拖入组件到此列
                  </div>
                </template>
              </draggable>
            </template>
          </el-table-column>
        </el-table>
      </template>

      <template v-else>
        <!-- 预览/渲染模式 -->
        <div v-if="showToolbar && !isDisabled" class="dynamic-rows-toolbar preview-toolbar">
          <div v-if="getToolbarChildren().length" class="toolbar-children">
            <ComponentRenderer
              v-for="child in getToolbarChildren()"
              :key="child.id"
              :schema="child"
              :mode="mode"
              :model-value="getToolbarValue(child)"
            />
          </div>
          <span class="toolbar-actions">
            <el-tooltip v-if="showAddButton && canCreateRow" content="新增行" placement="top">
              <el-button :disabled="isDisabled || (maxRows > 0 && rows.length >= maxRows)" circle plain @click="onAddButtonClick">
                <Icon icon="ep:plus" width="20" />
              </el-button>
            </el-tooltip>
            <el-tooltip v-if="showDeleteButton && canDeleteRow" content="删除选中行" placement="top">
              <el-button
                :disabled="isDisabled || selectedRows.length === 0"
                type="danger"
                circle
                plain
                @click="onDeleteButtonClick"
              >
                <Icon icon="ep:delete" width="20" />
              </el-button>
            </el-tooltip>
            <el-tooltip v-if="showCopyButton && canCreateRow" content="复制选中行" placement="top">
              <el-button :disabled="isDisabled || selectedRows.length === 0" circle plain @click="onCopyButtonClick">
                <Icon icon="ep:copy-document" width="20" />
              </el-button>
            </el-tooltip>
            <el-tooltip
              v-for="btn in toolbarButtons"
              :key="btn.id"
              :content="btn.tooltip"
              :disabled="!btn.tooltip"
              placement="top"
            >
              <el-button
                :disabled="isDisabled || buttonEnabledStates[btn.id] === false"
                circle
                plain
                :type="(btn.type as any) || ''"
                @click="onCustomButtonClick(btn)"
              >
                <IconValue v-if="getButtonIcon(btn)" :icon="getButtonIcon(btn)" :size="20" />
              </el-button>
            </el-tooltip>
          </span>
        </div>
        <el-table
          :data="tableData"
          :border="true"
          :size="tableSize"
          :empty-text="showToolbar ? '暂无数据，请点击工具栏新增按钮' : '暂无数据'"
          style="width: 100%"
          @selection-change="handleSelectionChange"
        >
          <el-table-column v-if="showSelectionColumn" type="selection" width="55" align="center" />
          <el-table-column v-if="showIndex" type="index" label="#" width="50" align="center" />
          <el-table-column
            v-for="(col, index) in visibleColumnDefs"
            :key="col.field || index"
            :label="col.label || '(未命名)'"
            :width="col.width || undefined"
            min-width="120"
            :align="col.align || 'center'"
          >
            <template #default="{ row }">
              <CellFormWrapper
                v-if="col.field && getChildForColumn(col.field)"
                :rows="rows"
                :row-model="row"
                :row-index="rows.indexOf(row)"
                :field="col.field"
                :container-id="schema.id"
              >
                <ComponentRenderer
                  :schema="getCellSchema(row, col.field)!"
                  :mode="mode"
                  :model-value="row[col.field]"
                  @update:model-value="val => onCellUpdate(row, col.field, val)"
                />
              </CellFormWrapper>
            </template>
          </el-table-column>
          <!-- 渲染模式：操作列（可拖入多个组件，field 为空，不对应字段数据） -->
          <el-table-column
            v-if="showOperationColumn"
            label="操作"
            :width="operationColumnWidth"
            :fixed="operationColumnFixed ? 'right' : false"
            :align="operationColumnAlign"
          >
            <template #default="{ row }">
              <CellFormWrapper :rows="rows" :row-model="row" :row-index="rows.indexOf(row)" :field="''" :container-id="schema.id">
                <div class="operation-cell-content">
                  <ComponentRenderer v-for="child in getOperationColumnChildren()" :key="child.id" :schema="child" :mode="mode" />
                </div>
              </CellFormWrapper>
            </template>
          </el-table-column>
        </el-table>
      </template>
    </div>
  </el-form-item>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, inject, toRaw, onMounted } from "vue";
import type { Ref } from "vue";
import { Delete } from "@element-plus/icons-vue";
import { ElMessage } from "element-plus";
import draggable from "vuedraggable-es";
import { ComponentRenderer } from "../index";
import type { ComponentSchema, PageSchema } from "../../types";
import { useFormItem } from "../useFormItem";
import FormItemLabelRenderer from "../FormItemLabelRenderer.vue";
import CellFormWrapper from "./CellFormWrapper.vue";
import { handleDragMove, handleDragEnd } from "../../components/dragRules";
import { DESIGNER_INJECTION_KEY } from "../../hooks/useDesigner";
import { activateExecution, deactivateExecution, COMPONENT_API_KEY } from "../../hooks/useComponentAPI";
import errorHandler from "@/utils/errorHandler";
import { Icon } from "@iconify/vue/offline";
import IconValue from "@/components/IconValue/index.vue";
import { buildCellSchema, useRowColumnPerms, useRowList, validateRows, type CellOverride } from "../hooks/useSubTableRows";
import { usePageValidation, revealFieldError } from "../../renderer/pageValidation";

/** AsyncFunction 构造器，用于执行自定义工具栏按钮代码 */
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

defineOptions({ name: "DynamicRowsRenderer" });

// inject API 上下文（由父 ComponentRenderer provide）
const apiContext = inject(COMPONENT_API_KEY, { componentAPI: undefined, callApi: undefined });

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

// 表单元数据
const {
  formLabel,
  formLabelWidth,
  formSize,
  required,
  formRequired,
  formRules,
  labelChildren,
  hasLabelChildren,
  onLabelChildrenUpdate,
  showLabel
} = useFormItem(() => props.schema);

// 页面级上下文
const pageSchema = inject<Ref<PageSchema>>("designerPageSchema", undefined!);
// 设计器上下文（设计模式使用）
const designerContext = inject(DESIGNER_INJECTION_KEY, null);

// 注入页面级 formData（工具栏组件需要读取默认值）
const formData = inject<Record<string, any>>("designerFormData", undefined!);
// 工具栏组件直接使用页面级 designerSetField（由 PageRenderer provide），
// 字段名与组件自身 field 一致，不添加任何前缀。
// 单元格组件由 CellFormWrapper 管理值同步（通过 rowModelProxy + emitUpdate），
// 无需在此处拦截 designerSetField。
// 组件挂载后，将工具栏子组件的 defaultValue 初始化到 formData
onMounted(() => {
  if (!formData) return;
  for (const child of getToolbarChildren()) {
    if (child.field && formData[child.field] === undefined) {
      const dv = child.props?.defaultValue;
      if (dv !== undefined) {
        formData[child.field] = dv;
      }
    }
  }
  evaluateButtonEnabledStates();
});

// ============================================================
// 列配置（从 props.columns 读取）
// ============================================================
interface ColumnDef {
  label: string;
  field: string;
  width?: string | number;
  align?: "left" | "center" | "right";
  required?: boolean;
}

const columnDefs = computed<ColumnDef[]>(() => {
  const cols = props.schema.props?.columns;
  if (Array.isArray(cols)) {
    return cols.filter((c: any) => c);
  }
  return [];
});

// ============================================================
// 列字段名同步：当用户在属性面板修改列 field 时，
// 自动将子组件的 field 同步更新，确保 el-form-item 的 :prop
// 与行数据 key 始终一致
// ============================================================
let prevColumnFields = columnDefs.value.map(c => c.field);
watch(
  columnDefs,
  newDefs => {
    const newFields = newDefs.map(c => c.field);
    const children = props.schema.children || [];
    let changed = false;

    for (let i = 0; i < Math.min(prevColumnFields.length, newFields.length); i++) {
      const oldField = prevColumnFields[i];
      const newField = newFields[i];
      if (oldField === newField) continue;

      // 防护：上一轮中存在重复的列字段名（如误输入与其他列相同的名字再纠正），
      // 无法确定子组件属于哪列，跳过本次同步，避免把其他列的组件误迁移过来
      if (prevColumnFields.filter(f => f === oldField).length > 1) continue;

      // 将旧字段名匹配的子组件 field 同步为新字段名
      for (const child of children) {
        if (child.field === oldField) {
          child.field = newField;
          changed = true;
        }
      }

      // 处理从空字段命名的情况：组件拖入时列 field 为空，
      // 子组件 field 也是空，之后用户设置了列 field
      if (oldField === "" && newField !== "") {
        for (const child of children) {
          if (child.field === "") {
            child.field = newField;
            changed = true;
          }
        }
      }
    }

    if (changed) {
      // 触发 children 数组的响应式更新
      props.schema.children = [...children];
    }
    prevColumnFields = newFields;
  },
  { flush: "sync" }
);

const showToolbar = computed(() => props.schema.props?.showToolbar !== false);
const showAddButton = computed(() => props.schema.props?.showAddButton !== false);
const showDeleteButton = computed(() => props.schema.props?.showDeleteButton !== false);
const showCopyButton = computed(() => props.schema.props?.showCopyButton !== false);
const toolbarButtons = computed<
  Array<{ id: string; icon: string; tooltip: string; code: string; type: string; enabledCode: string }>
>(() => {
  const btns = props.schema.props?.toolbarButtons;
  return Array.isArray(btns) ? btns.filter((b: any) => b) : [];
});

/** 运行时按钮图标覆盖（key 为 button.id，不持久化） */
const toolbarButtonIcons = reactive<Record<string, string>>({});

/** 获取按钮当前应显示的图标（优先使用运行时覆盖） */
function getButtonIcon(btn: { id: string; icon: string }): string {
  return toolbarButtonIcons[btn.id] ?? btn.icon;
}

/** 设置按钮图标（运行时生效，刷新后恢复原图标） */
function setButtonIcon(btnId: string, icon: string) {
  toolbarButtonIcons[btnId] = icon;
}
const showIndex = computed(() => props.schema.props?.showIndex !== false);
const showSelectionColumn = computed(() => props.schema.props?.showSelectionColumn !== false);
const showOperationColumn = computed(() => props.schema.props?.showOperationColumn === true);
const operationColumnWidth = computed(() => props.schema.props?.operationColumnWidth || "150");
const operationColumnFixed = computed(() => props.schema.props?.operationColumnFixed !== false);
const operationColumnAlign = computed(() => props.schema.props?.operationColumnAlign || "center");
const maxRows = computed(() => props.schema.props?.maxRows || 0);
const tableSize = computed(() => props.schema.props?.size || formSize.value || "default");
const isDisabled = computed(() => (props.schema.props?.disabled || props.schema.props?.readonly) ?? false);
/** 容器权限只读（详情查看态/整表只读）：只读口径传播到单元格 */
const containerReadonly = computed(
  () => props.schema.props?.readonly === true && props.schema.props?.disabled !== true
);

// ============================================================
// 字段权限（运行时由表单页写入 props.__rowPerm / __columnPerms）
// 无权限数据（设计态、预览、未启用权限）时按原有行为全放开。
// ============================================================
const {
  columnPerms,
  canCreateRow,
  canDeleteRow,
  isColumnWritable,
  isColumnHidden,
  isRowLocked
} = useRowColumnPerms(() => props.schema);

/**
 * 渲染列：设计态展示全部列；渲染态剔除隐藏列。
 * 必填以列绑定子组件的 props.required 为准（字段权限 APPLY 后已显式写回），
 * 无子组件时回退列配置的 required。
 */
const visibleColumnDefs = computed<ColumnDef[]>(() => {
  const cols = props.mode === "design" ? columnDefs.value : columnDefs.value.filter(col => !isColumnHidden(col.field));
  return cols.map(col => {
    const child = getChildForColumn(col.field);
    return { ...col, required: child ? child.props?.required === true : col.required === true };
  });
});

/** 标签名为空且无标签子组件时，折叠标签区域宽度为 0 */
const effectiveLabelWidth = computed(() => {
  if (!formLabel.value && !hasLabelChildren.value) return "0px";
  return formLabelWidth.value;
});

// ============================================================
// 列子组件管理
// ============================================================

/** 获取某列的子组件列表 */
function getColumnChildren(field: string): ComponentSchema[] {
  return (props.schema.children || []).filter(c => c.field === field);
}

/** 缓存 group 对象，避免每次渲染创建新引用导致 vuedraggable 重新初始化 */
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

/** 获取某列的子组件（渲染模式用，取第一个） */
function getChildForColumn(field: string): ComponentSchema | undefined {
  return (props.schema.children || []).find(c => c.field === field);
}

/** 列 draggable 更新回调：合并回 schema.children 并设置字段名 */
function onColumnUpdate(columnField: string, updatedColumnChildren: ComponentSchema[]) {
  // 每列限一个组件，超出时只保留第一个
  if (updatedColumnChildren.length > 1) {
    updatedColumnChildren = [updatedColumnChildren[0]];
  }
  const others = (props.schema.children || []).filter(c => c.field !== columnField);
  for (const child of updatedColumnChildren) {
    child.field = columnField;
    // 列中组件默认不显示标签
    if (!child.props) child.props = {};
    child.props.showLabel = false;
  }
  props.schema.children = [...others, ...updatedColumnChildren];
}

/** 移除列中的子组件 */
function removeColumnChild(childId: string) {
  props.schema.children = (props.schema.children || []).filter(c => c.id !== childId);
  if (designerContext?.selectedComponentId === childId) {
    designerContext.selectComponent(props.schema.id);
  }
}

// ============================================================
// 操作列子组件管理（可拖入多个组件，不对应字段数据）
// ============================================================

/** 操作列子组件标识 */
const OPERATION_FIELD = "_operation";

/** 获取操作列的子组件列表 */
function getOperationColumnChildren(): ComponentSchema[] {
  return (props.schema.children || []).filter(c => c.field === OPERATION_FIELD);
}

/** 操作列 draggable group 配置：允许拖入多个组件 */
function getOperationColumnGroup() {
  return { name: "designer", put: true };
}

/** 操作列 draggable 更新回调 */
function onOperationColumnUpdate(updatedChildren: ComponentSchema[]) {
  const others = (props.schema.children || []).filter(c => c.field !== OPERATION_FIELD);
  for (const child of updatedChildren) {
    child.field = OPERATION_FIELD;
    if (!child.props) child.props = {};
    child.props.showLabel = false;
  }
  props.schema.children = [...others, ...updatedChildren];
}

/** 移除操作列中的子组件 */
function removeOperationColumnChild(childId: string) {
  props.schema.children = (props.schema.children || []).filter(c => c.id !== childId);
  if (designerContext?.selectedComponentId === childId) {
    designerContext.selectComponent(props.schema.id);
  }
}

// ============================================================
// 工具栏拖入区域管理（工具栏子组件按 ID 追踪，保留各自独立的 field）
// ============================================================

/** 工具栏子组件 ID 列表（持久化到 schema，设计/预览模式共享） */
const toolbarChildIds = computed(() => (props.schema.props?.toolbarChildIds || []) as string[]);

/** 判断某个子组件是否为工具栏子组件 */
function isToolbarChild(child: ComponentSchema): boolean {
  return toolbarChildIds.value.includes(child.id) || child.field === "_toolbar";
}

/** 获取工具栏拖入区域的子组件 */
function getToolbarChildren(): ComponentSchema[] {
  return (props.schema.children || []).filter(isToolbarChild);
}

/** 工具栏 draggable group 配置 */
function getToolbarGroup() {
  return { name: "designer", put: true };
}

/** 工具栏拖入区域更新回调 */
function onToolbarDropZoneUpdate(updatedList: ComponentSchema[]) {
  const newIds = updatedList.map(c => c.id);
  // 保留原始 field，不再统一覆盖为 _toolbar
  // 其他非工具栏子组件保持不变
  const others = (props.schema.children || []).filter(c => !isToolbarChild(c));
  props.schema.children = [...others, ...updatedList];
  // 更新 toolbarChildIds 到 schema.props
  if (!props.schema.props) props.schema.props = {};
  props.schema.props.toolbarChildIds = newIds;
}

/** 移除工具栏中的子组件 */
function removeToolbarChild(childId: string) {
  props.schema.children = (props.schema.children || []).filter(c => c.id !== childId);
  if (props.schema.props?.toolbarChildIds) {
    props.schema.props.toolbarChildIds = (props.schema.props.toolbarChildIds as string[]).filter((id: string) => id !== childId);
  }
  if (designerContext?.selectedComponentId === childId) {
    designerContext.selectComponent(props.schema.id);
  }
}

/** 读取工具栏组件的值（直接从 formData 中以组件字段名读取） */
function getToolbarValue(child: ComponentSchema): any {
  if (formData && child.field) {
    if (formData[child.field] !== undefined) return formData[child.field];
  }
  return child.props?.defaultValue;
}

// ============================================================
// 行数据管理
// ============================================================
const selectedRows = ref<any[]>([]);

/** 新建空行：列集合取可见列（隐藏列不进入新行） */
function createEmptyRow(): Record<string, any> {
  const row: Record<string, any> = {};
  for (const col of visibleColumnDefs.value) {
    row[col.field] = "";
  }
  return row;
}

const {
  rows,
  onCellUpdate,
  addRow: addRowInternal,
  deleteRow,
  deleteRows,
  copyRows,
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
  copyableFields: () => columnDefs.value.filter(c => isColumnWritable(c.field)).map(c => c.field),
  columnPerms: () => columnPerms.value,
  onError: (context, e) => {
    if (context === "remove") {
      ElMessage.error(`删除行失败: ${(e as any)?.message || e}`);
    } else {
      errorHandler(e);
    }
  }
});

// 设计模式下显示一行空数据作为示例
const designSampleData = computed(() => {
  const sample: Record<string, any> = {};
  for (const col of columnDefs.value) {
    sample[col.field] = "";
  }
  return [sample];
});

const tableData = computed(() => rows.value);

function handleSelectionChange(selection: any[]) {
  selectedRows.value = selection;
  // 触发选择项变更事件
  const indexes = selection.map(row => rows.value.indexOf(row)).filter(i => i >= 0);
  props.eventHandlers?.selectionChange?.(selection, indexes, rows.value);
  // 重新评估各按钮可用状态
  evaluateButtonEnabledStates(indexes);
}

function handleAddRow(rowData?: Record<string, any>, rowIndex?: number) {
  addRowInternal(rowData, rowIndex);
}

function handleBatchDelete() {
  if (selectedRows.value.length === 0) return;
  if (deleteRows([...selectedRows.value])) selectedRows.value = [];
}

function handleCopySelected() {
  if (selectedRows.value.length === 0) return;
  if (copyRows([...selectedRows.value])) selectedRows.value = [];
}

// ============================================================
// 工具栏按钮点击处理（支持事件动作覆盖默认行为）
// ============================================================

/** 选中行在所有行中的索引数组 */
const selectedRowIndexes = computed(() => selectedRows.value.map(row => rows.value.indexOf(row)).filter(i => i >= 0));

/** 各按钮的可用状态（key 为 button.id，默认 true） */
const buttonEnabledStates = reactive<Record<string, boolean>>({});

/** 评估所有按钮的 enabledCode，更新 buttonEnabledStates */
async function evaluateButtonEnabledStates(indexes?: number[]) {
  const idxs = indexes ?? selectedRowIndexes.value;
  for (const btn of toolbarButtons.value) {
    if (!btn.enabledCode) {
      buttonEnabledStates[btn.id] = true;
      continue;
    }
    try {
      const fn = new AsyncFunction("selectedRowIndexes", btn.enabledCode);
      const result = await fn(idxs);
      buttonEnabledStates[btn.id] = result !== false;
    } catch {
      buttonEnabledStates[btn.id] = true;
    }
  }
}

// 选择项变化时重新评估按钮可用状态（兆底 selectedRowIndexes 由 selectedRows computed 触发）
watch(selectedRowIndexes, () => evaluateButtonEnabledStates());
// 按钮配置变化时重新评估
watch(toolbarButtons, () => evaluateButtonEnabledStates(), { deep: true });

/** 新增按钮点击：如果配置了 addClick 事件则覆盖默认行为 */
function onAddButtonClick() {
  if (props.eventHandlers?.addClick) {
    props.eventHandlers.addClick(rows.value);
    return;
  }
  handleAddRow();
}

/** 删除按钮点击：如果配置了 deleteClick 事件则覆盖默认行为 */
function onDeleteButtonClick() {
  if (props.eventHandlers?.deleteClick) {
    props.eventHandlers.deleteClick(
      selectedRows.value.map(r => toRaw(r)),
      selectedRowIndexes.value,
      rows.value
    );
    return;
  }
  handleBatchDelete();
}

/** 复制按钮点击：如果配置了 copyClick 事件则覆盖默认行为 */
function onCopyButtonClick() {
  if (props.eventHandlers?.copyClick) {
    props.eventHandlers.copyClick(
      selectedRows.value.map(r => toRaw(r)),
      selectedRowIndexes.value,
      rows.value
    );
    return;
  }
  handleCopySelected();
}

/** 自定义工具栏按钮点击：执行按钮配置中的代码 */
async function onCustomButtonClick(btn: {
  id: string;
  icon: string;
  tooltip: string;
  code: string;
  type: string;
  enabledCode: string;
}) {
  if (!btn.code) return;
  try {
    const self = {
      setIcon: (icon: string) => setButtonIcon(btn.id, icon),
      getIcon: () => getButtonIcon(btn)
    };
    const fn = new AsyncFunction("selectedRows", "selectedRowIndexes", "rows", "self", "api", "callApi", btn.code);
    const token = activateExecution();
    try {
      await fn(
        selectedRows.value.map(r => toRaw(r)),
        selectedRowIndexes.value,
        rows.value,
        self,
        apiContext.componentAPI,
        apiContext.callApi
      );
    } finally {
      deactivateExecution(token);
    }
  } catch (e: any) {
    ElMessage.error(`按钮执行失败: ${e?.message || e}`);
  }
}

// ============================================================
// 单元格级别状态管理（支持按行设置 disabled / readonly）
// ============================================================
const cellOverrides = reactive<Record<string, CellOverride>>({});

/**
 * 获取单元格级别的 schema（合并字段权限与 per-row 状态覆盖）。
 *
 * 权限限制优先：只读列与锁定行都不可写，脚本设置的 disabled=false 不能解锁；
 * 两者落点不同——只读列走只读语义（不灰化），update=false 的已保存行仍禁用灰化，
 * 因此同时命中时以行锁定为准。锁定行上的必填标记同时失效（填不了不应拦提交）。
 */
function getCellSchema(row: any, field: string): ComponentSchema | undefined {
  const child = getChildForColumn(field);
  if (!child) return undefined;
  const rowIndex = rows.value.indexOf(row);
  const override = rowIndex >= 0 ? cellOverrides[`${rowIndex}:${field}`] : undefined;
  const columnLocked = !isColumnWritable(field) || containerReadonly.value;
  const rowLocked = isRowLocked(row);
  return buildCellSchema(child, { override, columnLocked, rowLocked });
}

/** 按行设置指定列的禁用状态 */
function setCellDisabled(rowIndex: number, fieldOrId: string, disabled: boolean) {
  const field = resolveColumnField(fieldOrId);
  if (!field) return;
  const key = `${rowIndex}:${field}`;
  cellOverrides[key] = { ...(cellOverrides[key] || {}), disabled };
}

/** 按行设置指定列的只读状态 */
function setCellReadonly(rowIndex: number, fieldOrId: string, readonly: boolean) {
  const field = resolveColumnField(fieldOrId);
  if (!field) return;
  const key = `${rowIndex}:${field}`;
  cellOverrides[key] = { ...(cellOverrides[key] || {}), readonly };
}

/** 将字段名或组件 ID 解析为列字段名 */
function resolveColumnField(fieldOrId: string): string | undefined {
  // 优先作为列字段名查找
  if (columnDefs.value.some(c => c.field === fieldOrId)) return fieldOrId;
  // 作为子组件 ID 查找
  const child = (props.schema.children || []).find(
    c => c.id === fieldOrId && !toolbarChildIds.value.includes(c.id) && c.field !== "_toolbar" && c.field !== OPERATION_FIELD
  );
  return child?.field;
}

// ============================================================
// 暴露 API 方法
// ============================================================
function addRow(rowData?: Record<string, any>, rowIndex?: number) {
  handleAddRow(rowData, rowIndex);
}

function removeRow(index: number) {
  if (index < 0 || index >= rows.value.length) return;
  deleteRow(rows.value[index]);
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

defineExpose({ getValue, setValue, addRow, removeRow, validate, setCellDisabled, setCellReadonly });
</script>

<style scoped>
.dynamic-rows-wrapper {
  width: 100%;
}

.dynamic-rows-toolbar {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 8px;
}

/* 预览模式工具栏：左侧拖入的子组件 + 右侧操作按钮 */
.preview-toolbar {
  justify-content: flex-end;
}

.preview-toolbar .toolbar-children {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  flex: 1;
}

.preview-toolbar .toolbar-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

/* 设计模式工具栏：左侧拖入区 + 右侧按钮 */
.design-toolbar {
  align-items: stretch;
}

.design-toolbar .toolbar-drop-zone {
  flex: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 2px 4px;
  border: 1px dashed var(--el-border-color-light);
  border-radius: 4px;
  transition:
    border-color 0.2s,
    background-color 0.2s;
}

.design-toolbar .toolbar-drop-hint {
  color: #c0c4cc;
  font-size: 12px;
  pointer-events: none;
}

.design-toolbar .toolbar-drop-item {
  display: inline-flex;
  align-items: center;
  position: relative;
}

.toolbar-drop-content {
  display: inline-flex;
  align-items: center;
  cursor: pointer;
  border-radius: 4px;
  padding: 2px 4px;
  transition: outline-color 0.2s;
}

.toolbar-drop-content.is-selected {
  outline: 2px solid var(--el-color-primary);
}

.toolbar-child-toolbar {
  position: absolute;
  top: -8px;
  right: -4px;
  z-index: 10;
  display: flex;
  gap: 2px;
}

.design-toolbar .toolbar-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  opacity: 0.4;
  pointer-events: none;
}

.column-drop-zone {
  min-height: 48px;
  padding: 4px;
  transition: background-color 0.2s ease;
}

/* 操作列单元格内容容器 */
.operation-cell-content {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px;
}

.operation-drop-zone {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 2px;
}

/* 设计模式下操作列子项减小水平内边距，缩小按钮视觉间距 */
.operation-drop-zone .column-child-item {
  padding: 4px 2px;
}

.column-empty-hint {
  color: #909399;
  font-size: 12px;
  text-align: center;
  padding: 12px 0;
  border: 1px dashed #dcdfe6;
  border-radius: 4px;
  margin-top: 4px;
}

.column-drop-placeholder {
  border-style: dashed;
  transition: all 0.2s ease;
}

.column-field-hint {
  color: #e6a23c;
  border-color: #e6a23c;
  font-weight: 500;
}

.column-child-item {
  position: relative;
  padding: 4px 6px;
  border: 1px solid transparent;
  border-radius: 4px;
  cursor: grab;
  transition:
    border-color 0.2s,
    box-shadow 0.2s;
}

.column-child-item:hover {
  border-color: var(--el-color-primary);
  box-shadow: 0 1px 4px color-mix(in srgb, var(--el-color-primary) 15%, transparent);
}

.column-child-content {
  display: block;
  cursor: pointer;
}

.column-child-content.is-selected {
  outline: 2px solid var(--el-color-primary);
  border-radius: 4px;
}

.column-child-toolbar {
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

/* 拖拽过程中的幽灵占位 */
:deep(.ghost-item) {
  opacity: 0.4;
  border: 2px dashed #409eff !important;
  border-radius: 4px;
  background: rgba(64, 158, 255, 0.08);
}

/* 被选中的拖拽元素 */
:deep(.column-child-chosen) {
  box-shadow: 0 2px 12px rgba(64, 158, 255, 0.3);
  border-color: #409eff;
}

/* 表格单元格内 el-form-item 校验错误提示可见性 */
:deep(.el-table .el-form-item) {
  margin-bottom: 0;
}

:deep(.el-table .el-form-item.is-error .el-form-item__error) {
  position: relative;
  top: 0;
  padding-top: 2px;
  font-size: 12px;
  line-height: 1.2;
}

/* 确保表格单元格不裁剪错误提示 */
:deep(.el-table .el-table__cell) {
  overflow: visible;
}

:deep(.el-table .cell) {
  overflow: visible;
}

/* 覆盖 Element Plus 相邻按钮默认 margin-left:12px，间距统一由容器 gap 控制 */
:deep(.toolbar-actions .el-button + .el-button) {
  margin-left: 0;
}

:deep(.toolbar-children .el-button + .el-button) {
  margin-left: 0;
}

:deep(.operation-cell-content .el-button + .el-button) {
  margin-left: 0;
}
</style>
