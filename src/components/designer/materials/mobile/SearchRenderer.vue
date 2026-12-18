<template>
  <van-search
    v-bind="bindProps"
    v-on="eventHandlers"
    :model-value="modelValue"
    :style="rootStyle"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <template v-if="customLeftIcon" #left-icon>
      <IconValue :icon="customLeftIcon" />
    </template>
  </van-search>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ComponentSchema } from "../../types";
import IconValue from "@/components/IconValue/index.vue";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// 设计模式下禁用交互（画布仅展示样式，点击用于选中组件）
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

defineEmits(["update:modelValue"]);

const bindProps = computed(() => {
  const p = props.schema.props || {};
  return {
    placeholder: p.placeholder,
    shape: p.shape || "square",
    disabled: p.disabled,
    showAction: !!p.showAction,
    actionText: p.actionText || "搜索",
    clearable: p.clearable !== false,
    maxlength: p.maxlength,
    inputAlign: p.inputAlign || "left",
    readonly: !!p.readonly,
    background: p.background || "",
    leftIcon: p.leftIcon && !p.leftIcon.includes(":") ? p.leftIcon : undefined
  };
});

// 含冒号的图标值（iconify / 自定义 SVG）走 left-icon 插槽；Vant 图标名仍走 prop
const customLeftIcon = computed(() => {
  const value = props.schema.props?.leftIcon;
  return value && value.includes(":") ? value : "";
});
</script>
