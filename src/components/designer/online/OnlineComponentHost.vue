<template>
  <component
    ref="innerRef"
    :is="component"
    v-bind="bindProps"
    :model-value="modelValue"
    v-on="eventHandlers || {}"
    @update:model-value="onModelUpdate"
  >
    <template v-for="(children, slotKey) in slotMap" :key="slotKey" #[slotKey]>
      <ComponentRenderer v-for="child in children" :key="child.id" :schema="child" :mode="mode" />
    </template>
  </component>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref, type Component } from "vue";
import type { ComponentSchema } from "../types";

// 异步引入递归渲染器，打断与 ComponentRenderer 的静态循环依赖（与 FormRenderer 同法）
const ComponentRenderer = defineAsyncComponent(() => import("../materials/ComponentRenderer.vue"));

defineOptions({ name: "OnlineComponentHost" });

const props = defineProps<{
  component: Component | null;
  schema: ComponentSchema;
  bindProps: Record<string, any>;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: any];
}>();

/** 内层在线组件实例：其 defineExpose 的方法需经本组件转交给 OnlineRenderer */
const innerRef = ref<any>(null);

defineExpose({
  /** 供外层渲染器读取在线组件自身暴露的实例（api.callMethod 用） */
  __getOnlineExposed: () => innerRef.value
});

/** 插槽内容：仅下发已配置且非空的插槽，空插槽保留组件自身默认内容 */
const slotMap = computed<Record<string, ComponentSchema[]>>(() => {
  const result: Record<string, ComponentSchema[]> = {};
  for (const [key, children] of Object.entries(props.schema.slots || {})) {
    if (Array.isArray(children) && children.length) result[key] = children;
  }
  return result;
});

function onModelUpdate(value: any) {
  emit("update:modelValue", value);
}
</script>
