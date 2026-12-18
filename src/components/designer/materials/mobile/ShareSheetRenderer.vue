<template>
  <van-field :label="schema.label" readonly is-link :disabled="isDisabled" :style="rootStyle" @click="openSheet" />
  <!-- van-share-sheet 自带弹层，直接使用 v-model:show 控制 -->
  <van-share-sheet
    v-model:show="show"
    :title="schema.props?.title"
    :description="schema.props?.description || undefined"
    :options="options"
    :cancel-text="schema.props?.cancelText || undefined"
    :round="schema.props?.round !== false"
    :safe-area-inset-bottom="schema.props?.safeAreaInsetBottom !== false"
    @select="onSelect"
  />
</template>

<script setup lang="ts">
import { ref, computed, inject } from "vue";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";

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

const show = ref(false);
const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);
const isDisabled = computed(() => !!props.schema.props?.disabled || formDisabled.value);

const options = computed(() => props.schema.props?.options || []);

function openSheet() {
  if (isDesign.value || isDisabled.value) return;
  show.value = true;
}

function onSelect(option: any, index: number) {
  show.value = false;
  props.eventHandlers?.select?.(option, index);
}
</script>
