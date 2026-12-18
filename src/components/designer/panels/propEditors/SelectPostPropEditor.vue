<template>
  <!-- selectPost 岗位选择器 -->
  <SelectPost
    v-if="deferredReady"
    :model-value="modelValue"
    :multiple="config.selectMultiple ?? false"
    :placeholder="config.placeholder || '请选择岗位'"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "selectPost" 分支（模板 L385-392）
// 控件实例与单个 config 绑定：取值统一读 modelValue（等价原 componentProps[config.name]），
// 写值由原 onPropChange 收口改为 emit("update:modelValue")，由 AttributePanel 收口；
// 岗位树数据由 SelectPost 组件内部自行加载（postApi.getSimpleTree），与 selectDept 数据源不同，无需共享缓存；
// 原面板级 deferredReady 延迟挂载语义移入控件内部（等价原面板 L1146-1155 的 watch selectedComponent.id + immediate + setTimeout 0）：
// 面板 v-for key 含 selectedComponent.id，切换选中组件时本实例重建并重新 defer 一帧（已知可接受差异）
import { ref, onMounted } from "vue";
import SelectPost from "@/components/SelectPost/index.vue";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "SelectPostPropEditor" });

defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// 延迟渲染重型组件（SelectDept/SelectPost），避免属性面板卡顿
const deferredReady = ref(false);
onMounted(() => {
  setTimeout(() => (deferredReady.value = true), 0);
});
</script>
