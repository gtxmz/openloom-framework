<template>
  <Teleport to="body">
    <div v-if="visible" ref="rootRef" class="formula-editor" :style="panelStyle">
      <div class="fe-input-row">
        <span class="fe-fx">fx</span>
        <input
          ref="inputRef"
          v-model="text"
          class="fe-input"
          spellcheck="false"
          placeholder="输入 = 开始，如 =(SUM(items.amount)+amount)*1.13"
          @input="onInput"
          @keydown="onKeydown"
          @keyup="syncCaret"
          @click="syncCaret"
          @focus="syncCaret"
        />
        <span v-if="targetLabel" class="fe-target">{{ targetLabel }}</span>
      </div>
      <!-- 候选列表：表达式任意位置可出函数名 / 字段路径 / 单元格地址候选 -->
      <div v-if="suggestions.length" class="fe-suggest">
        <div
          v-for="(item, index) in suggestions"
          :key="item.kind + item.value"
          class="fe-suggest-item"
          :class="{ active: index === activeIndex }"
          @mousedown.prevent="applySuggestion(item)"
          @mouseenter="activeIndex = index"
        >
          <span class="fe-suggest-main">{{ item.value }}</span>
          <span class="fe-suggest-sub">{{ item.label }}</span>
          <span v-if="item.description" class="fe-suggest-desc">{{ item.description }}</span>
        </div>
      </div>
      <!-- 公式说明：签名 / 用途 / 参数说明（高亮当前参数）/ 示例 -->
      <div v-if="doc" class="fe-doc">
        <div class="fe-doc-head">
          <code class="fe-doc-sign">{{ signature }}</code>
          <span class="fe-doc-name">{{ doc.def.label }}</span>
        </div>
        <div class="fe-doc-desc">{{ doc.def.description }}</div>
        <ul v-if="doc.def.params.length" class="fe-doc-params">
          <li
            v-for="(param, index) in doc.def.params"
            :key="index"
            :class="{ active: index === doc.activeParam }"
          >
            <span class="fe-param-index">{{ index + 1 }}</span>
            <span class="fe-param-name">{{ param.name }}</span>
            <span v-if="param.optional" class="fe-param-optional">可选</span>
            <span class="fe-param-desc">{{ param.desc }}</span>
            <span v-if="param.example" class="fe-param-example">例：{{ param.example }}</span>
          </li>
        </ul>
        <div v-else class="fe-doc-empty">该函数无需参数。</div>
        <div v-if="doc.def.example" class="fe-doc-example">示例：<code>{{ doc.def.example }}</code></div>
      </div>
      <div v-else-if="state.segment === 'argument' && !state.definition" class="fe-doc">
        <div class="fe-doc-desc">函数「{{ state.functionName }}」未注册，请从候选列表选择已注册函数。</div>
      </div>
      <div class="fe-footer">
        <span class="fe-validate" :class="{ error: !validation.ok }">{{ validation.ok ? "语法正确" : validation.message }}</span>
        <div class="fe-actions">
          <el-button size="small" @click="cancel">取消</el-button>
          <el-button size="small" type="primary" :disabled="!validation.ok" @click="submit">写入单元格</el-button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script lang="ts" setup>
/**
 * 打印模板公式输入器
 * <p>输入 "=" 即进入表达式模式：任意位置（引号外）都可从候选列表选择函数、字段或单元格地址；
 * 选择函数自动补「()」并进入参数提示。上下键切换候选、Tab 补全、Enter 写入（表达式未完成时回车补全）、
 * Esc 关闭、点击浮层外部关闭。校验走 formula.ts 的完整语法校验，不通过禁止写入；
 * 说明面板的数据全部来自公式注册表（内置与业务注册同构），业务新增公式无需改动本组件。</p>
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import {
  getPrintFormula,
  getPrintFormulaSignature,
  validatePrintFormula,
  type PrintFormulaDefinition
} from "./formula";
import {
  applyFormulaSuggestion,
  buildFormulaSuggestions,
  parseFormulaInput,
  resolveFormulaDefinition,
  type FormulaFieldOption,
  type FormulaSuggestion
} from "./formulaInput";

defineOptions({ name: "PrintFormulaEditor" });

const props = withDefaults(
  defineProps<{
    /** 是否显示浮层 */
    visible: boolean;
    /** 初始公式文本（缺省 "="） */
    initialText?: string;
    /** 字段候选全集（明细 + 主表） */
    fields: FormulaFieldOption[];
    /** 锚点：目标单元格在视口中的矩形；缺省居中显示 */
    anchor?: { left: number; top: number; width: number; height: number };
    /** 目标位置提示，如「写入 B3」 */
    targetLabel?: string;
  }>(),
  { initialText: "=" }
);

const emit = defineEmits<{
  /** 取消（不写入） */
  (e: "cancel"): void;
  /** 提交合法公式文本 */
  (e: "submit", text: string): void;
}>();

const rootRef = ref<HTMLElement>();
const inputRef = ref<HTMLInputElement>();
const text = ref("=");
const caret = ref(1);
const activeIndex = ref(0);

/** 打开时重置文本与光标，并聚焦输入框 */
watch(
  () => props.visible,
  visible => {
    if (!visible) return;
    const initial = String(props.initialText ?? "").trim();
    text.value = initial.startsWith("=") ? initial : `=${initial}`;
    caret.value = text.value.length;
    activeIndex.value = 0;
    nextTick(() => {
      inputRef.value?.focus();
      inputRef.value?.setSelectionRange(caret.value, caret.value);
    });
  },
  { immediate: true }
);

/** 当前输入段解析（光标位置驱动） */
const state = computed(() => parseFormulaInput(text.value, caret.value));

/** 候选列表 */
const suggestions = computed(() => (props.visible ? buildFormulaSuggestions(state.value, props.fields) : []));

/** 语法与必填参数校验 */
const validation = computed(() => validatePrintFormula(text.value));

/** 说明面板数据：优先当前参数段函数，其次函数名段高亮候选，最后已完成的调用 */
const doc = computed<{ def: PrintFormulaDefinition; activeParam: number } | undefined>(() => {
  const current = state.value;
  if (current.segment === "argument" && current.definition) {
    return { def: current.definition, activeParam: current.argIndex };
  }
  if (current.segment === "function" && current.token.trim()) {
    const item = suggestions.value[activeIndex.value];
    const def = item && item.kind === "function" ? getPrintFormula(item.value) : undefined;
    return def ? { def, activeParam: -1 } : undefined;
  }
  const def = resolveFormulaDefinition(text.value);
  return def ? { def, activeParam: -1 } : undefined;
});

/** 函数签名 */
const signature = computed(() => (doc.value ? getPrintFormulaSignature(doc.value.def) : ""));

/** 浮层定位：优先贴目标单元格下方，越界时向内收；无锚点则视口居中 */
const panelStyle = computed(() => {
  const width = Math.max(props.anchor?.width ?? 0, 480);
  const viewportWidth = typeof window === "undefined" ? 1280 : window.innerWidth;
  const viewportHeight = typeof window === "undefined" ? 800 : window.innerHeight;
  if (!props.anchor) {
    return { left: `${Math.max(12, (viewportWidth - width) / 2)}px`, top: "96px", width: `${width}px` };
  }
  const maxLeft = Math.max(12, viewportWidth - width - 12);
  const left = Math.min(Math.max(12, props.anchor.left), maxLeft);
  const preferredTop = props.anchor.top + props.anchor.height + 6;
  const top = Math.min(Math.max(12, preferredTop), Math.max(12, viewportHeight - 440));
  return { left: `${left}px`, top: `${top}px`, width: `${width}px` };
});

/** 同步光标位置 */
const syncCaret = () => {
  const el = inputRef.value;
  if (!el) return;
  caret.value = el.selectionStart ?? text.value.length;
};

/** 输入变化：更新光标并重置高亮项 */
const onInput = (event: Event) => {
  const el = event.target as HTMLInputElement;
  caret.value = el.selectionStart ?? text.value.length;
  activeIndex.value = 0;
};

/** 应用候选并回写光标 */
const applySuggestion = (item: FormulaSuggestion) => {
  const result = applyFormulaSuggestion(text.value, state.value, item);
  text.value = result.text;
  caret.value = result.caret;
  activeIndex.value = 0;
  nextTick(() => {
    inputRef.value?.focus();
    inputRef.value?.setSelectionRange(result.caret, result.caret);
  });
};

/** 提交：校验不通过时提示且不写入 */
const submit = () => {
  if (!validation.value.ok) {
    ElMessage.warning(validation.value.message);
    return;
  }
  emit("submit", text.value.trim());
};

/** 取消 */
const cancel = () => emit("cancel");

/**
 * 点击浮层外部关闭（浮层 Teleport 到 body，用根节点 contains 判断）
 * <p>捕获阶段监听，避免被内部控件的 stopPropagation 吞掉；未显示时不做处理。</p>
 * @param event 鼠标按下事件
 */
const onDocumentMousedown = (event: MouseEvent) => {
  if (!props.visible) return;
  const root = rootRef.value;
  const target = event.target as Node | null;
  if (root && target && root.contains(target)) return;
  cancel();
};

onMounted(() => document.addEventListener("mousedown", onDocumentMousedown, true));
onBeforeUnmount(() => document.removeEventListener("mousedown", onDocumentMousedown, true));

/** 键盘：上下切换候选，Tab 补全，Enter 补全（表达式未写完时）或写入，Esc 关闭 */
const onKeydown = (event: KeyboardEvent) => {
  const items = suggestions.value;
  if (event.key === "ArrowDown") {
    event.preventDefault();
    if (items.length) activeIndex.value = (activeIndex.value + 1) % items.length;
    return;
  }
  if (event.key === "ArrowUp") {
    event.preventDefault();
    if (items.length) activeIndex.value = (activeIndex.value - 1 + items.length) % items.length;
    return;
  }
  if (event.key === "Tab") {
    if (items.length) {
      event.preventDefault();
      applySuggestion(items[activeIndex.value]);
    }
    return;
  }
  if (event.key === "Enter") {
    event.preventDefault();
    // 表达式已写完（校验通过）回车写入；仍有待替换 token 时回车补全候选
    if (!validation.value.ok && items.length && state.value.token.trim()) {
      applySuggestion(items[Math.min(activeIndex.value, items.length - 1)]);
      return;
    }
    submit();
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    cancel();
  }
};
</script>

<style lang="scss" scoped>
.formula-editor {
  position: fixed;
  z-index: 3000;
  overflow: hidden;
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  background: var(--el-bg-color-overlay);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.14);
}

.fe-input-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.fe-fx {
  flex: none;
  font-family: Georgia, "Times New Roman", serif;
  font-style: italic;
  font-weight: 600;
  color: var(--el-color-primary);
}

.fe-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--el-text-color-primary);
  font-family: Consolas, Menlo, monospace;
  font-size: 13px;
  line-height: 22px;
}

.fe-target {
  flex: none;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.fe-suggest {
  max-height: 208px;
  overflow-y: auto;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.fe-suggest-item {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 6px 12px;
  cursor: pointer;
}

.fe-suggest-item.active {
  background: var(--el-color-primary-light-9);
}

.fe-suggest-main {
  flex: none;
  color: var(--el-text-color-primary);
  font-family: Consolas, Menlo, monospace;
  font-size: 13px;
}

.fe-suggest-sub {
  flex: none;
  color: var(--el-text-color-regular);
  font-size: 12px;
}

.fe-suggest-desc {
  flex: 1;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fe-doc {
  padding: 10px 12px;
  background: var(--el-fill-color-lighter);
  font-size: 12px;
  line-height: 1.7;
}

.fe-doc-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.fe-doc-sign {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-family: Consolas, Menlo, monospace;
  font-size: 12px;
}

.fe-doc-name {
  color: var(--el-text-color-regular);
  font-weight: 600;
}

.fe-doc-desc {
  margin-top: 6px;
  color: var(--el-text-color-regular);
}

.fe-doc-params {
  margin: 6px 0 0;
  padding: 0;
  list-style: none;
}

.fe-doc-params li {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin-top: 2px;
  padding: 2px 6px;
  border-radius: 4px;
  color: var(--el-text-color-secondary);
}

.fe-doc-params li.active {
  background: var(--el-color-primary-light-9);
  color: var(--el-text-color-regular);
}

.fe-param-index {
  flex: none;
  width: 16px;
  height: 16px;
  border-radius: 8px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-size: 11px;
  line-height: 16px;
  text-align: center;
  align-self: center;
}

.fe-param-name {
  color: var(--el-text-color-regular);
  font-weight: 600;
}

.fe-param-optional {
  padding: 0 4px;
  border: 1px solid var(--el-border-color);
  border-radius: 3px;
  font-size: 11px;
  color: var(--el-text-color-placeholder);
}

.fe-param-example {
  color: var(--el-text-color-placeholder);
  font-family: Consolas, Menlo, monospace;
}

.fe-doc-empty {
  margin-top: 6px;
  color: var(--el-text-color-secondary);
}

.fe-doc-example {
  margin-top: 6px;
  color: var(--el-text-color-secondary);
}

.fe-doc-example code {
  color: var(--el-color-primary);
  font-family: Consolas, Menlo, monospace;
}

.fe-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.fe-validate {
  overflow: hidden;
  color: var(--el-color-success);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fe-validate.error {
  color: var(--el-color-danger);
}

.fe-actions {
  flex: none;
  display: flex;
  gap: 8px;
}
</style>
