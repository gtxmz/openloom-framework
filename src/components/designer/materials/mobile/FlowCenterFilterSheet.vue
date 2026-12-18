<template>
  <van-popup
    :show="show"
    position="bottom"
    round
    :z-index="VANT_Z_INDEX"
    :teleport="teleport"
    :style="{ height: '80%' }"
    @update:show="onShowUpdate"
  >
    <div class="fc-filter-sheet">
      <div class="fc-filter-header">
        <span class="fc-filter-heading">筛选</span>
        <van-icon name="cross" class="fc-filter-close" @click="close" />
      </div>

      <div class="fc-filter-body">
        <van-field v-model="draft.currentNodeNames" label="当前节点" placeholder="请输入节点名称" clearable />

        <van-field :model-value="moduleText" label="模块" placeholder="全部模块" readonly is-link @click="openPicker('module')">
          <template v-if="draft.moduleId" #right-icon>
            <van-icon name="clear" class="fc-field-clear" @click.stop="applyModule('')" />
          </template>
        </van-field>

        <van-field :model-value="businessText" label="业务" placeholder="全部业务" readonly is-link @click="openPicker('business')">
          <template v-if="draft.businessId" #right-icon>
            <van-icon name="clear" class="fc-field-clear" @click.stop="applyBusiness('')" />
          </template>
        </van-field>

        <van-field
          :model-value="workflowText"
          label="工作流"
          placeholder="全部工作流"
          readonly
          is-link
          @click="openPicker('workflow')"
        >
          <template v-if="draft.workflowId" #right-icon>
            <van-icon name="clear" class="fc-field-clear" @click.stop="draft.workflowId = undefined" />
          </template>
        </van-field>

        <van-field
          :model-value="rangeText(draft.startDateRange)"
          label="创建日期"
          placeholder="全部"
          readonly
          is-link
          @click="openCalendar('startDateRange')"
        >
          <template v-if="draft.startDateRange?.length" #right-icon>
            <van-icon name="clear" class="fc-field-clear" @click.stop="draft.startDateRange = undefined" />
          </template>
        </van-field>

        <van-field
          :model-value="rangeText(draft.receiveDateRange)"
          label="接收日期"
          placeholder="全部"
          readonly
          is-link
          @click="openCalendar('receiveDateRange')"
        >
          <template v-if="draft.receiveDateRange?.length" #right-icon>
            <van-icon name="clear" class="fc-field-clear" @click.stop="draft.receiveDateRange = undefined" />
          </template>
        </van-field>

        <!-- 操作时间仅「已办」有值（抄送列表恒为未读、待办/超时/我的请求无操作动作），其它事宜不显示 -->
        <van-field
          v-if="tab === 'done'"
          :model-value="rangeText(draft.operateDateRange)"
          label="操作时间"
          placeholder="全部"
          readonly
          is-link
          @click="openCalendar('operateDateRange')"
        >
          <template v-if="draft.operateDateRange?.length" #right-icon>
            <van-icon name="clear" class="fc-field-clear" @click.stop="draft.operateDateRange = undefined" />
          </template>
        </van-field>

        <van-field :model-value="stateText" label="当前状态" placeholder="全部状态" readonly is-link @click="openPicker('state')">
          <template v-if="draft.state" #right-icon>
            <van-icon name="clear" class="fc-field-clear" @click.stop="draft.state = undefined" />
          </template>
        </van-field>
      </div>

      <div class="fc-filter-footer">
        <van-button plain block class="fc-filter-btn" @click="resetDraft">重置</van-button>
        <van-button type="primary" block class="fc-filter-btn" @click="confirm">查询</van-button>
      </div>
    </div>

    <!-- 二级选择器：teleport 与筛选层同容器，z-index 提高一级 -->
    <van-popup v-model:show="pickerVisible" position="bottom" round :z-index="VANT_Z_INDEX + 1" :teleport="teleport">
      <van-picker
        v-model="pickerSelected"
        :title="pickerTitle"
        :columns="pickerColumns"
        confirm-button-text="确定"
        cancel-button-text="取消"
        @confirm="onPickerConfirm"
        @cancel="pickerVisible = false"
      />
    </van-popup>

    <!-- 日期区间：Calendar 不透传 z-index，不单独 teleport（作为筛选层子节点渲染，层级随父层） -->
    <van-calendar
      v-model:show="calendarVisible"
      type="range"
      :title="calendarTitle"
      :min-date="MIN_DATE"
      :max-date="MAX_DATE"
      :default-date="calendarDefault"
      allow-same-day
      confirm-text="确定"
      @confirm="onCalendarConfirm"
    />
  </van-popup>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { showToast } from "vant";
import { bizModuleApi } from "@/api/modules/system/bizModule";
import { flowApi } from "@/api/modules/system/flow";
import { FLOW_STATE_MAP, FLOW_STATE_OPTIONS } from "@/utils/flowState";
import { createEmptyFlowCenterFilter, type FlowCenterFilterState, type FlowCenterTabKey } from "@/utils/flowCenterQuery";
import { VANT_Z_INDEX, resolveVantTeleport } from "./vantLayer";

defineOptions({ name: "FlowCenterFilterSheet" });

const props = defineProps<{
  /** 是否显示（父组件 v-model:show） */
  show: boolean;
  /** 当前生效的查询条件（每次打开时克隆为草稿，点「查询」才生效） */
  modelValue: FlowCenterFilterState;
  /** 当前事宜：决定是否显示「操作时间」 */
  tab: FlowCenterTabKey;
}>();

const emit = defineEmits<{
  "update:show": [value: boolean];
  confirm: [filter: FlowCenterFilterState];
}>();

const teleport = resolveVantTeleport();

/** 日历可选范围：Vant 默认仅近 6 个月，业务数据跨度更大，显式放宽 */
const MIN_DATE = new Date(2000, 0, 1);
const MAX_DATE = new Date(new Date().getFullYear() + 5, 11, 31);

type Option = { text: string; value: string };
type PickerKind = "module" | "business" | "workflow" | "state";
type RangeField = "startDateRange" | "receiveDateRange" | "operateDateRange";

// ============================================================
// 草稿条件
// ============================================================
const draft = reactive<FlowCenterFilterState>(createEmptyFlowCenterFilter());

function clearDraft() {
  (Object.keys(draft) as (keyof FlowCenterFilterState)[]).forEach(key => delete draft[key]);
}

/** 深拷贝日期数组，避免草稿与已生效条件共享引用 */
function cloneFilter(source: FlowCenterFilterState): FlowCenterFilterState {
  const copy: FlowCenterFilterState = { ...source };
  (["startDateRange", "receiveDateRange", "operateDateRange"] as const).forEach(key => {
    if (Array.isArray(copy[key])) copy[key] = [...copy[key]!];
  });
  return copy;
}

watch(
  () => props.show,
  show => {
    if (!show) return;
    clearDraft();
    Object.assign(draft, cloneFilter(props.modelValue));
    ensureOptions().catch(() => {});
  }
);

function onShowUpdate(value: boolean) {
  emit("update:show", value);
}

function close() {
  emit("update:show", false);
}

function confirm() {
  emit("confirm", cloneFilter(draft));
  close();
}

/** 重置只清草稿并复位级联，不关闭弹层（点「查询」才生效） */
function resetDraft() {
  clearDraft();
  businesses.value = [];
  workflows.value = [];
  businessesLoaded.value = false;
  workflowsLoaded.value = false;
  businessSeq++;
  workflowSeq++;
}

// ============================================================
// 模块 / 业务 / 工作流级联（与 PC 事宜详情页同口径：模块只收窄业务、不提交）
// ============================================================
const modules = ref<Option[]>([]);
const businesses = ref<Option[]>([]);
const workflows = ref<Option[]>([]);
const businessesLoaded = ref(false);
const workflowsLoaded = ref(false);
let modulesLoaded = false;
let businessSeq = 0;
let workflowSeq = 0;

async function loadModules() {
  if (modulesLoaded) return;
  const res = await bizModuleApi().getModuleList();
  modules.value = (res.data ?? []).map(module => ({ text: module.name, value: module.id }));
  modulesLoaded = true;
}

async function loadBusinesses(moduleId: string) {
  const seq = ++businessSeq;
  const res = await bizModuleApi().getBusinessList({ moduleId });
  if (seq !== businessSeq) return;
  businesses.value = (res.data ?? []).map(business => ({ text: business.name, value: business.id }));
  businessesLoaded.value = true;
}

async function loadWorkflows(businessId: string) {
  const seq = ++workflowSeq;
  const res = await flowApi().workflowOptions({ businessId });
  if (seq !== workflowSeq) return;
  workflows.value = (res.data ?? []).map(workflow => ({ text: workflow.name, value: workflow.id }));
  workflowsLoaded.value = true;
}

/** 打开弹层时预加载级联选项，保证已选值能显示名称、选择器能定位到当前项 */
async function ensureOptions() {
  await loadModules().catch(() => {});
  if (draft.moduleId) await loadBusinesses(draft.moduleId).catch(() => {});
  if (draft.businessId) await loadWorkflows(draft.businessId).catch(() => {});
}

function applyModule(value: string) {
  draft.moduleId = value || undefined;
  draft.businessId = undefined;
  draft.workflowId = undefined;
  businesses.value = [];
  workflows.value = [];
  businessesLoaded.value = false;
  workflowsLoaded.value = false;
  businessSeq++;
  workflowSeq++;
  if (value) loadBusinesses(value).catch(() => {});
}

function applyBusiness(value: string) {
  draft.businessId = value || undefined;
  draft.workflowId = undefined;
  workflows.value = [];
  workflowsLoaded.value = false;
  workflowSeq++;
  if (value) loadWorkflows(value).catch(() => {});
}

const moduleText = computed(() => modules.value.find(option => option.value === draft.moduleId)?.text ?? "");
const businessText = computed(() => businesses.value.find(option => option.value === draft.businessId)?.text ?? "");
const workflowText = computed(() => workflows.value.find(option => option.value === draft.workflowId)?.text ?? "");
const stateText = computed(() => (draft.state ? (FLOW_STATE_MAP[draft.state]?.label ?? draft.state) : ""));

// ============================================================
// 二级选择器（模块 / 业务 / 工作流 / 状态共用一个 Picker）
// ============================================================
const activePicker = ref<PickerKind | null>(null);
const pickerVisible = ref(false);
const pickerSelected = ref<string[]>([]);

const PICKER_TITLES: Record<PickerKind, string> = {
  module: "选择模块",
  business: "选择业务",
  workflow: "选择工作流",
  state: "选择状态"
};

const pickerTitle = computed(() => (activePicker.value ? PICKER_TITLES[activePicker.value] : ""));

const pickerColumns = computed<Option[]>(() => {
  switch (activePicker.value) {
    case "module":
      return [{ text: "全部模块", value: "" }, ...modules.value];
    case "business":
      return [{ text: "全部业务", value: "" }, ...businesses.value];
    case "workflow":
      return [{ text: "全部工作流", value: "" }, ...workflows.value];
    case "state":
      return [{ text: "全部状态", value: "" }, ...FLOW_STATE_OPTIONS.map(option => ({ text: option.label, value: option.value }))];
    default:
      return [];
  }
});

function currentPickerValue(kind: PickerKind): string {
  switch (kind) {
    case "module":
      return draft.moduleId ?? "";
    case "business":
      return draft.businessId ?? "";
    case "workflow":
      return draft.workflowId ?? "";
    default:
      return draft.state ?? "";
  }
}

/** 选项未就绪时先加载；未选上级时提示（与 PC 端下拉禁用口径一致） */
async function openPicker(kind: PickerKind) {
  if (kind === "business") {
    if (!draft.moduleId) {
      showToast({ message: "请先选择模块", zIndex: VANT_Z_INDEX + 1, teleport });
      return;
    }
    if (!businessesLoaded.value) {
      const failure = await loadBusinesses(draft.moduleId).then(
        () => false,
        () => true
      );
      if (failure) {
        showToast({ message: "业务列表加载失败，请重试", zIndex: VANT_Z_INDEX + 1, teleport });
        return;
      }
    }
  }
  if (kind === "workflow") {
    if (!draft.businessId) {
      showToast({ message: "请先选择业务", zIndex: VANT_Z_INDEX + 1, teleport });
      return;
    }
    if (!workflowsLoaded.value) {
      const failure = await loadWorkflows(draft.businessId).then(
        () => false,
        () => true
      );
      if (failure) {
        showToast({ message: "工作流列表加载失败，请重试", zIndex: VANT_Z_INDEX + 1, teleport });
        return;
      }
    }
  }
  if (kind === "module" && !modulesLoaded) {
    await loadModules().catch(() => {});
  }
  activePicker.value = kind;
  pickerSelected.value = [currentPickerValue(kind)];
  pickerVisible.value = true;
}

function onPickerConfirm({ selectedValues }: { selectedValues: Array<string | number> }) {
  const value = String(selectedValues[0] ?? "");
  switch (activePicker.value) {
    case "module":
      applyModule(value);
      break;
    case "business":
      applyBusiness(value);
      break;
    case "workflow":
      draft.workflowId = value || undefined;
      break;
    case "state":
      draft.state = value || undefined;
      break;
  }
  pickerVisible.value = false;
}

// ============================================================
// 日期区间（Calendar range → ["yyyy-MM-dd", "yyyy-MM-dd"]）
// ============================================================
const calendarVisible = ref(false);
const calendarField = ref<RangeField>("startDateRange");

const CALENDAR_TITLES: Record<RangeField, string> = {
  startDateRange: "创建日期",
  receiveDateRange: "接收日期",
  operateDateRange: "操作时间"
};

const calendarTitle = computed(() => CALENDAR_TITLES[calendarField.value]);

const calendarDefault = computed<Date[] | undefined>(() => {
  const range = draft[calendarField.value];
  if (!Array.isArray(range) || range.length !== 2) return undefined;
  return [parseDate(range[0]), parseDate(range[1])];
});

function parseDate(text: string): Date {
  const [year, month, day] = text.split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

function formatDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function openCalendar(field: RangeField) {
  calendarField.value = field;
  calendarVisible.value = true;
}

function onCalendarConfirm(dates: Date | Date[]) {
  if (!Array.isArray(dates) || dates.length < 2) return;
  draft[calendarField.value] = [formatDate(dates[0]), formatDate(dates[1])];
  calendarVisible.value = false;
}

function rangeText(range?: string[]): string {
  return Array.isArray(range) && range.length === 2 && range[0] && range[1] ? `${range[0]} ~ ${range[1]}` : "";
}
</script>

<style scoped lang="scss">
.fc-filter-sheet {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.fc-filter-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px 10px;
  border-bottom: 1px solid #f2f3f5;

  .fc-filter-heading {
    font-size: 16px;
    font-weight: 600;
    color: #323233;
  }

  .fc-filter-close {
    font-size: 18px;
    color: #969799;
    cursor: pointer;
  }
}

.fc-filter-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-bottom: 8px;
}

.fc-field-clear {
  color: #c8c9cc;
  font-size: 16px;
  cursor: pointer;
}

.fc-filter-footer {
  display: flex;
  gap: 12px;
  padding: 10px 16px calc(10px + env(safe-area-inset-bottom));
  border-top: 1px solid #f2f3f5;

  .fc-filter-btn {
    flex: 1;
  }
}
</style>
