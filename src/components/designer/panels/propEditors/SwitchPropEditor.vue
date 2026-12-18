<template>
  <!-- switch 开关 -->
  <el-switch :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)" />
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "switch" 分支（模板 L111-115）
// hidden 特殊约束：原实现对本控件取值走 getPropValue(config.name)（hidden 存于 schema 根而非 props 内）、写值走 onPropChange → designerStore.setHidden；本控件按统一契约简化——取值 modelValue、写值 emit，hidden 属性的 modelValue 构造与写回承接由 AttributePanel 侧特殊处理，控件无需感知
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "SwitchPropEditor" });

defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();
</script>
