<template>
  <!-- select 下拉选择 -->
  <el-select
    :model-value="modelValue"
    :placeholder="config.placeholder || '请选择'"
    :disabled="config.disabled"
    clearable
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-option v-for="opt in options" :key="opt.value" :label="opt.label" :value="opt.value" />
  </el-select>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "select" 分支（模板 L100-108）
// 控件实例与单个 config 绑定：取值统一读 modelValue（等价原 componentProps[config.name]），
// 写值由原 onPropChange 收口改为 emit("update:modelValue")，由 AttributePanel 收口；
// 选项走 utils resolveOptions（allProps + designerPlatform 过滤，等价原面板级函数）
import { computed } from "vue";
import { useDesigner } from "../../hooks/useDesigner";
import { resolveOptions } from "./utils/propUtils";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "SelectPropEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// 设计器上下文（选项按设计器平台过滤）
const designerStore = useDesigner();

/** 选项列表（resolveOptions 按设计器平台过滤，与面板级实现口径一致） */
const options = computed(() => resolveOptions(props.config, props.allProps, designerStore.designerPlatform));
</script>
