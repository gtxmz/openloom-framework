<template>
  <el-card v-bind="cardProps" :style="style">
    <template v-if="schema.props?.header" #header>
      <span>{{ schema.props.header }}</span>
    </template>
    <template v-if="schema.children && schema.children.length">
      <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" :mode="mode" />
    </template>
  </el-card>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent } from "vue";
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

const cardProps = computed(() => {
  const { header, ...rest } = props.schema.props || {};
  return rest;
});
</script>

<style scoped></style>
