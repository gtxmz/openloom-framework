<template>
  <!-- color 颜色选择 -->
  <el-color-picker
    show-alpha
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "color" 分支（模板 L118-123）
// 控件实例与单个 config 绑定：取值统一读 modelValue（等价原 componentProps[config.name]），
// 写值由原 onPropChange 收口改为 emit("update:modelValue")，由 AttributePanel 收口
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "ColorPropEditor" });

defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();
</script>
