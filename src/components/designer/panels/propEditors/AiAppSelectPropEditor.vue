<template>
  <!-- ai-app-select 已发布 AI 应用选择器 -->
  <el-select
    :model-value="modelValue || ''"
    clearable
    filterable
    :loading="loading"
    :placeholder="options.length ? '请选择已发布应用' : '暂无已发布应用，请先在 AI 应用管理中发布'"
    :disabled="!options.length"
    style="width: 100%"
    @update:model-value="emit('update:modelValue', $event)"
    @visible-change="onVisibleChange"
  >
    <el-option v-for="item in options" :key="item.value" :label="item.label" :value="item.value" />
  </el-select>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { aiAppApi } from "@/api/modules/system/ai";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "AiAppSelectPropEditor" });

defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

const options = ref<LabelValue[]>([]);
const loading = ref(false);

/** 加载已发布应用下拉列表 */
async function loadOptions(): Promise<void> {
  loading.value = true;
  try {
    const { data } = await aiAppApi().getPublishedList();
    options.value = data || [];
  } finally {
    loading.value = false;
  }
}

// 下拉展开时刷新：发布新应用后无需重开设计器面板即可选到
function onVisibleChange(visible: boolean): void {
  if (visible) loadOptions();
}

onMounted(loadOptions);
</script>
