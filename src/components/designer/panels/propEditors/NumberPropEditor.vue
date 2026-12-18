<template>
  <!-- number 数字输入 -->
  <el-input-number
    :model-value="modelValue"
    :min="resolveNumber(config.min, allProps)"
    :max="resolveNumber(config.max, allProps)"
    :step="config.step ?? 1"
    :placeholder="config.placeholder"
    controls-position="right"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "number" 分支（模板 L76-85）
// 控件实例与单个 config 绑定：取值统一读 modelValue（等价原 componentProps[config.name]），
// 写值由原 onPropChange 收口改为 emit("update:modelValue")，由 AttributePanel 收口；
// min/max 走 utils resolveNumber（第二参 allProps 等价原 componentProps，支持函数形态）
import { resolveNumber } from "./utils/propUtils";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "NumberPropEditor" });

defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();
</script>
