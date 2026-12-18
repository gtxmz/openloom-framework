<template>
  <van-image v-bind="bindProps" v-on="eventHandlers" :style="rootStyle" />
</template>

<script setup lang="ts">
import { computed } from "vue";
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
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

const bindProps = computed(() => {
  const p = props.schema.props || {};
  return {
    src: p.src,
    width: p.width,
    height: p.height,
    fit: p.fit || "cover",
    round: p.round,
    lazyLoad: p.lazyLoad
  };
});
</script>
