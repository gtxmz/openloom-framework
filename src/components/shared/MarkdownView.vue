<template>
  <div class="markdown-body openloom-markdown" :style="rootStyle" v-html="renderedHtml" />
</template>

<script setup lang="ts">
import { computed } from "vue";
import MarkdownIt from "markdown-it";
import "github-markdown-css/github-markdown.css";
import { sanitizeHtml } from "@/utils/sanitizeHtml";

defineOptions({ name: "MarkdownView" });

const props = withDefaults(
  defineProps<{
    /** Markdown 文本 */
    content: string;
    /** 渲染结果是否允许滚动，默认自适应高度 */
    maxHeight?: string;
  }>(),
  { maxHeight: "" }
);

// html: false 显式禁用 md 文本中的原始 HTML 解析：渲染管线只消费 md 语法，HTML 一律走白名单消毒
const md = new MarkdownIt({ html: false });

const renderedHtml = computed(() => sanitizeHtml(md.render(props.content ?? "")));

const rootStyle = computed(() => (props.maxHeight ? { maxHeight: props.maxHeight, overflow: "auto" } : {}));
</script>

<style scoped>
.openloom-markdown {
  min-height: 24px;
  word-break: break-word;
  background: transparent;
}
</style>
