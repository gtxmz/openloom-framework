<template>
  <van-cell
    :title="schema.label"
    :value="images.length ? `共 ${images.length} 张图片` : '暂无图片'"
    is-link
    :style="rootStyle"
    @click="onClick"
  >
    <template v-if="firstImage" #icon>
      <img :src="firstImage" class="image-preview-thumb" alt="预览图" />
    </template>
  </van-cell>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { showImagePreview } from "vant";
import type { ComponentSchema } from "../../types";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// 设计模式下禁用交互（画布仅展示样式，点击用于选中组件）
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

const images = computed<string[]>(() => {
  const list = props.schema.props?.images;
  return Array.isArray(list) ? list.filter(item => typeof item === "string" && !!item) : [];
});

const firstImage = computed(() => images.value[0] || "");

function onClick() {
  if (isDesign.value) return;
  if (!images.value.length) return;
  const p = props.schema.props || {};
  showImagePreview({
    images: images.value,
    startPosition: Number(p.startPosition ?? 0) || 0,
    loop: p.loop !== false,
    showIndex: p.showIndex !== false,
    closeable: !!p.closeable,
    vertical: !!p.vertical,
    showIndicators: p.showIndicators !== false
  });
}
</script>

<style scoped>
.image-preview-thumb {
  width: 32px;
  height: 32px;
  margin-right: 8px;
  object-fit: cover;
  border-radius: 4px;
}
</style>
