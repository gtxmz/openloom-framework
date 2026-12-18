<template>
  <div
    ref="containerRef"
    v-show="!isClosed"
    class="floating-container"
    :class="{
      'is-design': isDesign,
      'is-collapsed': isCollapsed,
      'is-normal-mode': !isPanelMode,
      'is-dragging': isDragging,
      'can-drag': canDragInPreview
    }"
    :style="[containerStyle, style]"
  >
    <!-- 标题栏（仅 panel 模式） -->
    <div
      v-if="isPanelMode"
      class="floating-header"
      :class="{ 'floating-drag-handle': canDragInPreview }"
      @mousedown="onDragHandleDown"
    >
      <span class="floating-title">{{ title }}</span>
      <div class="floating-actions">
        <el-icon
          v-if="collapsible"
          class="floating-action-btn floating-collapse-icon"
          :class="{ 'is-collapsed': isCollapsed, 'is-disabled': isDesign }"
          @click="toggleCollapse"
        >
          <ArrowUp />
        </el-icon>
        <el-icon
          v-if="closable"
          class="floating-action-btn floating-close-icon"
          :class="{ 'is-disabled': isDesign }"
          @click="handleClose"
        >
          <Close />
        </el-icon>
      </div>
    </div>
    <!-- normal 模式拖拽区域（预览可拖拽时显示顶部拖拽条） -->
    <div v-if="!isPanelMode && canDragInPreview" class="floating-normal-drag-handle" @mousedown="onDragHandleDown" />
    <!-- 内容区域（v-show 保持 DOM，避免子组件生命周期反复触发） -->
    <div v-show="!isPanelMode || !isCollapsed" class="floating-body" :style="bodyStyle">
      <template v-if="schema.children && schema.children.length">
        <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" :mode="mode" />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount, defineAsyncComponent } from "vue";
import { ArrowUp, Close } from "@element-plus/icons-vue";
import type { ComponentSchema } from "../../types";

const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

const isDesign = computed(() => props.mode === "design");

// ---- 属性读取 ----
const p = computed(() => props.schema.props || {});
const title = computed(() => p.value.title ?? "悬浮面板");
const collapsible = computed(() => p.value.collapsible ?? true);
const closable = computed(() => p.value.closable ?? true);

// ---- 模式 ----
// panel：折叠面板模式（有标题栏、折叠/关闭按钮）；normal：普通模式（无标题栏，纯悬浮容器）
const isPanelMode = computed(() => p.value.mode !== "normal");
const draggableInPreview = computed(() => p.value.draggableInPreview === true);
// 预览/渲染模式下且 draggableInPreview 为 true 时可拖拽
const canDragInPreview = computed(() => !isDesign.value && draggableInPreview.value);

// ---- 折叠/展开状态（本地管理，初始值从 schema.props.collapsed 读取） ----
// normal 模式下不折叠
const isCollapsed = ref(isPanelMode.value ? (p.value.collapsed ?? false) : false);

// 监听 collapsed 属性和模式变化，同步到本地折叠状态
// 1. 属性面板修改 collapsed 时同步折叠状态
// 2. 切换 panel↔normal 模式后折叠状态同步（normal 模式强制不折叠）
watch([() => p.value.collapsed, isPanelMode], ([collapsed, panelMode]) => {
  isCollapsed.value = panelMode ? !!collapsed : false;
});

function toggleCollapse() {
  // 设计模式下禁用折叠，避免子组件不可见、不可编辑
  if (isDesign.value) return;
  isCollapsed.value = !isCollapsed.value;
  // collapse 事件：携带当前折叠状态
  props.eventHandlers?.collapse?.(isCollapsed.value);
  // 展开时额外触发 expand 事件
  if (!isCollapsed.value) {
    props.eventHandlers?.expand?.();
  }
}

// ---- 关闭状态（仅预览/渲染模式生效，仅 panel 模式有关闭按钮） ----
const isClosed = ref(false);

function handleClose() {
  // 设计模式下不触发关闭
  if (isDesign.value) return;
  isClosed.value = true;
  props.eventHandlers?.close?.();
}

// ---- 容器 ref ----
const containerRef = ref<HTMLElement>();

// ---- 预览模式拖拽（临时位置，不持久化到 schema） ----
const dragX = ref<number | null>(null);
const dragY = ref<number | null>(null);
const isDragging = ref(false);
// 存储当前活跃的拖拽监听器，便于组件卸载时清理
let activeMove: ((ev: MouseEvent) => void) | null = null;
let activeUp: (() => void) | null = null;

function onDragHandleDown(e: MouseEvent) {
  if (!canDragInPreview.value) return;
  e.preventDefault();
  e.stopPropagation();

  const startX = e.clientX;
  const startY = e.clientY;
  // 起始位置：优先使用拖拽中的临时位置，其次从 props 解析数值
  const startLeft = dragX.value ?? parsePx(p.value.left, 0);
  const startTop = dragY.value ?? parsePx(p.value.top, 0);
  isDragging.value = true;

  function onMouseMove(ev: MouseEvent) {
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    let newLeft = startLeft + dx;
    let newTop = startTop + dy;

    // 限制不超出视口
    const el = containerRef.value;
    const w = el?.offsetWidth ?? 320;
    const h = el?.offsetHeight ?? 200;
    const maxLeft = window.innerWidth - w;
    const maxTop = window.innerHeight - h;
    newLeft = Math.max(0, Math.min(newLeft, maxLeft));
    newTop = Math.max(0, Math.min(newTop, maxTop));

    dragX.value = newLeft;
    dragY.value = newTop;
  }

  function onMouseUp() {
    isDragging.value = false;
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseup", onMouseUp);
    activeMove = null;
    activeUp = null;
  }

  activeMove = onMouseMove;
  activeUp = onMouseUp;
  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("mouseup", onMouseUp);
}

/** 将 "100px" 或 "100" 解析为数字，解析失败返回 fallback */
function parsePx(val: unknown, fallback: number): number {
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const n = parseFloat(val);
    return isNaN(n) ? fallback : n;
  }
  return fallback;
}

onBeforeUnmount(() => {
  // 清理可能残留的拖拽监听
  if (activeMove) document.removeEventListener("mousemove", activeMove);
  if (activeUp) document.removeEventListener("mouseup", activeUp);
});

// ---- 内容区样式 ----
const bodyStyle = computed(() => {
  const cfg = p.value;
  // 面板模式默认 padding 为 12px 14px，普通模式默认 8px
  const defaultPadding = isPanelMode.value ? "12px 14px" : "8px";
  return { padding: cfg.padding ?? defaultPadding };
});

// ---- 容器样式 ----
const containerStyle = computed(() => {
  const cfg = p.value;
  const style: Record<string, any> = {
    width: cfg.width || "320px",
    height: cfg.height || "auto",
    zIndex: cfg.zIndex ?? 100,
    borderRadius: cfg.borderRadius || "8px",
    backgroundColor: cfg.backgroundColor ?? "transparent"
  };

  if (isDesign.value) {
    // 设计模式使用 absolute，位置从 props 读取
    style.position = "absolute";
    style.left = cfg.left || "20px";
    style.top = cfg.top || "20px";
  } else {
    // 预览/渲染模式
    if (dragX.value !== null && dragY.value !== null) {
      // 拖拽中使用临时位置（fixed 定位跟随视口）
      style.position = "fixed";
      style.left = `${dragX.value}px`;
      style.top = `${dragY.value}px`;
    } else {
      // 使用配置的定位方式
      style.position = cfg.position || "fixed";
      if (cfg.top) style.top = cfg.top;
      if (cfg.left) style.left = cfg.left;
      if (cfg.right) style.right = cfg.right;
      if (cfg.bottom) style.bottom = cfg.bottom;
    }
  }

  if (cfg.boxShadow) {
    style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.15)";
  }

  return style;
});
</script>

<style scoped>
.floating-container {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-sizing: border-box;
}

.floating-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  background-color: var(--el-fill-color-light);
  border-bottom: 1px solid var(--el-border-color-lighter);
  user-select: none;
}

.floating-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.floating-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.floating-action-btn {
  cursor: pointer;
  font-size: 16px;
  color: var(--el-text-color-regular);
  transition: color 0.2s;
  padding: 2px;
  border-radius: 4px;
}

.floating-action-btn:hover {
  color: var(--el-color-primary);
}

/* 关闭按钮禁用态（设计模式） */
.floating-close-icon.is-disabled {
  cursor: not-allowed;
  opacity: 0.45;
  pointer-events: none;
}

/* 折叠按钮禁用态（设计模式） */
.floating-collapse-icon.is-disabled {
  cursor: not-allowed;
  opacity: 0.45;
  pointer-events: none;
}

/* 折叠按钮旋转动画 */
.floating-collapse-icon {
  transition:
    transform 0.3s ease,
    color 0.2s;
}

.floating-collapse-icon.is-collapsed {
  transform: rotate(180deg);
}

.floating-body {
  position: relative;
  flex: 1;
  overflow: auto;
  box-sizing: border-box;
}

/* ---- 拖拽相关样式 ---- */

/* 预览可拖拽时标题栏显示 grab 光标 */
.floating-drag-handle {
  cursor: grab;
}

.floating-container.is-dragging {
  cursor: grabbing;
  user-select: none;
  /* 拖拽时提升 z-index */
  z-index: 9999 !important;
  opacity: 0.9;
}

/* normal 模式下的拖拽条 */
.floating-normal-drag-handle {
  height: 6px;
  flex-shrink: 0;
  background-color: var(--el-fill-color-light);
  cursor: grab;
  border-radius: inherit;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.floating-normal-drag-handle:active {
  cursor: grabbing;
}

/* normal 模式下无标题栏，内容区域填满 */
.floating-container.is-normal-mode {
  /* normal 模式不需要 header 间距 */
}

/* normal 模式下 body 不需要额外 padding 抵消 */
.floating-container.is-normal-mode .floating-body {
  /* padding 由 bodyStyle 统一控制 */
}
</style>
