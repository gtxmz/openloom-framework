<template>
  <div class="df-code-field">
    <button type="button" class="df-code-field__btn" :disabled="disabled" @click="open">
      <Icon icon="carbon:code" width="14" height="14" class="df-code-field__icon" />
      <span class="df-code-field__summary" :class="{ 'is-empty': !hasValue }">{{ summaryText }}</span>
      <span v-if="lineCount > 1" class="df-code-field__meta">{{ lineCount }} 行</span>
    </button>

    <el-dialog
      v-model="visible"
      :title="title || '编辑内容'"
      width="min(1080px, 92vw)"
      append-to-body
      destroy-on-close
      :close-on-click-modal="false"
      class="df-code-dialog"
    >
      <MonacoEditor
        :model-value="draft"
        :language="language"
        :height="editorHeight"
        :disabled="disabled"
        :completion-provider="completionProvider"
        :diagnostics-provider="diagnosticsProvider"
        @update:model-value="draft = $event"
      />
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" @click="apply">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { Icon } from "@iconify/vue/offline";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import type { CompletionProviderConfig, DiagnosticsProviderConfig } from "@/components/MonacoEditor/index.vue";

/**
 * 代码类属性控件：面板内只显示首行摘要，点击弹出大尺寸弹窗编辑。
 * 适用于 sql/json/expr/condition/mapping 等需要宽编辑区与补全的字段；
 * 弹窗内为草稿，「确定」才写回，「取消」/关闭丢弃。
 */
defineOptions({ name: "CodeFieldButton" });

const props = withDefaults(
  defineProps<{
    /** 字段值（文本） */
    modelValue?: string;
    /** 编辑器语言（sql/json/plaintext 等） */
    language?: string;
    /** 弹窗标题 */
    title?: string;
    /** 空值时的摘要占位文案 */
    placeholder?: string;
    /** 只读 */
    disabled?: boolean;
    /** SQL 补全提供者 */
    completionProvider?: CompletionProviderConfig;
    /** SQL 诊断提供者 */
    diagnosticsProvider?: DiagnosticsProviderConfig;
  }>(),
  {
    modelValue: "",
    language: "plaintext",
    title: "",
    placeholder: "点击编辑",
    disabled: false,
    completionProvider: undefined,
    diagnosticsProvider: undefined
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

const visible = ref(false);
const draft = ref("");
const editorHeight = ref(480);

const text = computed(() => {
  const value = props.modelValue;
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
});

const hasValue = computed(() => text.value.trim().length > 0);

const lineCount = computed(() => (text.value ? text.value.split(/\r?\n/).length : 0));

/** 摘要：取首个非空行 */
const summaryText = computed(() => {
  const first = text.value.split(/\r?\n/).find(line => line.trim());
  return first ? first.trim() : props.placeholder;
});

const open = () => {
  if (props.disabled) return;
  draft.value = text.value;
  editorHeight.value = Math.min(520, Math.max(260, window.innerHeight - 300));
  visible.value = true;
};

const apply = () => {
  emit("update:modelValue", draft.value);
  visible.value = false;
};
</script>

<style scoped lang="scss">
.df-code-field {
  width: 100%;
  min-width: 0;
}

.df-code-field__btn {
  display: flex;
  gap: 6px;
  align-items: center;
  width: 100%;
  height: 32px;
  padding: 0 10px;
  overflow: hidden;
  font-size: 12px;
  color: var(--el-text-color-regular);
  text-align: left;
  cursor: pointer;
  background: var(--el-fill-color-lighter, #fafafa);
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-radius: 6px;
  transition: border-color 0.15s;

  &:hover:not(:disabled) {
    border-color: var(--el-color-primary, #409eff);
  }

  &:disabled {
    color: var(--el-text-color-placeholder, #a8abb2);
    cursor: not-allowed;
    background: var(--el-fill-color-light, #f5f7fa);
  }
}

.df-code-field__icon {
  flex: none;
  color: var(--el-text-color-secondary);
}

.df-code-field__summary {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  font-family: Consolas, Monaco, monospace;
  white-space: nowrap;
  text-overflow: ellipsis;

  &.is-empty {
    color: var(--el-text-color-placeholder, #a8abb2);
    font-family: inherit;
  }
}

.df-code-field__meta {
  flex: none;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
