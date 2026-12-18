<template>
  <!-- biz-workflow-select 工作流选择器（随业务联动，可空=不发起流程；占位文案按 propConfig.placeholder 优先） -->
  <el-select
    :model-value="modelValue || ''"
    clearable
    filterable
    :placeholder="allProps.businessId ? config.placeholder || '绑定后新增时自动发起流程，留空则不发起' : '请先选择业务'"
    :disabled="!allProps.businessId"
    style="width: 100%"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-option v-for="item in bizWorkflowOptions" :key="item.value" :label="item.label" :value="item.value" />
  </el-select>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "biz-workflow-select" 分支（模板 L333-345 + script L1334、L1336、L1364-1378）
// 控件实例与单个 config 绑定：取值读 modelValue（等价原 componentProps[config.name]），写值由原 onPropChange 收口改为 emit("update:modelValue")；
// 业务联动条件（选中 bizTable 且有 businessId）与清空时序照抄原面板 watch；
// 选项加载收敛到 bizSelectShared 共享缓存模块（bizTable 下同一业务的两个工作流选择器并发只发一次请求、再次进入不再重复请求）
import { ref, computed, watch } from "vue";
import { useDesigner } from "../../hooks/useDesigner";
import { loadBizWorkflowOptions } from "./bizSelectShared";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "BizWorkflowSelectPropEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// 设计器上下文（业务联动加载需判定选中组件类型）
const designerStore = useDesigner();

const isBizTableSelected = computed(() => designerStore.selectedComponent?.type === "bizTable");

// 工作流列表（随选中组件的 businessId 联动加载）
const bizWorkflowOptions = ref<Array<{ label: string; value: string }>>([]);

watch(
  () => [isBizTableSelected.value, props.allProps.businessId] as const,
  async ([selected, businessId]) => {
    bizWorkflowOptions.value = [];
    if (!selected || !businessId) return;
    bizWorkflowOptions.value = await loadBizWorkflowOptions(businessId);
  },
  { immediate: true }
);
</script>
