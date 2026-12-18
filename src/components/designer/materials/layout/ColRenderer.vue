<template>
  <el-col v-bind="bindProps" :style="style">
    <template v-if="schema.children && schema.children.length">
      <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" :mode="mode" />
    </template>
  </el-col>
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

const bindProps = computed(() => ({ ...props.schema.props }));
</script>

<style scoped></style>
