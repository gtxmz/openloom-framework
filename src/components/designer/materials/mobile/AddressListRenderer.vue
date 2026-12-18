<template>
  <van-address-list
    v-model="chosenId"
    :list="list"
    :add-button-text="schema.props?.addButtonText || '新增地址'"
    :default-tag-text="schema.props?.defaultTagText || '默认'"
    :show-add-button="schema.props?.showAddButton !== false"
    :switchable="schema.props?.switchable !== false"
    :right-icon="schema.props?.rightIcon || undefined"
    :style="rootStyle"
    @add="onAdd"
    @edit="onEdit"
  />
</template>

<script setup lang="ts">
import { ref, computed, watch } from "vue";
import type { ComponentSchema } from "../../types";

interface AddressItem {
  id: string;
  name: string;
  tel: string;
  address: string;
  isDefault?: boolean;
}

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

// 设计模式下禁用交互（画布仅展示样式，点击用于选中组件）
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

const list = computed<AddressItem[]>(() => props.schema.props?.list || []);

/** 组件值为选中地址的 id */
const chosenId = ref<any>(props.modelValue);

watch(
  () => props.modelValue,
  val => {
    if (val !== chosenId.value) chosenId.value = val;
  }
);

watch(chosenId, val => {
  if (isDesign.value) return;
  emit("update:modelValue", val);
  props.eventHandlers?.change?.(val);
});

function onAdd() {
  if (isDesign.value) return;
  props.eventHandlers?.add?.();
}

function onEdit(item: AddressItem, index: number) {
  if (isDesign.value) return;
  props.eventHandlers?.edit?.(item, index);
}
</script>
