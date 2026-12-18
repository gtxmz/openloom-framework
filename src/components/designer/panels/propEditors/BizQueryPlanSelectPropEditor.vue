<template>
  <!-- biz-query-plan-select 查询方案选择器（业务列表/远程选择器共用，按模型联动加载方案） -->
  <div class="query-plan-select">
    <!-- 绑定业务的组件主模型由业务决定，不提供模型下拉，避免误配到子表模型 -->
    <el-select
      v-if="!autoModel"
      :model-value="selectedModelId"
      filterable
      clearable
      placeholder="请选择数据模型"
      :style="{ width: '100%' }"
      @change="onModelChange"
    >
      <el-option v-for="model in modelOptions" :key="model.value" :label="model.label" :value="model.value" />
    </el-select>
    <el-select
      :model-value="planModelValue"
      clearable
      filterable
      :multiple="multiple"
      :collapse-tags="multiple"
      :collapse-tags-tooltip="multiple"
      :placeholder="planPlaceholder"
      :disabled="!selectedModelId"
      :style="planSelectStyle"
      @change="onPlanChange"
    >
      <el-option v-for="plan in planOptions" :key="plan.id" :label="planLabel(plan)" :value="plan.id" />
    </el-select>
    <!-- 已保存方案与当前组件形状不再匹配：只提示、不自动清值，避免静默丢配置 -->
    <div v-if="shapeMismatch" class="plan-shape-error">{{ shapeMismatch }}</div>
  </div>
</template>

<script setup lang="ts">
// 方案选择写两个属性：queryPlanId（本控件值）+ queryPlanModelId（兄弟属性快照）。
// 为什么要快照模型：/bizData/lookup 需要回传模型ID，而通用选择器运行期拿不到所属业务/模型，只能在配置期落进 schema。
import { computed, ref, watch } from "vue";
import { bizDesignApi } from "@/api/modules/system/bizDesign";
import { bizQueryPlanApi } from "@/api/modules/system/bizQueryPlan";
import { describePlanMismatch, planMatchesComponent } from "../../utils/planShape";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "BizQueryPlanSelectPropEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

/** 模型下拉项（附带模型类型，用于业务组件自动取主模型） */
interface QueryPlanModelOption {
  value: string;
  label: string;
  modelType: BizModelType;
}

const modelOptions = ref<QueryPlanModelOption[]>([]);
const planOptions = ref<BizQueryPlanListDTO[]>([]);
/** 当前方案所属模型（方案列表的加载依据） */
const selectedModelId = ref("");

/** 绑定业务的组件（如业务列表）主模型由业务元数据决定，不展示模型下拉 */
const autoModel = computed(() => !!props.allProps.businessId);

/** 多选模式（导出方案可绑定多个）：组件值为方案ID数组 */
const multiple = computed(() => props.config.multiple === true);

/** 方案选择器当前值：多选归一为数组，单选保持字符串 */
const planModelValue = computed(() => {
  if (!multiple.value) return props.modelValue || "";
  if (Array.isArray(props.modelValue)) return props.modelValue.filter((id: unknown) => !!id);
  return props.modelValue ? [props.modelValue] : [];
});

/** 已选方案ID集合（多选保留全部已存方案，单选只保留一个） */
const selectedPlanIds = computed(() => (multiple.value ? planModelValue.value : [props.modelValue]));

const planPlaceholder = computed(() => {
  if (!selectedModelId.value) return "请先选择数据模型";
  return props.config.placeholder || "请选择查询方案（留空走默认查询）";
});

/** 当前组件对方案形状的要求（格式/加载方式，未声明则不限制） */
const shapeRequirement = computed(() => ({
  format: props.config.queryPlanFormat,
  loadModes: props.config.queryPlanLoadModes
}));

/** 已保存的方案行（可能因形状变化从候选清单中被过滤掉；多选不做形状判定） */
const selectedPlan = computed(() => planOptions.value.find(plan => plan.id === props.modelValue));

/** 已保存方案与当前组件形状不匹配的提示文案（为空表示匹配） */
const shapeMismatch = computed(() => {
  if (multiple.value || !props.modelValue || !selectedPlan.value) return "";
  return describePlanMismatch(selectedPlan.value, shapeRequirement.value);
});

const planSelectStyle = computed(() => ({ width: "100%", marginTop: autoModel.value ? "0" : "8px" }));

/**
 * 方案选项文案：区分取数方式并标记停用，避免同名方案（同模型同场景唯一）在多模式下误选
 *
 * @param plan 方案列表行
 * @returns 下拉显示文案
 */
function planLabel(plan: BizQueryPlanListDTO): string {
  const modeLabel = plan.mode === "SCRIPT" ? "脚本查询" : plan.mode === "HOOK" ? "钩子加工" : "模型直查";
  return `${plan.name}（${modeLabel}${plan.enabled ? "" : "，已停用"}）`;
}

/** 加载模型清单：绑定业务时只列该业务的模型，否则列全部模型供通用选择器指定 */
async function loadModels() {
  const businessId = String(props.allProps.businessId || "");
  const { data } = businessId
    ? await bizDesignApi().getDataModelList(businessId)
    : await bizDesignApi().getAllDataModelList();
  modelOptions.value = (data ?? []).map((model: BizDataModel | BizDataModelListItem) => ({
    value: model.id,
    label: `${model.name} (${model.code})`,
    modelType: model.modelType
  }));
}

/** 按当前模型加载方案清单（只保留配置要求的读场景，并过滤掉与组件形状不匹配的方案） */
async function loadPlans() {
  planOptions.value = [];
  if (!selectedModelId.value) return;
  const { data } = await bizQueryPlanApi().getModelPlans({ modelId: selectedModelId.value });
  const scene = props.config.queryPlanScene;
  planOptions.value = (data ?? []).filter(
    plan =>
      (!scene || plan.scene === scene) &&
      // 已保存的方案始终保留在清单中，形状不匹配改由下方内联提示告知，不静默清值
      (selectedPlanIds.value.includes(plan.id) || planMatchesComponent(plan, shapeRequirement.value))
  );
}

// 业务/组件变化时重载模型与方案；快照模型不在新清单里说明业务已换，回落业务主模型并清掉失效方案
watch(
  () => props.allProps.businessId,
  async () => {
    await loadModels();
    const snapshotModelId = String(props.allProps.queryPlanModelId || "");
    const snapshotExists = !!snapshotModelId && modelOptions.value.some(model => model.value === snapshotModelId);
    const mainModelId = autoModel.value ? modelOptions.value.find(model => model.modelType === "main")?.value ?? "" : "";
    const targetModelId = snapshotExists ? snapshotModelId : mainModelId;
    if (props.modelValue && snapshotModelId && snapshotModelId !== targetModelId) {
      emit("update:modelValue", undefined);
      props.onSiblingChange?.("queryPlanModelId", undefined);
    }
    selectedModelId.value = targetModelId;
    await loadPlans();
  },
  { immediate: true }
);

/**
 * 模型切换：清空已选方案并同步清空快照，再按新模型加载方案清单
 *
 * @param modelId 新选中的模型ID
 */
function onModelChange(modelId: string) {
  selectedModelId.value = modelId || "";
  emit("update:modelValue", undefined);
  props.onSiblingChange?.("queryPlanModelId", undefined);
  loadPlans();
}

/**
 * 方案切换：单选写方案ID并把归属模型快照给兄弟属性（运行时 lookup 需要）；
 * 多选写方案ID数组，不写模型快照（多个方案共用同一模型，导出请求自带模型ID）
 *
 * @param planId 选中的方案ID（多选时为ID数组；清空时为空串/空数组）
 */
function onPlanChange(planId: string | string[]) {
  if (multiple.value) {
    const ids = (Array.isArray(planId) ? planId : planId ? [planId] : []).filter(Boolean);
    emit("update:modelValue", ids.length ? ids : undefined);
    return;
  }
  const single = Array.isArray(planId) ? planId[0] : planId;
  emit("update:modelValue", single || undefined);
  props.onSiblingChange?.("queryPlanModelId", single ? selectedModelId.value : undefined);
}
</script>
<style lang="scss" scoped>
.plan-shape-error {
  margin-top: 4px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-color-danger);
}
</style>
