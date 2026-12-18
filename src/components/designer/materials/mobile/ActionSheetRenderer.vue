<template>
  <van-field :label="schema.label" readonly is-link :disabled="isDisabled" :style="rootStyle" @click="openSheet" />
  <!-- van-action-sheet 自带弹层与遮罩，直接使用 v-model:show 控制 -->
  <van-action-sheet
    v-model:show="show"
    :z-index="VANT_Z_INDEX"
    :teleport="resolveVantTeleportTarget()"
    :actions="actions"
    :title="schema.props?.title || undefined"
    :description="schema.props?.description || undefined"
    :cancel-text="schema.props?.cancelText || undefined"
    :close-on-click-action="schema.props?.closeOnClickAction !== false"
    :closeable="schema.props?.closeable !== false"
    :close-icon="schema.props?.closeIcon || undefined"
    :safe-area-inset-bottom="schema.props?.safeAreaInsetBottom !== false"
    @select="onSelect"
    @cancel="onCancel"
  />
</template>

<script setup lang="ts">
import { ref, computed, inject } from "vue";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { VANT_Z_INDEX, resolveVantTeleportTarget } from "./vantLayer";

interface SheetAction {
  name: string;
  subname?: string;
  disabled?: boolean;
  loading?: boolean;
}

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

const actions = computed<SheetAction[]>(() => props.schema.props?.actions || []);

function openSheet() {
  if (isDesign.value || isDisabled.value) return;
  show.value = true;
}

function onSelect(action: SheetAction, index: number) {
  show.value = false;
  props.eventHandlers?.select?.(action, index);
}

function onCancel() {
  show.value = false;
  props.eventHandlers?.cancel?.();
}
</script>
