<template>
  <div class="df-rich-field">
    <button type="button" class="df-rich-field__btn" :disabled="disabled" @click="open">
      <Icon icon="carbon:edit" width="14" height="14" class="df-rich-field__icon" />
      <span class="df-rich-field__summary" :class="{ 'is-empty': !textLength }">{{ summaryText }}</span>
      <span v-if="textLength" class="df-rich-field__meta">{{ textLength }} 字</span>
    </button>

    <el-dialog
      v-model="visible"
      :title="title || '编辑内容'"
      width="min(960px, 92vw)"
      append-to-body
      destroy-on-close
      :close-on-click-modal="false"
      class="df-rich-dialog"
    >
      <RichTextEditor v-model="draft" height="420px" :enable-image-upload="false" :disabled="disabled" />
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
import RichTextEditor from "@/components/RichTextEditor/index.vue";

/**
 * 富文本属性控件：属性面板过窄，内联富文本编辑器没有可输入区，
 * 因此面板内只显示文字摘要，点击弹出大尺寸弹窗编辑（仅文字与格式，不启用图片上传）。
 * 弹窗内为草稿，「确定」才写回，「取消」/关闭丢弃。
 */
defineOptions({ name: "RichTextField" });

const props = withDefaults(
  defineProps<{
    /** 富文本 HTML 内容 */
    modelValue?: string;
    /** 弹窗标题 */
    title?: string;
    /** 空值时的摘要占位文案 */
    placeholder?: string;
    /** 只读 */
    disabled?: boolean;
  }>(),
  {
    modelValue: "",
    title: "",
    placeholder: "内容为空，点击编辑",
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

const visible = ref(false);
const draft = ref("");

/** 去标签后的可见文字，用于摘要与字数 */
const plainText = computed(() =>
  String(props.modelValue ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
);

const textLength = computed(() => plainText.value.length);

const summaryText = computed(() => {
  const text = plainText.value;
  if (!text) return props.placeholder;
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
});

const open = () => {
  if (props.disabled) return;
  draft.value = typeof props.modelValue === "string" ? props.modelValue : "";
  visible.value = true;
};

const apply = () => {
  emit("update:modelValue", draft.value);
  visible.value = false;
};
</script>

<style scoped lang="scss">
.df-rich-field {
  width: 100%;
  min-width: 0;
}

.df-rich-field__btn {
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

.df-rich-field__icon {
  flex: none;
  color: var(--el-text-color-secondary);
}

.df-rich-field__summary {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;

  &.is-empty {
    color: var(--el-text-color-placeholder, #a8abb2);
  }
}

.df-rich-field__meta {
  flex: none;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
