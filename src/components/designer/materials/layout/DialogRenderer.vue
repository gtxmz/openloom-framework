<template>
  <!-- 设计模式：模拟对话框外观，展示三个可拖拽区域 -->
  <div v-if="isDesign" class="dialog-design-preview" :style="style">
    <div class="dialog-design-header">
      <el-icon><ChatLineSquare /></el-icon>
      <span class="dialog-design-title">{{ title }}</span>
    </div>
    <div class="dialog-design-body">
      <div class="dialog-design-section dialog-design-section--header">
        <span class="dialog-design-section-label">标题区 (header)</span>
        <template v-if="schema.headerChildren && schema.headerChildren.length">
          <ComponentRenderer v-for="child in schema.headerChildren" :key="child.id" :schema="child" mode="design" />
        </template>
      </div>
      <div class="dialog-design-section dialog-design-section--default" :style="designBodyStyle">
        <span class="dialog-design-section-label">主体区 (default)</span>
        <template v-if="schema.children && schema.children.length">
          <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" mode="design" />
        </template>
        <div v-else class="dialog-design-empty">拖拽组件到此区域</div>
      </div>
      <div class="dialog-design-section dialog-design-section--footer">
        <span class="dialog-design-section-label">按钮区 (footer)</span>
        <template v-if="schema.footerChildren && schema.footerChildren.length">
          <ComponentRenderer v-for="child in schema.footerChildren" :key="child.id" :schema="child" mode="design" />
        </template>
        <div v-else class="dialog-design-empty">拖拽组件到此区域</div>
      </div>
    </div>
  </div>

  <!-- 预览/渲染模式：使用 el-dialog -->
  <template v-else>
    <el-dialog
      ref="dialogRef"
      v-model="dialogVisible"
      :title="title"
      :width="width"
      :fullscreen="fullscreen"
      :top="top"
      :modal="modal"
      :modal-class="effectiveModalClass"
      :show-close="showClose"
      :close-on-click-modal="closeOnClickModal"
      :close-on-press-escape="closeOnPressEscape"
      :close-delay="closeDelay"
      :open-delay="openDelay"
      :destroy-on-close="destroyOnClose"
      :draggable="draggable"
      :center="center"
      :align-center="alignCenter"
      :lock-scroll="lockScroll"
      :z-index="zIndex"
      :append-to-body="appendToBody"
      :overflow="overflow"
      @open="handleOpen"
      @opened="handleOpened"
      @close="handleClose"
      @closed="handleClosed"
    >
      <!-- header 插槽（仅当有 headerChildren 时使用，避免替换默认标题栏导致关闭按钮丢失） -->
      <template v-if="schema.headerChildren && schema.headerChildren.length" #header>
        <ComponentRenderer v-for="child in schema.headerChildren" :key="child.id" :schema="child" :mode="mode" />
      </template>
      <!-- default 插槽（主体内容） -->
      <div ref="bodyWrapperRef" class="dialog-body-wrapper" :style="bodyWrapperStyle">
        <template v-if="schema.children && schema.children.length">
          <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" :mode="mode" />
        </template>
        <div v-else class="dialog-body-empty">拖拽组件到此区域</div>
      </div>
      <!-- footer 插槽 -->
      <template v-if="schema.footerChildren && schema.footerChildren.length" #footer>
        <ComponentRenderer v-for="child in schema.footerChildren" :key="child.id" :schema="child" :mode="mode" />
      </template>
    </el-dialog>
  </template>
</template>

<script setup lang="ts">
import { ref, computed, defineAsyncComponent, inject, nextTick, onBeforeUnmount, watch } from "vue";
import { ChatLineSquare } from "@element-plus/icons-vue";
import type { ComponentSchema } from "../../types";
import { RUNTIME_STATES_KEY, setRuntimeState } from "../../hooks/useRuntimeState";

const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

// inject 运行时状态，用于关闭按钮同步 hidden 状态
const runtimeStates = inject(RUNTIME_STATES_KEY, null);

const isDesign = computed(() => props.mode === "design");

// ---- 属性读取 ----
const p = computed(() => props.schema.props || {});
const title = computed(() => p.value.title ?? "对话框");
const width = computed(() => p.value.width ?? "50%");
const fullscreen = computed(() => p.value.fullscreen ?? false);
const top = computed(() => p.value.top ?? "15vh");
const modal = computed(() => p.value.modal ?? true);
const modalClass = computed(() => p.value.modalClass ?? "");

// 合并用户自定义 modalClass 和唯一标识类名
// modal-class 会将类名添加到 el-overlay（overlay 是真实 DOM，不受 Teleport 影响）
// 用于通过 document.querySelector 定位对话框 DOM
const effectiveModalClass = computed(() => {
  const unique = `dlg-${props.schema.id}`;
  return modalClass.value ? `${modalClass.value} ${unique}` : unique;
});
const showClose = computed(() => p.value.showClose ?? true);
const closeOnClickModal = computed(() => p.value.closeOnClickModal ?? true);
const closeOnPressEscape = computed(() => p.value.closeOnPressEscape ?? true);
const closeDelay = computed(() => p.value.closeDelay ?? 0);
const openDelay = computed(() => p.value.openDelay ?? 0);
const destroyOnClose = computed(() => p.value.destroyOnClose ?? false);
const draggable = computed(() => p.value.draggable ?? false);
const center = computed(() => p.value.center ?? false);
const alignCenter = computed(() => p.value.alignCenter ?? false);
const lockScroll = computed(() => p.value.lockScroll ?? true);
const zIndex = computed(() => p.value.zIndex);
const appendToBody = computed(() => p.value.appendToBody ?? false);
const overflow = computed(() => p.value.overflow ?? false);
const dialogHeight = computed(() => p.value.height || "");

// ---- 辅助函数 ----
const bodyWrapperRef = ref<HTMLElement>();

function isPercentHeight(val: string): boolean {
  return /\d+%/.test(val);
}

// 解析 CSS 值为像素（用于百分比高度的 JS 计算）
function parseToPx(val: string): number {
  const str = String(val).trim();
  const num = parseFloat(str);
  if (isNaN(num)) return 0;
  if (str.endsWith("px")) return num;
  if (str.endsWith("vh")) return (num / 100) * window.innerHeight;
  if (str.endsWith("vw")) return (num / 100) * window.innerWidth;
  if (str.endsWith("%")) return (num / 100) * window.innerHeight;
  return num;
}

// ---- CSS 注入方案 ----
// 通过 <style> 标签注入到 <head>，利用 modal-class 唯一类名精确匹配
// 在 handleOpen 中同步执行（对话框渲染前），避免闪烁
let injectedStyleEl: HTMLStyleElement | null = null;

function getInjectStyleId(): string {
  return `dlg-style-${props.schema.id}`;
}

function buildCSS(): string {
  const cls = `.dlg-${props.schema.id}`;
  const rules: string[] = [];

  // 始终让 .el-dialog__body 为 auto 高度，自适应内容
  // 当 wrapper 有明确高度时，body 随 wrapper 撑开；当无高度时，body 随内容撑开
  // 这解决了 appendToBody=false 时 .el-dialog__body 被父容器拉伸的问题
  rules.push(`${cls} .el-dialog__body { height: auto; }`);

  // style 面板样式（如 background-color 等）
  const panelStyle = props.style || {};
  const panelEntries = Object.entries(panelStyle).filter(([, v]) => v !== undefined && v !== null && v !== "");
  if (panelEntries.length) {
    const kebab = (k: string) => k.replace(/[A-Z]/g, m => `-${m.toLowerCase()}`);
    const decls = panelEntries.map(([k, v]) => `${kebab(k)}: ${v}`).join("; ");
    rules.push(`${cls} .el-dialog__body { ${decls}; }`);
  }

  return rules.join("\n");
}

function injectDialogCSS() {
  const css = buildCSS();
  if (!css) {
    removeInjectedCSS();
    return;
  }
  const styleId = getInjectStyleId();
  if (!injectedStyleEl) {
    injectedStyleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  }
  if (!injectedStyleEl) {
    injectedStyleEl = document.createElement("style");
    injectedStyleEl.id = styleId;
    document.head.appendChild(injectedStyleEl);
  }
  injectedStyleEl.textContent = css;
}

function removeInjectedCSS() {
  if (injectedStyleEl) {
    injectedStyleEl.remove();
    injectedStyleEl = null;
  }
}

// 预览/渲染模式：wrapper 高度（像素值时直接应用，百分比时由 CSS 注入处理）
const bodyWrapperStyle = computed(() => {
  const s: Record<string, any> = {};
  const h = dialogHeight.value;
  if (h) {
    if (isPercentHeight(h)) {
      // 百分比：通过 JS 计算像素值设到 wrapper
      const topPx = parseToPx(top.value);
      const bottomMargin = 50;
      const availablePx = window.innerHeight - topPx - bottomMargin;
      const pct = parseFloat(h) / 100;
      s.height = `${Math.round(availablePx * pct)}px`;
    } else {
      s.height = h;
    }
    s.overflow = "auto";
  }
  return s;
});

// 高度或样式面板变化时同步更新 CSS 注入
watch([dialogHeight, () => props.style], () => {
  if (dialogVisible.value) {
    injectDialogCSS();
  }
});

// 窗口 resize 时重新计算百分比高度
let resizeTimer: ReturnType<typeof setTimeout> | null = null;
function handleResize() {
  if (resizeTimer) clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (dialogVisible.value && dialogHeight.value && isPercentHeight(dialogHeight.value)) {
      injectDialogCSS();
    }
  }, 100);
}

// 清理
onBeforeUnmount(() => {
  removeInjectedCSS();
  window.removeEventListener("resize", handleResize);
  if (resizeTimer) clearTimeout(resizeTimer);
});

// 设计模式：主体区域样式（高度仅作用于主体区，不含标题和按钮区）
const designBodyStyle = computed(() => {
  const s: Record<string, any> = {};
  if (dialogHeight.value) {
    s.height = dialogHeight.value;
    s.overflow = "auto";
  }
  return s;
});

// ---- 对话框显隐控制 ----
const dialogRef = ref();

// localVisible：callMethod open/close 的本地覆盖标志
// null 表示无覆盖，使用运行时状态；true/false 表示强制显隐
const localVisible = ref<boolean | null>(null);

// 对话框可见状态：优先使用 localVisible 覆盖，否则使用运行时 hidden 状态
const dialogVisible = computed({
  get() {
    if (localVisible.value !== null) return localVisible.value;
    const isHidden = props.schema.hidden ?? p.value.hidden ?? true;
    return !isHidden;
  },
  set(val: boolean) {
    // el-dialog 关闭按钮点击时（val=false），清除本地覆盖并同步到运行时状态
    // 这样后续 api.setVisible(id, true) 才能将 hidden 从 true 改为 false
    if (!val) {
      localVisible.value = null;
      if (runtimeStates) {
        setRuntimeState(runtimeStates, props.schema.id, { hidden: true });
      }
    }
  }
});

// localVisible 变化时注入/清理 CSS
watch(localVisible, val => {
  if (val) {
    nextTick(() => injectDialogCSS());
  } else if (val === false) {
    // callMethod close()：立即清理
    removeInjectedCSS();
    window.removeEventListener("resize", handleResize);
  }
});

// ---- 事件处理 ----
function handleOpen() {
  window.addEventListener("resize", handleResize);
  injectDialogCSS(); // 同步注入，对话框渲染前即生效，避免闪烁
  props.eventHandlers?.open?.();
}

function handleOpened() {
  props.eventHandlers?.opened?.();
}

function handleClose() {
  props.eventHandlers?.close?.();
}

function handleClosed() {
  removeInjectedCSS();
  window.removeEventListener("resize", handleResize);
  props.eventHandlers?.closed?.();
}

// ---- 暴露方法（供 api.callMethod 调用） ----
defineExpose({
  open() {
    localVisible.value = true;
  },
  close() {
    localVisible.value = false;
  }
});
</script>

<style scoped>
/* ---- 设计模式：模拟对话框外观 ---- */
.dialog-design-preview {
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  overflow: hidden;
  background: var(--el-bg-color);
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
}

.dialog-design-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 14px;
  background-color: var(--el-fill-color-light);
  border-bottom: 1px solid var(--el-border-color-lighter);
  user-select: none;
}

.dialog-design-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dialog-design-body {
  display: flex;
  flex-direction: column;
  min-height: 120px;
}

.dialog-design-section {
  position: relative;
  padding: 8px 12px;
  min-height: 40px;
}

.dialog-design-section--header {
  border-bottom: 1px dashed var(--el-border-color-lighter);
  background: color-mix(in srgb, var(--el-color-info) 3%, transparent);
}

.dialog-design-section--default {
  flex: 1;
  min-height: 60px;
}

.dialog-design-section--footer {
  border-top: 1px dashed var(--el-border-color-lighter);
  background: color-mix(in srgb, var(--el-color-warning) 3%, transparent);
  display: flex;
  align-items: center;
  gap: 8px;
}

.dialog-design-section-label {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  user-select: none;
  pointer-events: none;
}

.dialog-design-empty {
  text-align: center;
  color: #c0c4cc;
  font-size: 12px;
  padding: 8px 0;
}

.dialog-body-empty {
  text-align: center;
  color: #c0c4cc;
  font-size: 13px;
  padding: 20px 0;
}

.dialog-body-wrapper {
  width: 100%;
}
</style>
