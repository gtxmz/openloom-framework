<template>
  <van-swipe
    :autoplay="schema.props?.autoplay === false ? 0 : schema.props?.interval || 3000"
    :loop="schema.props?.loop !== false"
    :show-indicators="schema.props?.indicatorPosition !== 'none'"
    :style="swipeStyle"
  >
    <van-swipe-item v-for="(item, index) in items" :key="index">
      <van-image :src="item.src" :alt="item.alt" fit="cover" style="width: 100%; height: 100%" />
    </van-swipe-item>
  </van-swipe>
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
const swipeStyle = computed(() => ({
  ...props.style,
  height: props.schema.props?.height || "200px",
  ...(isDesign.value ? { pointerEvents: "none" as const } : {})
}));

// 幻灯片数据来自 props.items（与 PC 端一致）
const items = computed<Array<{ src: string; alt?: string }>>(() => props.schema.props?.items || []);
</script>
