<template>
  <div class="df-js-field">
    <button type="button" class="df-js-field__btn" :disabled="disabled" @click="open">
      <Icon icon="carbon:code" width="14" height="14" class="df-js-field__icon" />
      <span class="df-js-field__summary" :class="{ 'is-empty': !hasValue }">{{ summaryText }}</span>
      <span v-if="lineCount > 1" class="df-js-field__meta">{{ lineCount }} 行</span>
    </button>

    <JavaScriptEditorDialog
      v-model:visible="visible"
      :model-value="text"
      :context-vars="contextVars"
      :input-columns="inputColumns"
      :nest-depth="nestDepth"
      :disabled="disabled"
      @confirm="apply"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { Icon } from "@iconify/vue/offline";
import JavaScriptEditorDialog from "./JavaScriptEditorDialog.vue";
import type { ContextVarItem } from "../utils/contextVars";

/**
 * Java 脚本属性控件：面板内显示摘要，点击打开左侧参数清单、右侧代码编辑的大弹窗。
 * 左栏的可用参数（上游数据、上下文变量、平台能力、返回值）点击即插入到光标处。
 */
defineOptions({ name: "JavaScriptField" });

const props = withDefaults(
  defineProps<{
    /** 脚本内容 */
    modelValue?: string;
    /** 上下文变量清单（左栏分组展示） */
    contextVars?: ContextVarItem[];
    /** 上游输出列名（左栏取值写法） */
    inputColumns?: string[];
    /** 循环容器内部流程嵌套深度（根画布 0；>0 时左栏提示循环上下文变量） */
    nestDepth?: number;
    /** 只读 */
    disabled?: boolean;
  }>(),
  {
    modelValue: "",
    contextVars: () => [],
    inputColumns: () => [],
    nestDepth: 0,
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

const visible = ref(false);

const text = computed(() => (typeof props.modelValue === "string" ? props.modelValue : ""));

const hasValue = computed(() => text.value.trim().length > 0);

const lineCount = computed(() => (text.value ? text.value.split(/\r?\n/).length : 0));

/** 摘要：未编写提示，已编写显示行数 */
const summaryText = computed(() => (hasValue.value ? "编辑 Java 脚本" : "尚未编写，点击编写"));

const open = () => {
  if (props.disabled) return;
  visible.value = true;
};

const apply = (code: string) => {
  emit("update:modelValue", code);
};
</script>

<style scoped lang="scss">
.df-js-field {
  width: 100%;
  min-width: 0;
}

.df-js-field__btn {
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

.df-js-field__icon {
  flex: none;
  color: var(--el-text-color-secondary);
}

.df-js-field__summary {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;

  &.is-empty {
    color: var(--el-text-color-placeholder, #a8abb2);
  }
}

.df-js-field__meta {
  flex: none;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
