<template>
  <code class="guide-inline-hl openloom-code-tokens" v-html="highlighted" />
</template>

<script setup lang="ts">
import { computed } from "vue";
import { usePrismHighlight } from "@/components/shared/codeBlockHighlight";
import { PLAIN_LANGUAGE } from "@/components/shared/codeBlockLanguages";

/**
 * 帮助内容行内代码：按文本形态自动识别 JSON / SQL / 表达式并做 Prism 高亮。
 * <p>用于参数说明表的示例列等无法使用块级代码框的位置。</p>
 */
defineOptions({ name: "GuideInlineCode" });

const props = defineProps<{
  /** 代码文本 */
  text: string;
}>();

/**
 * 按文本形态推断语言
 *
 * @param text 代码文本
 * @returns 语言 id（无法识别时为 plaintext）
 */
const guessLanguage = (text: string): string => {
  const trimmed = text.trim();
  if (!trimmed) {
    return PLAIN_LANGUAGE;
  }
  if (/^[[{]/.test(trimmed)) {
    return "json";
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return PLAIN_LANGUAGE;
  }
  if (/\b(select|from|where|insert|update|delete|and|or|limit)\b/i.test(trimmed) && /\s/.test(trimmed)) {
    return "sql";
  }
  if (/[=<>!]=?|&&|\|\||\?/.test(trimmed)) {
    return "javascript";
  }
  return PLAIN_LANGUAGE;
};

const source = computed(() => props.text);
const language = computed(() => guessLanguage(props.text));
const { highlighted } = usePrismHighlight(source, language);
</script>

<style scoped lang="scss">
.guide-inline-hl {
  font-family: Consolas, Monaco, monospace;
  font-size: 11px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
