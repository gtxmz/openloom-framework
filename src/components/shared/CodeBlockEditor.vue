<template>
  <CodeBlock
    v-if="disabled"
    :code="modelValue"
    :language="language"
    :wrap="wrap"
    :max-height="maxHeight"
    :font-size="fontSize"
    :copyable="copyable"
    disabled
  />
  <div v-else class="openloom-code-editor openloom-code-surface" :style="rootStyle">
    <div v-if="degraded" class="openloom-code-editor-tip openloom-code-tip">内容较长，已暂停高亮</div>
    <div class="openloom-code-editor-content">
      <pre
        class="openloom-code-editor-highlight openloom-code-tokens"
        :class="[`language-${normalizedLanguage}`, { 'is-plain': degraded }]"
        aria-hidden="true"
      ><code :class="`language-${normalizedLanguage}`" v-html="highlighted" /></pre>
      <textarea
        ref="inputRef"
        class="openloom-code-editor-input openloom-code-input"
        :class="{ 'is-plain': degraded }"
        :value="modelValue"
        wrap="soft"
        spellcheck="false"
        autocomplete="off"
        autocapitalize="off"
        autocorrect="off"
        :placeholder="placeholder"
        @input="onInput"
        @keydown="onKeydown"
        @compositionstart="onCompositionStart"
        @compositionend="onCompositionEnd"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import "prismjs/themes/prism.css";
import "./codeBlockTheme.css";
import CodeBlock from "./CodeBlock.vue";
import { usePrismHighlight } from "./codeBlockHighlight";

defineOptions({ name: "CodeBlockEditor" });

const props = withDefaults(
  defineProps<{
    /** 源码文本 */
    modelValue?: string;
    /** 语言标识（支持别名） */
    language?: string;
    /** 只读回退态的折行开关（编辑态固定软换行，保证两层排版一致） */
    wrap?: boolean;
    /** 最大高度，超出后容器滚动；`none` 不限高 */
    maxHeight?: string;
    /** 字号（px）；移动端建议 ≥16px 以免聚焦缩放 */
    fontSize?: number;
    /** 空内容占位提示 */
    placeholder?: string;
    /** 禁用：不渲染输入框，回落只读层并置灰 */
    disabled?: boolean;
    /** 只读回退态的复制按钮开关 */
    copyable?: boolean;
  }>(),
  {
    modelValue: "",
    language: "javascript",
    wrap: true,
    maxHeight: "320px",
    fontSize: 14,
    placeholder: "",
    disabled: false,
    copyable: true
  }
);

const emit = defineEmits<{ (event: "update:modelValue", value: string): void }>();

const source = computed(() => props.modelValue ?? "");
const languageRef = computed(() => props.language);

const { highlighted, degraded, normalizedLanguage, pauseHighlight, resumeHighlight } = usePrismHighlight(source, languageRef, {
  debounceDelay: 30
});

/**
 * 输入层与高亮层共用同一组排版变量：字号 / 限高由容器下发，
 * 内边距、行高、字体、折行规则由样式统一约定，禁止两层各自设置。
 */
const rootStyle = computed<Record<string, string>>(() => ({
  "--openloom-code-font-size": `${props.fontSize}px`,
  "--openloom-code-max-height": props.maxHeight === "none" ? "none" : props.maxHeight
}));

const inputRef = ref<HTMLTextAreaElement>();

function onInput(event: Event) {
  emit("update:modelValue", (event.target as HTMLTextAreaElement).value);
}

/** 输入法组词期间暂停重排，上屏后再对齐最新文本 */
function onCompositionStart() {
  pauseHighlight();
}

function onCompositionEnd(event: CompositionEvent) {
  onInput(event);
  resumeHighlight();
}

function insertAtCursor(text: string) {
  const el = inputRef.value;
  if (!el) return;
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? start;
  emit("update:modelValue", `${el.value.slice(0, start)}${text}${el.value.slice(end)}`);
  nextTick(() => {
    el.selectionStart = start + text.length;
    el.selectionEnd = start + text.length;
  });
}

/** PC 物理键盘 Tab 插入缩进而不是跳焦点；移动端软键盘不会触发 */
function onKeydown(event: KeyboardEvent) {
  if (event.key !== "Tab" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  insertAtCursor("  ");
}

// 供宿主渲染器的 api.callMethod 对齐：只读/禁用态下 inputRef 为空，调用即为无副作用空操作
function focus() {
  inputRef.value?.focus();
}

function blur() {
  inputRef.value?.blur();
}

function select() {
  inputRef.value?.select();
}

function clear() {
  emit("update:modelValue", "");
}

defineExpose({ focus, blur, select, clear });
</script>

<style scoped>
.openloom-code-editor {
  position: relative;
  max-height: var(--openloom-code-max-height);
  background: #f6f8fa;
  border-radius: 6px;
  overflow: auto;
  -webkit-overflow-scrolling: touch;
}

.openloom-code-editor-tip {
  padding: 4px 16px;
  border-bottom: 1px dashed #e1e4e8;
  font-size: 12px;
  line-height: 20px;
  color: #57606a;
}

.openloom-code-editor-content {
  position: relative;
  min-height: 120px;
}

/* 两层共用全部排版属性，任何一项单独设置都会造成折行错位 */
.openloom-code-editor-highlight,
.openloom-code-editor-input {
  margin: 0;
  padding: 12px 16px;
  box-sizing: border-box;
  font-family: Consolas, Monaco, "Andale Mono", "Ubuntu Mono", monospace;
  font-size: var(--openloom-code-font-size);
  line-height: 1.6;
  letter-spacing: normal;
  tab-size: 2;
  white-space: pre-wrap;
  word-break: break-word;
}

.openloom-code-editor-highlight {
  overflow: hidden;
  background: transparent;
  pointer-events: none;
}

.openloom-code-editor-highlight code {
  font-family: inherit;
  background: none;
  padding: 0;
}

.openloom-code-editor-input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
  outline: none;
  resize: none;
  overflow: hidden;
  background: transparent;
  color: transparent;
  -webkit-text-fill-color: transparent;
  caret-color: #1f2328;
}

.openloom-code-editor-input::placeholder {
  color: #8a919f;
  -webkit-text-fill-color: #8a919f;
}

/* 降级为纯文本时输入层必须恢复可见前景色，否则文字与背景同色 */
.openloom-code-editor-input.is-plain {
  color: #1f2328;
  -webkit-text-fill-color: currentColor;
}
</style>
