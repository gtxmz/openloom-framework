<template>
  <div class="create-form-title-wrapper">
    <div class="title-preview">
      <span class="title-preview-text" :class="{ 'title-preview-text--default': !hasValue }">{{ preview }}</span>
    </div>
    <el-button type="primary" size="small" @click="dialogVisible = true">
      <el-icon><Edit /></el-icon>
      编辑标题
    </el-button>
    <el-button v-if="hasValue" size="small" type="danger" plain @click="emit('update:modelValue', '')">
      清除
    </el-button>

    <CreateFormTitleDialog
      v-model:visible="dialogVisible"
      :initial-template="template"
      :title="config.label"
      @confirm="onConfirm"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { Edit } from "@element-plus/icons-vue";
import CreateFormTitleDialog from "../CreateFormTitleDialog.vue";
import { createFormTitleSegmentsToSample, parseCreateFormTitle } from "./utils/createFormTitleSegments";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "BizCreateFormTitlePropEditor" });

const props = defineProps<PropEditorProps>();
const emit = defineEmits<{ "update:modelValue": [value: any] }>();

const dialogVisible = ref(false);

const template = computed(() => String(props.modelValue ?? ""));
const hasValue = computed(() => !!template.value.trim());
const preview = computed(() =>
  hasValue.value
    ? createFormTitleSegmentsToSample(parseCreateFormTitle(template.value))
    : "新增业务数据（默认）"
);

/** 对话框确定后写回序列化模板（空模板即回落默认标题） */
const onConfirm = (value: string) => emit("update:modelValue", value);
</script>

<style scoped lang="scss">
.create-form-title-wrapper {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: flex-start;

  .title-preview {
    width: 100%;
    background: #f5f7fa;
    border: 1px solid #ebeef5;
    border-radius: 4px;
    padding: 6px 8px;

    .title-preview-text {
      display: -webkit-box;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      word-break: break-all;
      font-size: 12px;
      color: #606266;
      line-height: 1.4;

      &--default {
        color: var(--el-text-color-placeholder);
      }
    }
  }
}
</style>
