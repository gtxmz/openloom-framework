<template>
  <el-button ref="btnRef" v-bind="buttonProps" v-on="eventHandlers" :style="mergedButtonStyle" class="designer-button">
    <span
      :style="{
        ...contentStyle,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: hasText ? '4px' : '0',
        width: '100%'
      }"
    >
      <IconValue v-if="schema.props?.icon" :icon="schema.props.icon" style="vertical-align: -3px" :size="iconWidth" />
      <span v-if="hasText">{{ displayText }}</span>
    </span>
  </el-button>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from "vue";
import IconValue from "@/components/IconValue/index.vue";
import type { ComponentSchema } from "../../types";
import { useFormItem, useContentStyle } from "../useFormItem";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

const { componentProps } = useFormItem(() => props.schema);
const { contentStyle } = useContentStyle(() => props.style);

const buttonProps = computed(() => {
  const { text, icon, iconSize, ...rest } = componentProps.value;
  return rest;
});

/** 图标宽度：优先使用用户设置的 iconSize，否则根据按钮尺寸自动决定 */
const iconWidth = computed(() => {
  const custom = props.schema.props?.iconSize;
  if (custom > 0) return custom;
  return props.schema.props?.size === "small" ? 14 : 16;
});

/** 按钮显示文字（text 优先，回退 label，最终默认 "按钮"） */
const displayText = computed(() => props.schema.props?.text ?? props.schema.label ?? "按钮");
/** 是否显示文字：text 为 undefined/null/空串时不显示（圆形按钮只有图标时居中对齐） */
const hasText = computed(() => !!displayText.value);

const buttonStyle = computed(() => props.style || {});

// 修复：浏览器原生 HTML5 拖拽创建拖拽图像时无法正确渲染 CSS 自定义属性（--el-button-bg-color），
// 导致按钮背景色在拖拽过程中完全透明。
// 方案：仅在 dragstart 时将 CSS 变量的计算值固化为内联样式，dragend 后清除。
// 正常显示始终由 CSS 类控制，避免内联样式覆盖 .is-plain 等状态效果。
const btnRef = ref();
let _dragEndCleanup: (() => void) | null = null;

function handleDragStart(_e: DragEvent) {
  const el = btnRef.value?.$el as HTMLElement | undefined;
  if (!el) return;
  // 读取当前 CSS 计算值并固化为内联样式，确保拖拽图像颜色正确
  const cs = getComputedStyle(el);
  const saved = {
    backgroundColor: el.style.backgroundColor,
    borderColor: el.style.borderColor,
    color: el.style.color
  };
  el.style.backgroundColor = cs.backgroundColor;
  el.style.borderColor = cs.borderColor;
  el.style.color = cs.color;
  // 在下一帧清除内联颜色（拖拽图像已在 dragstart 同步阶段创建完毕）
  _dragEndCleanup = () => {
    el.style.backgroundColor = saved.backgroundColor;
    el.style.borderColor = saved.borderColor;
    el.style.color = saved.color;
  };
  requestAnimationFrame(() => {
    _dragEndCleanup?.();
    _dragEndCleanup = null;
  });
}

if (props.mode === "design") {
  onMounted(() => {
    const el = btnRef.value?.$el;
    el?.addEventListener("dragstart", handleDragStart);
  });

  onBeforeUnmount(() => {
    const el = btnRef.value?.$el;
    el?.removeEventListener("dragstart", handleDragStart);
    _dragEndCleanup?.();
  });

  // buttonProps 变化时（如 type / plain 切换），确保没有残留内联颜色
  watch(buttonProps, async () => {
    const el = btnRef.value?.$el;
    if (el) {
      el.style.backgroundColor = "";
      el.style.borderColor = "";
      el.style.color = "";
    }
  });
}

const mergedButtonStyle = computed(() => {
  // 不再注入内联颜色，按钮视觉状态完全由 CSS 类（.is-plain 等）控制
  return { ...buttonStyle.value };
});
</script>
