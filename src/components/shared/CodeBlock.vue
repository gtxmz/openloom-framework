<template>
  <div class="openloom-code-block-shell openloom-code-surface" :class="{ 'is-disabled': disabled }">
    <div v-if="degraded || copyable" class="openloom-code-block-bar openloom-code-bar">
      <span v-if="degraded" class="openloom-code-block-tip openloom-code-tip">内容较长，已切换为纯文本</span>
      <button v-if="degraded" class="openloom-code-block-action openloom-code-action" type="button" @click="forceHighlight">
        高亮显示
      </button>
      <button
        v-if="copyable"
        class="openloom-code-block-action openloom-code-action"
        type="button"
        :disabled="disabled"
        @click="copy"
      >
        {{ copyLabel }}
      </button>
    </div>
    <pre
      class="openloom-code-block openloom-code-tokens"
      :class="[`language-${normalizedLanguage}`, { 'is-wrap': wrap, 'is-plain': disabled }]"
      :style="preStyle"
      :aria-disabled="disabled || undefined"
    ><code :class="`language-${normalizedLanguage}`" v-html="highlighted" /></pre>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import "prismjs/themes/prism.css";
import "./codeBlockTheme.css";
import { usePrismHighlight } from "./codeBlockHighlight";
import { copyText } from "./codeBlockClipboard";

defineOptions({ name: "CodeBlock" });

const props = withDefaults(
  defineProps<{
    /** 源码文本 */
    code?: string;
    /** 语言标识（支持别名，如 sql / js / html） */
    language?: string;
    /** 是否自动折行，关闭后长行横向滚动 */
    wrap?: boolean;
    /** 容器最大高度，超出后内部滚动；`none` 不限高 */
    maxHeight?: string;
    /** 字号（px） */
    fontSize?: number;
    /** 是否显示复制按钮 */
    copyable?: boolean;
    /** 禁用态：整体置灰、不可选中、复制按钮禁用 */
    disabled?: boolean;
  }>(),
  {
    code: "",
    language: "javascript",
    wrap: true,
    maxHeight: "320px",
    fontSize: 14,
    copyable: true,
    disabled: false
  }
);

const source = computed(() => props.code ?? "");
const languageRef = computed(() => props.language);

const { highlighted, degraded, normalizedLanguage, forceHighlight } = usePrismHighlight(source, languageRef);

const preStyle = computed(() => ({
  fontSize: `${props.fontSize}px`,
  maxHeight: props.maxHeight === "none" ? undefined : props.maxHeight
}));

const copyLabel = ref("复制");
let copyTimer: ReturnType<typeof setTimeout> | undefined;

async function copy() {
  if (props.disabled) return;
  const ok = await copyText(props.code ?? "");
  copyLabel.value = ok ? "已复制" : "复制失败";
  if (copyTimer) clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    copyTimer = undefined;
    copyLabel.value = "复制";
  }, 1500);
}

onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer);
});
</script>

<style scoped>
.openloom-code-block-shell {
  position: relative;
  background: #f6f8fa;
  border-radius: 6px;
  overflow: hidden;
}

.openloom-code-block-shell.is-disabled {
  background: #f2f3f5;
}

.openloom-code-block-bar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 4px 8px;
  border-bottom: 1px solid #e1e4e8;
  font-size: 12px;
  line-height: 20px;
  color: #57606a;
}

.openloom-code-block-tip {
  margin-right: auto;
}

.openloom-code-block-action {
  appearance: none;
  height: 22px;
  padding: 0 8px;
  border: 1px solid #d0d7de;
  border-radius: 4px;
  background: #fff;
  color: #24292f;
  font-size: 12px;
  line-height: 20px;
  cursor: pointer;
}

.openloom-code-block-action:hover:not(:disabled) {
  background: #f3f4f6;
}

.openloom-code-block-action:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.openloom-code-block {
  margin: 0;
  padding: 12px 16px;
  overflow: auto;
  -webkit-overflow-scrolling: touch;
  background: transparent;
  font-family: Consolas, Monaco, "Andale Mono", "Ubuntu Mono", monospace;
  line-height: 1.6;
  tab-size: 2;
  white-space: pre;
}

.openloom-code-block.is-wrap {
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.openloom-code-block.is-plain {
  color: #8a919f;
  cursor: not-allowed;
  user-select: none;
}

.openloom-code-block code {
  font-family: inherit;
  background: none;
  padding: 0;
}
</style>
