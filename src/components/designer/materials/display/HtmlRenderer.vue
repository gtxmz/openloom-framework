<template>
  <div class="html-renderer" :style="style" v-html="content" />
</template>

<script setup lang="ts">
import { computed } from "vue";
import { sanitizeHtml } from "@/utils/sanitizeHtml";
import type { ComponentSchema } from "../../types";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

const content = computed(() => sanitizeHtml(props.modelValue ?? props.schema.props?.content ?? ""));
</script>
