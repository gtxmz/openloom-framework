<template>
  <!-- slider 滑块 -->
  <el-slider
    :model-value="modelValue"
    :min="resolveNumber(config.min, allProps) ?? 0"
    :max="resolveNumber(config.max, allProps) ?? 100"
    :step="config.step ?? 1"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "slider" 分支（模板 L126-133）
// 控件实例与单个 config 绑定：取值统一读 modelValue（等价原 componentProps[config.name]），
// 写值由原 onPropChange 收口改为 emit("update:modelValue")，由 AttributePanel 收口；
// min/max 走 utils resolveNumber（第二参 allProps 等价原 componentProps，缺省回退 0/100 同原式）
import { resolveNumber } from "./utils/propUtils";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "SliderPropEditor" });

defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();
</script>
