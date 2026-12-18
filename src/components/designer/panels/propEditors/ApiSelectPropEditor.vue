<template>
  <!-- api-select 接口选择器 -->
  <el-select
    :model-value="modelValue || ''"
    clearable
    filterable
    :placeholder="apiOptions.length ? '请选择接口' : '请先在接口管理中定义接口'"
    :disabled="!apiOptions.length"
    style="width: 100%"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-option v-for="api in apiOptions" :key="api.id" :label="api.name" :value="api.id">
      <span>{{ api.name }}</span>
      <span style="float: right; color: #909399; font-size: 12px">{{ api.id }}</span>
    </el-option>
  </el-select>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "api-select" 分支（模板 L271-285 + script L1144）
// 控件实例与单个 config 绑定：取值统一读 modelValue（等价原 componentProps[config.name]），
// 写值由原 onPropChange 收口改为 emit("update:modelValue")，由 AttributePanel 收口；
// 接口列表自取 designerStore.pageSchema.apis（等价原面板级 apiOptions computed），无需面板注入
import { computed } from "vue";
import { useDesigner } from "../../hooks/useDesigner";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "ApiSelectPropEditor" });

defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// 设计器上下文（api-select 的选项来自页面 schema 的接口列表）
const designerStore = useDesigner();

// 接口列表（用于 api-select 类型下拉）
const apiOptions = computed(() => designerStore.pageSchema.apis || []);
</script>
