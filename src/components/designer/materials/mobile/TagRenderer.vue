<template>
  <van-tag
    :type="tagType"
    :plain="schema.props?.effect === 'plain'"
    :round="schema.props?.round"
    :closeable="schema.props?.closable"
    :style="rootStyle"
  >
    {{ schema.props?.text || "标签" }}
  </van-tag>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { TagType } from "vant";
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

const tagType = computed<TagType>(() => {
  const typeMap: Record<string, TagType> = {
    success: "success",
    warning: "warning",
    danger: "danger",
    info: "default"
  };
  return typeMap[props.schema.props?.type] || "primary";
});
</script>
