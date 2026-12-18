<template>
  <!-- 设计模式：容器外观（与画布 CanvasItem 一致），可见、可选中、可拖入触发组件 -->
  <div v-if="mode === 'design'" class="tooltip-design-container">
    <div class="tooltip-design-label">{{ schema.label || "文字提示" }}</div>
    <div class="tooltip-design-body">
      <draggable
        v-model="childrenList"
        :group="{ name: 'designer', put: true }"
        :animation="200"
        item-key="id"
        class="tooltip-design-draggable"
        data-container-type="tooltip"
        ghost-class="ghost-item"
        :move="tooltipDragMove"
        @add="onChildAdd"
        @end="handleDragEnd"
      >
        <template #item="{ element }">
          <ComponentRenderer :schema="element" :mode="mode" />
        </template>
        <template #footer>
          <div v-if="!childrenList.length" class="tooltip-design-hint">⚠ 拖入触发组件</div>
        </template>
      </draggable>
    </div>
  </div>

  <!-- 预览/渲染模式：原生 el-tooltip -->
  <el-tooltip
    v-else
    ref="tooltipRef"
    v-bind="bindProps"
    :visible="visibleProp"
    :style="style"
    @show="eventHandlers?.show?.()"
    @hide="eventHandlers?.hide?.()"
  >
    <!-- default slot = 触发区域（对应设计器中的 children） -->
    <template v-if="schema.children && schema.children.length">
      <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" :mode="mode" />
    </template>
    <span v-else style="color: #e6a23c; font-size: 12px">⚠ 请拖入触发组件</span>
  </el-tooltip>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, inject, onBeforeUnmount, ref, watch } from "vue";
import draggable from "vuedraggable-es";
import type { ComponentSchema } from "../../types";
import { DESIGNER_INJECTION_KEY } from "../../hooks/useDesigner";
import { handleDragMove, handleDragEnd } from "../../components/dragRules";

const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

// ── 设计模式：子组件管理（与画布 CanvasItem 的 tooltip 容器行为一致） ──
const designerContext = inject(DESIGNER_INJECTION_KEY, null);

const childrenList = computed({
  get() {
    if (!props.schema.children) props.schema.children = [];
    return props.schema.children;
  },
  set(val: ComponentSchema[]) {
    props.schema.children = val;
  }
});

// 文字提示容器最多放置 1 个子组件
function tooltipDragMove(evt: any): boolean {
  if ((props.schema.children?.length ?? 0) >= 1) return false;
  return handleDragMove(evt);
}

// 拖入子组件后：记录历史并自动选中新子组件
function onChildAdd() {
  designerContext?.pushHistory("添加组件");
  const newChild = childrenList.value[0];
  if (newChild) designerContext?.selectComponent(newChild.id);
}

const tooltipRef = ref<InstanceType<typeof import("element-plus").ElTooltip> | null>(null);

/**
 * 手动控制显隐状态：
 * - null  = 尚未调用 show/hide，手动模式下默认隐藏
 * - true  = 已调用 show()，显示 tooltip
 * - false = 已调用 hide()，隐藏 tooltip
 */
const manualVisible = ref<boolean | null>(null);

// schema.props.visible 表示"是否开启手动控制模式"
const manualModeEnabled = computed(() => props.schema.props?.visible === true);

/**
 * 传给 el-tooltip 的 visible 属性：
 * - 手动模式开启：使用 manualVisible 控制（null 时默认 false = 隐藏）
 * - 手动模式关闭：不传 visible（undefined），使用 el-tooltip 原生 hover 行为
 */
const visibleProp = computed<boolean | undefined>(() => {
  if (!manualModeEnabled.value) return undefined;
  return manualVisible.value ?? false;
});

// ── 定时器与 hover 监听管理 ──────────────────────────────────
let autoHideTimer: ReturnType<typeof setTimeout> | null = null;
let hoverCleanUp: (() => void) | null = null;

function clearAutoHideTimer() {
  if (autoHideTimer) {
    clearTimeout(autoHideTimer);
    autoHideTimer = null;
  }
}

function clearHoverListener() {
  if (hoverCleanUp) {
    hoverCleanUp();
    hoverCleanUp = null;
  }
}

/** 清除所有手动控制副作用 */
function clearAllEffects() {
  clearAutoHideTimer();
  clearHoverListener();
}

// 当用户切换"手动控制显隐"开关时，重置手动状态
watch(manualModeEnabled, () => {
  clearAllEffects();
  manualVisible.value = null;
});

onBeforeUnmount(() => {
  clearAllEffects();
});

const bindProps = computed(() => {
  const { hidden, visible, ...rest } = props.schema.props || {};
  return rest;
});

/**
 * 获取 tooltip 触发区域的 DOM 元素
 * el-tooltip 的触发元素是其 default slot 中的第一个子元素
 */
function getTriggerEl(): HTMLElement | null {
  const inst = tooltipRef.value as any;
  if (!inst) return null;
  // 尝试多种 Element Plus 版本内部属性名
  return inst.triggerRef ?? inst.trigger$1 ?? inst.$el?.firstElementChild ?? null;
}

/**
 * 显示 tooltip（手动模式下使用）
 *
 * @param options - 显示配置：
 *   - number: 等同于 { duration: number }，显示指定毫秒后自动隐藏
 *   - { duration?: number }: 显示 duration 毫秒后自动隐藏，不传则一直显示
 *   - { waitHover?: boolean }: 为 true 时，tooltip 保持显示直到鼠标进入触发区域，
 *     然后自动隐藏并恢复默认 hover 行为
 *
 * @example
 *   api.callMethod('tooltip1', 'show')              // 一直显示
 *   api.callMethod('tooltip1', 'show', 3000)        // 显示 3 秒后自动隐藏
 *   api.callMethod('tooltip1', 'show', { waitHover: true })  // 显示直到鼠标悬停后恢复默认
 */
function show(options?: number | { duration?: number; waitHover?: boolean }) {
  clearAllEffects();
  manualVisible.value = true;

  if (options === undefined || options === null) return;

  // 支持直接传 number 作为 duration
  const opts = typeof options === "number" ? { duration: options } : options;

  // duration: 显示指定时间后自动隐藏
  if (opts.duration && opts.duration > 0) {
    autoHideTimer = setTimeout(() => {
      manualVisible.value = false;
      autoHideTimer = null;
    }, opts.duration);
  }

  // waitHover: 保持显示，鼠标进入触发区域后隐藏并恢复默认 hover 行为
  if (opts.waitHover) {
    // 延迟到 nextTick 确保 DOM 已更新
    setTimeout(() => {
      const triggerEl = getTriggerEl();
      if (!triggerEl) return;
      const onMouseEnter = () => {
        clearAllEffects();
        manualVisible.value = false;
      };
      triggerEl.addEventListener("mouseenter", onMouseEnter, { once: true });
      hoverCleanUp = () => {
        triggerEl.removeEventListener("mouseenter", onMouseEnter);
      };
    }, 0);
  }
}

/**
 * 隐藏 tooltip（手动模式下使用）
 * 同时清除所有定时器与 hover 监听
 */
function hide() {
  clearAllEffects();
  manualVisible.value = false;
}

defineExpose({ show, hide });
</script>

<style scoped>
/* 设计模式容器外观（与画布 CanvasItem 结构一致，但工具栏内采用紧凑尺寸） */
.tooltip-design-container {
  position: relative;
  display: inline-block;
  vertical-align: top;
  border-radius: 4px;
}

/* Chrome 149 dashed border top 不渲染 bug，用 background-image 代替（同画布容器） */
.tooltip-design-container::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 4px;
  pointer-events: none;
  background-image:
    repeating-linear-gradient(to right, #d9d9d9 0, #d9d9d9 4px, transparent 4px, transparent 8px),
    repeating-linear-gradient(to right, #d9d9d9 0, #d9d9d9 4px, transparent 4px, transparent 8px),
    repeating-linear-gradient(to bottom, #d9d9d9 0, #d9d9d9 4px, transparent 4px, transparent 8px),
    repeating-linear-gradient(to bottom, #d9d9d9 0, #d9d9d9 4px, transparent 4px, transparent 8px);
  background-repeat: repeat-x, repeat-x, repeat-y, repeat-y;
  background-size:
    8px 1px,
    8px 1px,
    1px 8px,
    1px 8px;
  background-position:
    top left,
    bottom left,
    top left,
    top right;
}

/* 容器标签（紧凑：减小行高与下边距） */
.tooltip-design-label {
  font-size: 12px;
  line-height: 1.2;
  color: #909399;
  margin-bottom: 2px;
}

/* 内层触发区域虚线框（紧凑内边距） */
.tooltip-design-body {
  border: 1px dashed var(--el-border-color-light, #dcdfe6);
  border-radius: 4px;
  padding: 2px;
  display: inline-block;
  vertical-align: top;
}

/* 不设 min-width，虚线框自适应触发组件宽度，避免右侧空白 */
.tooltip-design-draggable {
  min-height: 24px;
}

.tooltip-design-hint {
  color: var(--el-color-warning, #e6a23c);
  font-size: 11px;
  text-align: center;
  padding: 4px 12px;
  white-space: nowrap;
}
</style>
