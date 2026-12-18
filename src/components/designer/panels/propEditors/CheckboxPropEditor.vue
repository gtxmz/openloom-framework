<template>
  <!-- checkbox 多选按钮组 -->
  <el-checkbox-group :model-value="modelValue || []" @update:model-value="emit('update:modelValue', $event)">
    <el-checkbox
      v-for="opt in options"
      :key="opt.value"
      :label="opt.label"
      :value="opt.value"
      :disabled="disabledOptionValues.includes(opt.value)"
    />
  </el-checkbox-group>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "checkbox" 分支（模板 L147-159）
// 控件实例与单个 config 绑定：取值统一读 modelValue（等价原 componentProps[config.name]），
// 写值由原 onPropChange 收口改为 emit("update:modelValue")，由 AttributePanel 收口
import { computed } from "vue";
import { useDesigner } from "../../hooks/useDesigner";
import { resolveOptions } from "./utils/propUtils";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "CheckboxPropEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// 设计器上下文（选项按设计器平台过滤）
const designerStore = useDesigner();

/** 选项列表（resolveOptions 按设计器平台过滤，与面板级 resolveOptions 口径一致） */
const options = computed(() => resolveOptions(props.config, props.allProps, designerStore.designerPlatform));

/** 被禁用的选项值集合（原面板级 computed disabledOptionValues 的控件内等价承接；已选值剔除联动仍由面板负责） */
const disabledOptionValues = computed(() => options.value.filter(o => o.disabled).map(o => o.value));
</script>
