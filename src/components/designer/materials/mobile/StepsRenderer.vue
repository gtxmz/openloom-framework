<template>
  <van-steps
    :active="schema.props?.active ?? 0"
    :direction="schema.props?.direction || 'horizontal'"
    :active-color="schema.props?.activeColor || undefined"
    :inactive-color="schema.props?.inactiveColor || undefined"
    :active-icon="vantIconOrUndefined(schema.props?.activeIcon)"
    :finish-icon="vantIconOrUndefined(schema.props?.finishIcon)"
    :inactive-icon="vantIconOrUndefined(schema.props?.inactiveIcon)"
    :style="rootStyle"
  >
    <van-step v-for="(item, index) in items" :key="index">
      <template v-if="customActiveIcon" #active-icon>
        <IconValue class="van-step__icon van-step__icon--active" :icon="customActiveIcon" />
      </template>
      <template v-if="customFinishIcon" #finish-icon>
        <IconValue class="van-step__icon van-step__icon--finish" :icon="customFinishIcon" />
      </template>
      <template v-if="customInactiveIcon" #inactive-icon>
        <IconValue class="van-step__icon" :icon="customInactiveIcon" />
      </template>
      {{ item.text }}
    </van-step>
  </van-steps>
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

const items = computed<Array<{ text: string }>>(() => props.schema.props?.items || []);

// 含冒号的图标值（iconify / 自定义 SVG）无法走 Vant 的 icon prop，改用逐 step 插槽；Vant 图标名仍走父级 prop
const customActiveIcon = computed(() => customIconValue(props.schema.props?.activeIcon));
const customFinishIcon = computed(() => customIconValue(props.schema.props?.finishIcon));
const customInactiveIcon = computed(() => customIconValue(props.schema.props?.inactiveIcon));

function customIconValue(value?: string): string {
  return value && value.includes(":") ? value : "";
}

function vantIconOrUndefined(value?: string): string | undefined {
  return value && !value.includes(":") ? value : undefined;
}
</script>
