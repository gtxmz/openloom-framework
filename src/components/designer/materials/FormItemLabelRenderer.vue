<template>
  <!-- showLabel 为 false 时不渲染任何标签内容 -->
  <template v-if="!showLabel" />
  <!-- 设计模式：标签区域可拖拽 -->
  <div
    v-else-if="isDesign"
    class="form-label-zone"
    :class="{ 'is-empty': !labelChildren || !labelChildren.length, 'has-children': labelChildren && labelChildren.length > 0 }"
    :style="zoneStyle"
  >
    <draggable
      :model-value="labelChildren || []"
      :group="{ name: 'designer', put: true }"
      :animation="200"
      item-key="id"
      class="label-zone-draggable"
      data-container-type="formLabel"
      ghost-class="ghost-item"
      :move="handleDragMove"
      @end="handleDragEnd"
      @update:model-value="onChildrenUpdate"
    >
      <template #item="{ element }">
        <span
          class="label-child-item"
          :class="{ 'is-selected': designerContext?.selectedComponentId === element.id }"
          @mousedown.stop="onLabelChildMouseDown($event, element.id)"
        >
          <!-- 选中时显示的工具栏（与 CanvasItem 一致） -->
          <span
            v-if="designerContext?.selectedComponentId === element.id"
            class="label-child-toolbar"
            @mousedown.stop
            @click.stop
          >
            <span class="toolbar-label">{{ getComponentDisplayName(element) }}</span>
            <span class="toolbar-actions">
              <el-icon title="复制" @click="copyLabelChild(element.id)"><CopyDocument /></el-icon>
              <el-icon title="删除" @click="removeLabelChild(element.id)"><Delete /></el-icon>
            </span>
          </span>
          <span class="label-child-content">
            <el-config-provider :size="formSize">
              <ComponentRenderer :schema="withFormSize(element)" mode="design" />
            </el-config-provider>
          </span>
        </span>
      </template>
    </draggable>
    <span v-if="!labelChildren || !labelChildren.length" class="label-text"
      >{{ label }}<span v-if="showDesignRequired" class="design-required-mark">*</span></span
    >
  </div>

  <!-- 预览/渲染模式 -->
  <el-config-provider v-else-if="labelChildren && labelChildren.length" :size="formSize">
    <ComponentRenderer v-for="child in labelChildren" :key="child.id" :schema="withFormSize(child)" :mode="mode" />
  </el-config-provider>
  <template v-else>
    <span :style="inFormContainer ? {} : labelStyle">{{ label }}</span>
    <span v-if="showDesignRequired" class="design-required-mark">*</span>
  </template>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import { CopyDocument, Delete } from "@element-plus/icons-vue";
import draggable from "vuedraggable-es";
import type { ComponentSchema } from "../types";
import { getComponentDisplayName } from "../components";
import { handleDragMove, handleDragEnd } from "../components/dragRules";
import { DESIGNER_INJECTION_KEY } from "../hooks/useDesigner";
import ComponentRenderer from "./ComponentRenderer.vue";

const props = defineProps<{
  labelChildren?: ComponentSchema[];
  hasLabelChildren?: boolean;
  label?: string;
  mode?: "design" | "preview" | "render";
  formSize?: "" | "large" | "default" | "small";
  required?: boolean;
  showLabel?: boolean;
  style?: Record<string, any>;
}>();

const emit = defineEmits<{
  "update:labelChildren": [value: ComponentSchema[]];
}>();

const designerContext = inject(DESIGNER_INJECTION_KEY, null);
const isDesign = computed(() => props.mode === "design");

/** 设计模式下是否显示必填星号（el-form-item 的 required 在设计模式下被禁用，需手动显示） */
const showDesignRequired = computed(() => isDesign.value && props.required);

/** 判断是否在表单容器中 */
const inFormContainer = inject("inFormContainer", false);

/** 表单尺寸对应的高度映射（与 Element Plus el-form-item 一致） */
const SIZE_HEIGHT: Record<"" | "large" | "default" | "small", string> = {
  large: "40px",
  default: "32px",
  small: "24px",
  "": "32px"
};

/** 当表单组件不在表单容器中时，预览时的标签名位置与画布中不一致 */
const labelStyle = computed(() => {
  let style: Record<string, any> = { width: "100%" };
  if (props.style && props.style.textAlign) {
    style.textAlign = props.style.textAlign;
  } else {
    style.textAlign = "left";
  }
  return style;
});

/** 标签区域的 min-height / line-height，根据表单尺寸计算 */
const zoneStyle = computed(() => {
  const h = SIZE_HEIGHT[props.formSize ?? "default"] ?? "32px";
  return { "min-height": h, "line-height": h };
});

/** 将标签子组件的 size 替换为表单的尺寸，让其通过 v-bind 直接继承表单尺寸 */
function withFormSize(child: ComponentSchema): ComponentSchema {
  const size = props.formSize ?? "default";
  if (child.props?.size === size) return child;
  return { ...child, props: { ...(child.props || {}), size } };
}

/**
 * 标签子组件点击选中
 *
 * 为什么用 mousedown 而不是 click：
 * SortableJS 在拖拽项上监听 mousedown 以检测拖拽意图，对于非 <a> 标签的元素，
 * 这可能干扰浏览器的 click 事件合成（mousedown + mouseup → click），
 * 导致 click 不触发。<a> 标签（el-link）有浏览器特殊处理，所以 click 不受影响。
 * mousedown 在 SortableJS 判断拖拽意图之前就已触发，100% 可靠。
 *
 * 如何防止父 CanvasItem 覆盖选中：
 * 1. mousedown.stop → 阻止 mousedown 冒泡到 CanvasItem
 * 2. 设置 _labelChildJustSelected 标志 → CanvasItem 的 click 处理器检查此标志
 * 3. 150ms 后自动重置标志（安全网，防止 click 未到达 CanvasItem 时标志残留）
 */
function onLabelChildMouseDown(e: MouseEvent, id: string) {
  // 立即选中子组件
  designerContext?.selectComponent(id);
  // 设置标志，通知父 CanvasItem 不要覆盖此选择
  if (designerContext) {
    designerContext._labelChildJustSelected = true;
    // 安全网：150ms 后自动重置标志，防止 click 未到达 CanvasItem 时标志残留
    setTimeout(() => {
      if (designerContext._labelChildJustSelected) {
        designerContext._labelChildJustSelected = false;
      }
    }, 150);
  }
}

/** 标签子组件更新（拖拽添加/排序） */
function onChildrenUpdate(val: ComponentSchema[]) {
  emit("update:labelChildren", val);
  designerContext?.pushHistory("更新标签组件");
}

/** 复制标签子组件 */
function copyLabelChild(id: string) {
  designerContext?.copyComponent(id);
}

/** 移除标签子组件 */
function removeLabelChild(id: string) {
  const children = props.labelChildren || [];
  emit(
    "update:labelChildren",
    children.filter(c => c.id !== id)
  );
  designerContext?.pushHistory("移除标签组件");
}
</script>

<style scoped>
.form-label-zone {
  position: relative;
  /* inline-block 布局：让 el-form-item__label 的 text-align（left/right）正常生效 */
  display: inline-block;
  cursor: default;
  width: 100%;
  box-sizing: border-box;
}

/* 无子组件时：明显的虚线边框提示可拖入 */
.form-label-zone.is-empty {
  border: 1px dashed #dcdfe6;
  border-radius: 4px;
  padding: 0;
  transition:
    border-color 0.2s,
    background-color 0.2s;
}

.form-label-zone.is-empty:hover {
  border-color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 5%, transparent);
}

/* 有子组件时：正常 inline 布局 */
.form-label-zone.has-children {
  border: none;
  padding: 0;
  width: auto;
}

.form-label-zone.has-children .label-zone-draggable {
  position: static;
  display: inline;
  width: auto;
  min-width: auto;
  min-height: auto;
}

/* draggable 容器：填满标签区域（空标签时） */
.label-zone-draggable {
  position: absolute;
  inset: 0;
  z-index: 1;
}

.label-text {
  font-size: inherit;
  color: var(--el-text-color-regular);
  white-space: nowrap;
  pointer-events: none;
  display: inline-block;
  vertical-align: middle;
  position: relative;
  z-index: 0;
}

/* 设计模式下的必填星号（el-form-item 的 required 在设计模式被禁用，需手动显示） */
.design-required-mark {
  color: var(--el-color-danger);
  margin-left: 2px;
  font-weight: bold;
}

.label-child-item {
  position: relative;
  display: inline-block;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 3px;
  cursor: pointer;
  transition:
    border-color 0.2s,
    background 0.2s;
}

/* 覆盖子组件可能泄漏的 cursor（如 el-link 的 not-allowed） */
.label-child-item,
.label-child-item * {
  cursor: pointer !important;
}

.label-child-item:hover {
  border-color: var(--el-color-primary);
}

.label-child-item.is-selected {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

/* 选中时的工具栏（与 CanvasItem 一致） */
.label-child-toolbar {
  position: absolute;
  top: -22px;
  left: 0;
  height: 20px;
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--el-color-primary);
  color: white;
  font-size: 12px;
  padding: 0 6px;
  border-radius: 4px 4px 0 0;
  z-index: 10;
  white-space: nowrap;

  .toolbar-actions .el-icon {
    cursor: pointer !important;
    margin-left: 3px;
    font-size: 14px;

    &:hover {
      opacity: 0.7;
    }
  }
}

.label-child-content {
  display: inline-flex;
  align-items: center;
}

.ghost-item {
  opacity: 0.5;
}
</style>
