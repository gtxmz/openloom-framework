<template>
  <div class="collapse-item-renderer" :style="style">
    <template v-if="schema.children && schema.children.length">
      <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" :mode="mode" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { defineAsyncComponent } from "vue";
import type { ComponentSchema } from "../../types";

const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);
</script>

<style scoped></style>
