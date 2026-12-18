<template>
  <!-- biz-model-select 数据模型选择器（随业务联动） -->
  <el-select
    :model-value="modelValue || ''"
    clearable
    filterable
    :placeholder="allProps.businessId ? '请选择数据模型' : '请先选择业务'"
    :disabled="!allProps.businessId"
    style="width: 100%"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-option v-for="item in bizModelOptions" :key="item.value" :label="item.label" :value="item.value" />
  </el-select>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "biz-model-select" 分支（模板 L319-331 + script L1333、L1336、L1364-1378）
// 控件实例与单个 config 绑定：取值读 modelValue（等价原 componentProps[config.name]），写值由原 onPropChange 收口改为 emit("update:modelValue")；
// 业务联动条件（选中 bizTable 且有 businessId）与清空时序照抄原面板 watch；
// 选项加载收敛到 bizSelectShared 共享缓存模块（同业务并发去重、再次进入不再重复请求）
import { ref, computed, watch } from "vue";
import { useDesigner } from "../../hooks/useDesigner";
import { loadBizModelOptions } from "./bizSelectShared";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "BizModelSelectPropEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// 设计器上下文（业务联动加载需判定选中组件类型）
const designerStore = useDesigner();

const isBizTableSelected = computed(() => designerStore.selectedComponent?.type === "bizTable");

// 数据模型列表（随选中组件的 businessId 联动加载）
const bizModelOptions = ref<Array<{ label: string; value: string }>>([]);

watch(
  () => [isBizTableSelected.value, props.allProps.businessId] as const,
  async ([selected, businessId]) => {
    bizModelOptions.value = [];
    if (!selected || !businessId) return;
    bizModelOptions.value = await loadBizModelOptions(businessId);
  },
  { immediate: true }
);
</script>
