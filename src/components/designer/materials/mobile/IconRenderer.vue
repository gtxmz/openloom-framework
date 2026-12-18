<template>
  <span class="mobile-icon-renderer" :style="rootStyle">
    <IconValue
      v-if="schema.props?.icon"
      :icon="schema.props.icon"
      :size="schema.props?.size || 24"
      :color="schema.props?.color"
    />
    <span v-else class="icon-placeholder">图标</span>
  </span>
</template>

<script setup lang="ts">
import { computed } from "vue";
import IconValue from "@/components/IconValue/index.vue";
import type { ComponentSchema } from "../../types";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// disable interaction in design mode (canvas shows style only, click selects component)
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({
  ...props.style,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  ...(isDesign.value ? { pointerEvents: "none" as const } : {})
}));
</script>

<style scoped>
.icon-placeholder {
  color: #c0c4cc;
  font-size: 12px;
  padding: 4px 8px;
  border: 1px dashed #dcdfe6;
  border-radius: 4px;
}
</style>
