<template>
  <!-- year 年份选择 -->
  <el-date-picker
    :model-value="String(modelValue || new Date().getFullYear())"
    type="year"
    placeholder="选择年份"
    format="YYYY"
    value-format="YYYY"
    style="width: 100%"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "year" 分支（模板 L88-97）
// 控件实例与单个 config 绑定：取值沿用原式（modelValue 等价原 componentProps[config.name]，空值回退当前年份），
// 写值由原 onPropChange 收口改为 emit("update:modelValue")，由 AttributePanel 收口
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "YearPropEditor" });

defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();
</script>
