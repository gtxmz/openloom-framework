<template>
  <div class="markdown-body" :style="style" v-html="renderedHtml" />
</template>

<script setup lang="ts">
import { computed } from "vue";
import MarkdownIt from "markdown-it";
import "github-markdown-css/github-markdown.css";
import { sanitizeHtml } from "@/utils/sanitizeHtml";
import type { ComponentSchema } from "../../types";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// html: false 显式禁用 md 文本中的原始 HTML 解析：渲染管线只消费 md 语法，HTML 一律走 sanitizeHtml 白名单
const md = new MarkdownIt({ html: false });

// 将 markdown 文本通过 markdown-it 渲染为 HTML 后统一消毒
const renderedHtml = computed(() => {
  const content = props.modelValue ?? props.schema.props?.content ?? "# Markdown\n请输入Markdown内容";
  return sanitizeHtml(md.render(content));
});
</script>
