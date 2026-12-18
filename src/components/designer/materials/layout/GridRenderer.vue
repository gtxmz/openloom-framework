<template>
  <div :style="[gridStyle, style]">
    <template v-if="schema.children && schema.children.length">
      <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" :mode="mode" />
    </template>
  </div>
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

const gridStyle = computed(() => {
  const p = props.schema.props || {};
  const s: Record<string, string> = {
    display: "grid",
    gap: p.gap || "10px",
    justifyItems: p.justifyItems || "stretch",
    alignItems: p.alignItems || "stretch"
  };
  if (p.columns) s.gridTemplateColumns = p.columns;
  if (p.rows) s.gridTemplateRows = p.rows;
  return s;
});
</script>

<style scoped></style>
