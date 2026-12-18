<template>
  <!-- icon 图标选择 -->
  <SelectIcon
    :icon-value="modelValue"
    :placeholder="config.placeholder"
    :platform="designerStore.designerPlatform"
    :icon-libraries="config.iconLibraries"
    @update:icon-value="emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "icon" 分支（模板 L186-191）
// 控件实例与单个 config 绑定：取值统一读 modelValue（等价原 componentProps[config.name]），
// 写值由原 onPropChange 收口改为 emit("update:modelValue")，由 AttributePanel 收口
import SelectIcon from "@/components/SelectIcon/index.vue";
import { useDesigner } from "../../hooks/useDesigner";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "IconPropEditor" });

defineProps<PropEditorProps>();

const designerStore = useDesigner();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();
</script>
