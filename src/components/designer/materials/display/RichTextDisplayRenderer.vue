<template>
  <div ref="containerRef" class="rich-text-display" :style="[schema.style || {}, style]">
    <span v-if="isEmpty && mode === 'design'" class="empty-placeholder">请输入富文本内容</span>
    <div v-else v-html="htmlContent" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUpdated, ref, nextTick } from "vue";
import { sanitizeHtml } from "@/utils/sanitizeHtml";
import type { ComponentSchema } from "../../types";
import "@wangeditor-next/editor/dist/css/style.css";
import Prism from "prismjs";
import "prismjs/themes/prism.css";
// 常用语言包
import "prismjs/components/prism-javascript";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-css";
import "prismjs/components/prism-scss";
import "prismjs/components/prism-json";
import "prismjs/components/prism-markup";
import "prismjs/components/prism-java";
import "prismjs/components/prism-python";
import "prismjs/components/prism-sql";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-yaml";
import "prismjs/components/prism-xml-doc";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

const containerRef = ref<HTMLElement>();

const htmlContent = computed(() =>
  sanitizeHtml(props.modelValue || props.schema.props?.content || props.schema.props?.html || "")
);
const isEmpty = computed(() => !htmlContent.value);

function highlightCode() {
  if (containerRef.value) {
    nextTick(() => {
      if (containerRef.value) {
        Prism.highlightAllUnder(containerRef.value);
      }
    });
  }
}

onMounted(highlightCode);
onUpdated(highlightCode);
</script>

<style scoped>
.rich-text-display {
  overflow: hidden;
  word-break: break-word;
  line-height: 1.6;
  min-height: 24px;
}

.empty-placeholder {
  color: #c0c4cc;
  font-style: italic;
  font-size: 14px;
}

/* CSS reset / 继承：确保富文本 HTML 标签正确显示 */
.rich-text-display :deep(h1),
.rich-text-display :deep(h2),
.rich-text-display :deep(h3),
.rich-text-display :deep(h4),
.rich-text-display :deep(h5),
.rich-text-display :deep(h6) {
  margin-top: 0.5em;
  margin-bottom: 0.3em;
  font-weight: bold;
  line-height: 1.3;
}

.rich-text-display :deep(h1) {
  font-size: 2em;
}
.rich-text-display :deep(h2) {
  font-size: 1.5em;
}
.rich-text-display :deep(h3) {
  font-size: 1.25em;
}
.rich-text-display :deep(h4) {
  font-size: 1.1em;
}
.rich-text-display :deep(h5) {
  font-size: 1em;
}
.rich-text-display :deep(h6) {
  font-size: 0.9em;
}

.rich-text-display :deep(p) {
  margin-top: 0;
  margin-bottom: 0.6em;
}

.rich-text-display :deep(ul),
.rich-text-display :deep(ol) {
  padding-left: 1.5em;
  margin-top: 0;
  margin-bottom: 0.6em;
}

.rich-text-display :deep(li) {
  margin-bottom: 0.2em;
}

.rich-text-display :deep(blockquote) {
  margin: 0.5em 0;
  padding: 0.4em 1em;
  border-left: 4px solid #dcdfe6;
  color: #606266;
  background: #f5f7fa;
}

.rich-text-display :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 0.6em;
}

.rich-text-display :deep(th),
.rich-text-display :deep(td) {
  border: 1px solid #dcdfe6;
  padding: 6px 10px;
  text-align: left;
}

.rich-text-display :deep(th) {
  background: #f5f7fa;
  font-weight: bold;
}

.rich-text-display :deep(a) {
  color: #409eff;
  text-decoration: none;
}

.rich-text-display :deep(a:hover) {
  text-decoration: underline;
}

.rich-text-display :deep(img) {
  max-width: 100%;
  height: auto;
  vertical-align: middle;
}

.rich-text-display :deep(pre) {
  margin: 0.5em 0;
  padding: 0.8em 1em;
  background: #f5f7fa;
  border-radius: 4px;
  overflow-x: auto;
  font-family: monospace;
  font-size: 0.9em;
  line-height: 1.5;
}

.rich-text-display :deep(code) {
  padding: 0.1em 0.4em;
  background: #f0f2f5;
  border-radius: 3px;
  font-family: monospace;
  font-size: 0.9em;
}

.rich-text-display :deep(pre code) {
  padding: 0;
  background: none;
  white-space: pre;
}

.rich-text-display :deep(hr) {
  border: none;
  border-top: 1px solid #dcdfe6;
  margin: 0.8em 0;
}
</style>
