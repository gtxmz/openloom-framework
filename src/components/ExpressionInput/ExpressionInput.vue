<template>
  <div ref="rootRef" class="expression-input">
    <textarea
      ref="textareaRef"
      class="ei-editor"
      :value="innerValue"
      :rows="rows"
      :placeholder="placeholder"
      :disabled="disabled"
      :style="{ resize }"
      spellcheck="false"
      @input="onInput"
      @keydown="onKeydown"
      @keyup="syncCaret"
      @click="syncCaret"
      @select="syncCaret"
      @focus="onFocus"
      @blur="onBlur"
    />
    <!-- 候选浮层：挂在 body，避免侧栏/弹窗 overflow 裁剪 -->
    <Teleport to="body">
      <div v-if="panelVisible" ref="panelRef" class="ei-panel" :style="panelStyle">
        <div class="ei-list">
          <div
            v-for="(item, index) in suggestions"
            :key="item.kind + item.value"
            class="ei-item"
            :class="{ active: index === activeIndex }"
            @mousedown.prevent="applySuggestion(item)"
            @mouseenter="activeIndex = index"
          >
            <span class="ei-item-value">{{ item.value }}</span>
            <span class="ei-item-label">{{ item.label }}</span>
            <span v-if="item.group" class="ei-item-group">{{ item.group }}</span>
          </div>
        </div>
        <div class="ei-foot">
          <span v-if="activeItem?.description" class="ei-foot-desc">{{ activeItem.description }}</span>
          <span v-else class="ei-foot-tip">↑↓ 选择，Tab / Enter 补全，Esc 关闭</span>
        </div>
      </div>
    </Teleport>
    <div v-if="showError" class="ei-message">{{ validation.message }}</div>
  </div>
</template>

<script lang="ts" setup>
/**
 * 通用表达式输入框
 * <p>输入即出候选：按光标所在标识符过滤字段与运算符候选，选中后替换当前词并回写光标；
 * 支持 `{字段}` 占位符模式（页眉页脚等场景）；下方实时给出结构校验提示。
 * 键盘：↑↓ 切换候选，Tab / Enter 补全，Esc 关闭候选。</p>
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import {
  applyExpressionSuggestion,
  buildExpressionSuggestions,
  parseExpressionToken,
  validateExpression,
  type ExpressionFieldOption,
  type ExpressionOperatorOption,
  type ExpressionSuggestion,
  type ExpressionTokenOptions
} from "./expressionInput";

defineOptions({ name: "ExpressionInput" });

const props = withDefaults(
  defineProps<{
    /** 表达式文本（v-model；允许宿主字段为可选，未传按空串处理） */
    modelValue?: string;
    /** 字段候选（主表字段、系统变量等） */
    fields?: ExpressionFieldOption[];
    /** 运算符/关键字候选 */
    operators?: ExpressionOperatorOption[];
    /** 占位提示 */
    placeholder?: string;
    /** 文本域行数 */
    rows?: number;
    /** 是否禁用 */
    disabled?: boolean;
    /** 是否显示实时校验提示（默认显示） */
    showValidate?: boolean;
    /** 文本域缩放方式（默认纵向可拖） */
    resize?: "none" | "vertical" | "horizontal" | "both";
    /** 占位符前缀（如 "{"）：设置后按 `{字段}` 语法给候选，应用时自动补右花括号 */
    prefix?: string;
    /** 占位符右闭合符（prefix 生效时使用，默认 "}"） */
    suffix?: string;
  }>(),
  {
    modelValue: "",
    fields: () => [],
    operators: () => [],
    placeholder: "",
    rows: 2,
    disabled: false,
    showValidate: true,
    resize: "vertical",
    prefix: "",
    suffix: "}"
  }
);

const emit = defineEmits<{
  /** 文本变化 */
  (e: "update:modelValue", value: string): void;
  /** 文本变化（与 update:modelValue 同值，供需要 change 语义的宿主监听） */
  (e: "input", value: string): void;
}>();

const rootRef = ref<HTMLElement>();
const textareaRef = ref<HTMLTextAreaElement>();
const panelRef = ref<HTMLElement>();
/** 内部文本：与父组件值保持同步，输入时先本地更新以保证同一 tick 内候选解析正确 */
const innerValue = ref(String(props.modelValue ?? ""));
const caret = ref(0);
const activeIndex = ref(0);
const visible = ref(false);
const touched = ref(false);
let blurTimer = 0;

watch(
  () => props.modelValue,
  value => {
    const next = String(value ?? "");
    if (next !== innerValue.value) innerValue.value = next;
  }
);

/** 占位符模式选项（未设置 prefix 时为普通表达式模式） */
const tokenOptions = computed<ExpressionTokenOptions | undefined>(() =>
  props.prefix ? { prefix: props.prefix, suffix: props.suffix } : undefined
);

/** 光标所在 token */
const state = computed(() => parseExpressionToken(innerValue.value, caret.value, tokenOptions.value));

/** 候选列表 */
const suggestions = computed(() =>
  visible.value ? buildExpressionSuggestions(state.value, { fields: props.fields, operators: props.operators }) : []
);

/** 当前高亮候选 */
const activeItem = computed(() => suggestions.value[Math.min(activeIndex.value, suggestions.value.length - 1)]);

/** 结构校验 */
const validation = computed(() => validateExpression(innerValue.value, tokenOptions.value));

/** 是否展示校验错误（输入过才提示，避免空值一打开就红） */
const showError = computed(() => props.showValidate && touched.value && !validation.value.ok);

/** 浮层是否可见（没有候选时不渲染） */
const panelVisible = computed(() => visible.value && suggestions.value.length > 0);

/** 浮层定位：贴文本域下方，越界时向上/向内收 */
const panelStyle = computed(() => {
  const viewportWidth = typeof window === "undefined" ? 1280 : window.innerWidth;
  const viewportHeight = typeof window === "undefined" ? 800 : window.innerHeight;
  const width = Math.min(Math.max(340, textareaRef.value?.getBoundingClientRect().width ?? 0), viewportWidth - 24);
  const rect = textareaRef.value?.getBoundingClientRect();
  if (!rect) return { left: "12px", top: "96px", width: `${width}px` };
  let left = rect.left;
  if (left + width > viewportWidth - 12) left = Math.max(12, viewportWidth - width - 12);
  const height = Math.min(280, 44 + suggestions.value.length * 28);
  let top = rect.bottom + 4;
  if (top + height > viewportHeight - 12) top = Math.max(12, rect.top - height - 4);
  return { left: `${left}px`, top: `${top}px`, width: `${width}px` };
});

/** 同步光标位置 */
const syncCaret = () => {
  const el = textareaRef.value;
  if (!el) return;
  caret.value = el.selectionStart ?? innerValue.value.length;
};

/** 输入：本地更新 + 上抛 + 按当前 token 决定是否出候选 */
const onInput = (event: Event) => {
  const el = event.target as HTMLTextAreaElement;
  innerValue.value = el.value;
  caret.value = el.selectionStart ?? el.value.length;
  touched.value = true;
  activeIndex.value = 0;
  emit("update:modelValue", el.value);
  emit("input", el.value);
  const current = parseExpressionToken(el.value, caret.value, tokenOptions.value);
  visible.value = current.segment === "token";
};

/** 聚焦：同步光标（不主动弹候选，避免一进输入框就遮挡） */
const onFocus = () => {
  window.clearTimeout(blurTimer);
  syncCaret();
};

/** 失焦：延时关闭，给候选点击留出时间 */
const onBlur = () => {
  window.clearTimeout(blurTimer);
  blurTimer = window.setTimeout(() => {
    visible.value = false;
  }, 120);
};

/** 应用候选并回写光标 */
const applySuggestion = (item: ExpressionSuggestion) => {
  const result = applyExpressionSuggestion(innerValue.value, state.value, item, tokenOptions.value);
  innerValue.value = result.text;
  caret.value = result.caret;
  activeIndex.value = 0;
  visible.value = false;
  emit("update:modelValue", result.text);
  emit("input", result.text);
  nextTick(() => {
    const el = textareaRef.value;
    el?.focus();
    el?.setSelectionRange(result.caret, result.caret);
  });
};

/** 键盘导航 */
const onKeydown = (event: KeyboardEvent) => {
  const items = suggestions.value;
  if (event.key === "ArrowDown") {
    if (!panelVisible.value) return;
    event.preventDefault();
    activeIndex.value = (activeIndex.value + 1) % items.length;
    return;
  }
  if (event.key === "ArrowUp") {
    if (!panelVisible.value) return;
    event.preventDefault();
    activeIndex.value = (activeIndex.value - 1 + items.length) % items.length;
    return;
  }
  if ((event.key === "Tab" || event.key === "Enter") && panelVisible.value) {
    event.preventDefault();
    applySuggestion(items[Math.min(activeIndex.value, items.length - 1)]);
    return;
  }
  if (event.key === "Escape" && panelVisible.value) {
    event.preventDefault();
    visible.value = false;
  }
};

/** 点击输入框/浮层之外时关闭候选 */
const onDocumentMouseDown = (event: MouseEvent) => {
  const target = event.target as Node | null;
  if (!target) return;
  if (rootRef.value?.contains(target) || panelRef.value?.contains(target)) return;
  visible.value = false;
};

/** 滚动/缩放时关闭候选，避免浮层与输入框错位 */
const closeOnViewportChange = () => {
  visible.value = false;
};

onMounted(() => {
  document.addEventListener("mousedown", onDocumentMouseDown);
  window.addEventListener("scroll", closeOnViewportChange, true);
  window.addEventListener("resize", closeOnViewportChange);
});

onBeforeUnmount(() => {
  document.removeEventListener("mousedown", onDocumentMouseDown);
  window.removeEventListener("scroll", closeOnViewportChange, true);
  window.removeEventListener("resize", closeOnViewportChange);
  window.clearTimeout(blurTimer);
});
</script>

<style lang="scss" scoped>
.expression-input {
  width: 100%;
}

.ei-editor {
  box-sizing: border-box;
  width: 100%;
  padding: 5px 11px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  outline: none;
  background: var(--el-fill-color-blank);
  color: var(--el-text-color-primary);
  font-family: Consolas, Menlo, monospace;
  font-size: 13px;
  line-height: 1.6;
  transition: border-color 0.2s;

  &:hover {
    border-color: var(--el-border-color-hover);
  }

  &:focus {
    border-color: var(--el-color-primary);
  }

  &:disabled {
    background: var(--el-disabled-bg-color);
    color: var(--el-disabled-text-color);
    cursor: not-allowed;
  }

  &::placeholder {
    font-family: inherit;
    color: var(--el-text-color-placeholder);
  }
}

.ei-panel {
  position: fixed;
  z-index: 3000;
  overflow: hidden;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  background: var(--el-bg-color-overlay);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.14);
}

.ei-list {
  max-height: 200px;
  overflow-y: auto;
}

.ei-item {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 5px 10px;
  cursor: pointer;

  &.active {
    background: var(--el-color-primary-light-9);
  }
}

.ei-item-value {
  flex: none;
  color: var(--el-text-color-primary);
  font-family: Consolas, Menlo, monospace;
  font-size: 13px;
}

.ei-item-label {
  flex: none;
  color: var(--el-text-color-regular);
  font-size: 12px;
}

.ei-item-group {
  flex: 1;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ei-foot {
  padding: 5px 10px;
  border-top: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.ei-foot-desc {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ei-message {
  margin-top: 4px;
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 1.5;
}
</style>
