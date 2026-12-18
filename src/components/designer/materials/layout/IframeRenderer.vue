<template>
  <div class="iframe-container" :style="[baseStyle, style]">
    <template v-if="mode === 'design' && !iframeSrc">
      <div class="empty-placeholder">请配置 iframe 地址</div>
    </template>
    <iframe
      v-else
      :src="iframeSrc"
      :width="iframeWidth"
      :height="iframeHeight"
      :allowfullscreen="allowFullscreen"
      :sandbox="sandbox || undefined"
      :style="iframeStyle"
      @load="handleLoad"
      @error="handleError"
    />
  </div>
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

const p = computed(() => props.schema.props || {});
const mode = computed(() => props.mode || "render");

const iframeSrc = computed(() => p.value.src || "");
const iframeWidth = computed(() => p.value.width || "100%");
const iframeHeight = computed(() => p.value.height || "400px");
const scrolling = computed(() => p.value.scrolling || "auto");
const allowFullscreen = computed(() => p.value.allowFullscreen ?? true);
const sandbox = computed(() => p.value.sandbox || "");

const overflowMap: Record<string, string> = { auto: "auto", yes: "scroll", no: "hidden" };

const iframeStyle = computed(() => {
  const style: Record<string, any> = {};
  if (scrolling.value !== "auto") {
    style.overflow = overflowMap[scrolling.value] || "auto";
  }
  if (mode.value === "design") {
    style.pointerEvents = "none";
  }
  return style;
});

const baseStyle = computed(() => {
  return props.schema.style || {};
});

function handleLoad(e: Event) {
  props.eventHandlers?.load?.(e);
}

function handleError(e: Event) {
  props.eventHandlers?.error?.(e);
}
</script>

<style scoped>
.iframe-container {
  position: relative;
  width: 100%;
}

.iframe-container iframe {
  display: block;
  border: none;
}

.empty-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 120px;
  border: 1px dashed #dcdfe6;
  border-radius: 4px;
  color: #909399;
  font-size: 14px;
  background: #f5f7fa;
}
</style>
