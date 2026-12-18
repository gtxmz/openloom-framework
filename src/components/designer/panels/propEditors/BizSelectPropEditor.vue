<template>
  <!-- biz-select 业务选择器（先选模块缩小范围，再选业务；模块仅过滤不落 schema） -->
  <el-select
    v-model="bizSelectModuleId"
    filterable
    clearable
    placeholder="全部模块"
    style="width: 100%; margin-bottom: 8px"
  >
    <el-option v-for="item in bizModuleList" :key="item.id" :label="item.name" :value="item.id">
      {{ item.name }}
      <el-tag v-if="item.system" type="warning" size="small" style="margin-left: 6px">系统</el-tag>
    </el-option>
  </el-select>
  <el-select
    :model-value="modelValue || ''"
    clearable
    filterable
    placeholder="请选择业务"
    :loading="businessLoading"
    style="width: 100%"
    @update:model-value="onBizSelectChange"
  >
    <el-option v-for="item in filteredBusinessOptions" :key="item.value" :label="item.label" :value="item.value" />
  </el-select>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "biz-select" 分支（模板 L288-317 + script L1308-1351、1354-1362、1381-1391）
// 控件实例与单个 config 绑定：自身值（businessId）写回由原 onPropChange 收口改为 emit("update:modelValue")；
// onBizSelectChange 的级联清空保留 designerStore.updateComponentProps 直写（原为逐属性写回，此处按原条件逐条判定后合并为一次批量写回），
// 并沿用面板直写处的选中组件快照守卫；
// 业务列表/模块列表数据收敛到 bizSelectShared 共享缓存模块（同 key 并发去重、再次进入不再重复请求；挂载时同步回填缓存维持列表常驻）
import { ref, watch, onMounted } from "vue";
import { useDesigner } from "../../hooks/useDesigner";
import { loadBizSelectInitData, loadBusinessList, getCachedBusinessList, getCachedModuleList } from "./bizSelectShared";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "BizSelectPropEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// 设计器上下文（级联清空需直写选中组件的其它属性）
const designerStore = useDesigner();

// 业务列表（面板挂载时全量加载，一次即可）+ 模块列表（biz-select 两级选择：先模块后业务，模块仅本地筛选不落 schema）
// 挂载时先同步回填共享缓存（实例重建/组件切换时列表立即就绪，等价原面板级列表常驻；空窗场景与首次加载一致）
const allBusinesses = ref<Business[]>(getCachedBusinessList() ?? []);
const businessLoading = ref(false);
const bizModuleList = ref<BizModule[]>(getCachedModuleList() ?? []);
const bizSelectModuleId = ref<string>("");

/** 模块过滤后的业务选项；当前已选业务不在过滤结果时附加显示，避免选择器把已选值回显成原始 ID */
const filteredBusinessOptions = ref<Array<{ label: string; value: string }>>([]);

watch(bizSelectModuleId, async moduleId => {
  if (!moduleId) {
    filteredBusinessOptions.value = allBusinesses.value.map(b => ({ label: b.name, value: b.id }));
    return;
  }
  const businesses = await loadBusinessList(moduleId);
  const options = businesses.map(b => ({ label: b.name, value: b.id }));
  const current = props.allProps.businessId;
  if (current && !options.some(o => o.value === current)) {
    const known = allBusinesses.value.find(b => b.id === current);
    if (known) options.push({ label: known.name, value: known.id });
  }
  filteredBusinessOptions.value = options;
});

onMounted(async () => {
  businessLoading.value = true;
  try {
    const { allBusinesses: bizList, moduleList } = await loadBizSelectInitData();
    allBusinesses.value = bizList;
    bizModuleList.value = moduleList;
    // 模块反显已触发模块筛选时保留筛选结果（缓存回填后列表常驻；等价原面板列表已加载时 onMounted 不再重复赋值的时序）
    if (!bizSelectModuleId.value) {
      filteredBusinessOptions.value = allBusinesses.value.map(b => ({ label: b.name, value: b.id }));
    }
  } finally {
    businessLoading.value = false;
  }
});

// 已选业务变化时反显所属模块，辅助快速定位（查不到则保留当前模块筛选）
watch(
  () => props.allProps.businessId,
  businessId => {
    if (!businessId) return;
    const biz = allBusinesses.value.find(b => b.id === businessId);
    if (biz) bizSelectModuleId.value = biz.moduleId;
  },
  { immediate: true }
);

/** 业务选择变化：同时清空随业务联动的模型/工作流属性，避免残留旧业务下的配置 */
function onBizSelectChange(value: string) {
  emit("update:modelValue", value);
  // 记录选中组件，防止写回链路中切换组件后误写（与原面板直写处的快照守卫口径一致）
  const componentId = designerStore.selectedComponentId;
  if (!componentId) return;
  const patches: Record<string, any> = {};
  if (props.allProps.modelId) patches.modelId = "";
  if (props.allProps.workflowId) patches.workflowId = "";
  // 列/查询字段/卡片字段引用旧业务模型字段，重置为未初始化以便新业务元数据到达后重新填充
  if (props.allProps.columns !== undefined) patches.columns = undefined;
  if (props.allProps.searchFields !== undefined) patches.searchFields = undefined;
  if (props.allProps.fields !== undefined) patches.fields = [];
  // 详情视图引用旧业务的视图编码，重置为未初始化
  if (props.allProps.detailView !== undefined) patches.detailView = undefined;
  if (Object.keys(patches).length) {
    designerStore.updateComponentProps(componentId, patches);
  }
}
</script>
