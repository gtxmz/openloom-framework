<template>
  <!--
    导出设置弹窗（业务列表 PC 端）：上半区为本次导出设置，下半区为进行中任务与本人的导出记录。
    改动只对本次导出生效；导出为异步任务，关闭弹窗后任务继续，重新打开可接着看进度。
  -->
  <el-dialog
    v-model="visible"
    title="导出设置"
    width="880px"
    align-center
    append-to-body
    destroy-on-close
    class="export-settings-dialog"
    @opened="onOpened"
    @closed="onClosed"
  >
    <div class="export-body">
      <el-form label-position="left" label-width="88px">
        <el-form-item v-if="planOptions.length > 1" label="导出方案">
          <el-select v-model="planId" placeholder="请选择导出方案" style="width: 100%" @change="onPlanChange">
            <el-option v-for="plan in planOptions" :key="plan.id" :label="planLabel(plan)" :value="plan.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="导出字段">
          <el-select
            v-model="columns"
            multiple
            collapse-tags
            collapse-tags-tooltip
            filterable
            clearable
            placeholder="留空导出全部可导出字段"
            style="width: 100%"
          >
            <el-option v-for="f in fieldOptions" :key="f.fieldKey" :label="`${f.label}（${f.fieldKey}）`" :value="f.fieldKey">
              <span>{{ f.label }}（{{ f.fieldKey }}）</span>
              <el-tag v-if="f.isRef" class="export-option-tag" effect="plain" size="small" type="info">引用</el-tag>
              <el-tag v-if="cellTypeOf(f.fieldKey)" class="export-option-tag" effect="plain" size="small" :type="cellTypeOf(f.fieldKey) === 'IMAGE' ? 'success' : 'warning'">
                {{ cellTypeOf(f.fieldKey) === "IMAGE" ? "图片" : "文件" }}
              </el-tag>
            </el-option>
          </el-select>
          <div class="export-form-tip">留空导出模型全部可导出字段（隐藏列、读时计算字段与内部状态列不可导出）。</div>
          <div v-if="mediaTip" class="export-form-tip">{{ mediaTip }}</div>
        </el-form-item>
        <el-form-item label="筛选条件">
          <div class="export-filter">
            <div v-if="!filters.length" class="export-filter-empty">未设置筛选条件，导出列表当前范围内的全部数据</div>
            <ConditionItemRow
              v-for="(item, index) in filters"
              :key="index"
              v-model="filters[index]"
              :fields="conditionFields"
              :allow-field-compare="false"
              :exclude-operators="EXPORT_EXCLUDE_OPERATORS"
              @remove="filters.splice(index, 1)"
            />
            <el-button class="export-filter-add" link type="primary" @click="addFilter">+ 添加条件</el-button>
            <div class="export-form-tip">
              条件之间为「并且」关系；初值取自列表当前查询条件，可增删改，仅对本次导出生效。
              <template v-if="isScriptPlan">脚本方式的条件下发给脚本，由脚本自行消费。</template>
            </div>
          </div>
        </el-form-item>
      </el-form>

      <template v-if="runningTask">
        <el-divider class="export-divider" />
        <div class="current-task">
          <div class="current-task-head">
            <span class="current-task-title">正在导出</span>
            <el-tag effect="light" type="warning">导出中</el-tag>
            <span class="current-task-target">{{ exportContent(runningTask) }}</span>
          </div>
          <div class="current-task-progress">{{ runningText }}</div>
        </div>
      </template>

      <el-divider class="export-divider" />
      <div class="history-head">
        <span class="history-title">导出记录</span>
        <el-tooltip content="清空我的导出记录（历史文件一并删除，正在导出的任务不受影响）" effect="dark" placement="top">
          <el-button icon="Delete" link type="danger" :loading="clearing" @click="onClear" />
        </el-tooltip>
      </div>
      <div class="history-table">
        <ProTable ref="historyTableRef" :columns="historyColumns" :request-api="historyApi" :page-size="5" :tool-button="false">
          <template #content="scope">{{ exportContent(scope.row) }}</template>
          <template #status="scope">
            <el-tag :type="STATUS_MAP[scope.row.status]?.tag ?? 'info'" effect="light">
              {{ STATUS_MAP[scope.row.status]?.label ?? scope.row.status }}
            </el-tag>
          </template>
          <template #processedRows="scope">{{ scope.row.processedRows ?? 0 }} 行</template>
          <template #operation="scope">
            <el-tooltip v-if="scope.row.status === 'DONE'" :enterable="false" content="下载文件" effect="dark" placement="top">
              <el-button class="minBtn" icon="Download" link type="primary" @click="onDownload(scope.row)" />
            </el-tooltip>
            <el-tooltip
              v-else-if="scope.row.status === 'FAILED' && scope.row.error"
              :content="scope.row.error"
              effect="dark"
              placement="top"
              popper-class="export-error-tooltip"
            >
              <el-icon class="export-error-icon"><WarningFilled /></el-icon>
            </el-tooltip>
          </template>
        </ProTable>
      </div>
    </div>
    <template #footer>
      <div class="export-footer">
        <span class="export-limit-tip">本次最多导出 {{ limitText }} 行，超出会报错而不会截断</span>
        <span>
          <el-button @click="visible = false">取 消</el-button>
          <el-button type="primary" :loading="loading" :disabled="!!runningTask" @click="onConfirm">开始导出</el-button>
        </span>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * 导出设置弹窗：导出方案单选（多方案时）、本次导出字段多选、本次筛选条件（扁平 AND），
 * 以及进行中任务的进度与本人的导出记录（下载 / 一键清空）。
 *
 * 弹窗内改动只随本次导出请求下发，不回写导出方案、不影响列表当前查询。
 * 发起任务由调用方完成（弹窗不持有模型ID与注入条件等列表上下文），成功后调用方递增 submitToken 触发轮询；
 * 关闭弹窗只停轮询，不取消后台任务，重新打开会立即读到进行中任务。
 */
import { computed, reactive, ref, watch, onBeforeUnmount } from "vue";
import { ElMessage, ElMessageBox, ElNotification } from "element-plus";
import { WarningFilled } from "@element-plus/icons-vue";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import ConditionItemRow from "@/components/ConditionGroupEditor/ConditionItemRow.vue";
import { emptyConditionItem, type ConditionFieldOption, type ConditionItem, type ConditionOperator } from "@/components/ConditionGroupEditor/types";
import { excludeReadTimeCalcFields } from "@/utils/bizCalcConfig";
import { bizDataApi } from "@/api/modules/system/bizData";
import { buildExportDownloadUrl } from "./bizExport";

defineOptions({ name: "ExportSettingsDialog" });

const props = defineProps<{
  /** 弹窗显隐（v-model） */
  modelValue: boolean;
  /** 属性面板绑定的导出方案摘要（按绑定顺序，失效方案已由后端过滤） */
  plans: BizExportPlanOption[];
  /** 平台导出行数硬上限 */
  maxRows: number;
  /** 数据模型字段（字段与条件候选的来源） */
  modelFields: BizDataModelField[];
  /** 引用属性字段（OBJECT 引用字段展开的合成键，仅进入导出列候选，不进入筛选条件候选） */
  refAttrFields?: BizDataModelField[];
  /** 列表当前可见列（方案未配置导出列时的默认勾选） */
  defaultColumns: string[];
  /** 列表当前结构化查询条件（筛选条件初值） */
  defaultFilters: BizDataFilter[];
  /** 导出任务提交中：由调用方持有，避免弹窗内部状态在失败后卡住 loading */
  loading?: boolean;
  /** 任务提交成功信号（每次提交成功自增）：据此立即开始轮询进行中任务 */
  submitToken?: number;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  /** 确认导出：planId=选中方案，columns=本次导出列（空=全部可导出字段），filters=本次筛选条件 */
  confirm: [payload: { planId: string; columns: string[]; filters: BizDataFilter[] }];
}>();

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit("update:modelValue", value)
});

/** 后端导出白名单跳过的内部列（主键与内部状态列），不进入字段候选 */
const EXPORT_HIDDEN_KEYS = ["id", "deleted", "comp_id", "version", "sort_no", "create_ip", "update_ip"];
/** 后端 BizDataFilterOp 没有 notLike，导出条件里排除，避免下发后反序列化失败 */
const EXPORT_EXCLUDE_OPERATORS: ConditionOperator[] = ["notLike"];

/** 历史状态展示（与后端 BizExportTaskStatus 一致） */
const STATUS_MAP: Record<BizExportTaskStatus, { label: string; tag: "warning" | "success" | "danger" }> = {
  RUNNING: { label: "导出中", tag: "warning" },
  DONE: { label: "已完成", tag: "success" },
  FAILED: { label: "失败", tag: "danger" }
};

const planOptions = computed(() => props.plans ?? []);
const planId = ref("");
/** 当前选中的导出方案摘要（导出列/上限/取数方式随方案切换） */
const selectedPlan = computed(() => planOptions.value.find(plan => String(plan.id) === planId.value));
const columns = ref<string[]>([]);
const filters = ref<ConditionItem[]>([]);

/**
 * 可导出字段：本模型字段 + 引用属性合成键。
 * 隐藏列、读时计算字段与内部状态列不可导出（与后端导出白名单同口径）；
 * 引用合成键是运行态只读值，只在此处作为导出列候选，不进筛选条件。
 */
const fieldOptions = computed(() => {
  const main = excludeReadTimeCalcFields(props.modelFields ?? [])
    .filter(f => !!f.fieldKey && !f.hidden && !EXPORT_HIDDEN_KEYS.includes(f.fieldKey))
    .map(f => ({ fieldKey: f.fieldKey, label: f.name || f.fieldKey, isRef: false }));
  const refs = excludeReadTimeCalcFields(props.refAttrFields ?? [])
    .filter(f => !!f.fieldKey)
    .map(f => ({ fieldKey: f.fieldKey, label: f.name || f.fieldKey, isRef: true }));
  return [...main, ...refs];
});

/** 条件可选字段：排除读时计算字段与 ARRAY_MAX（物理为长文本，不可查询） */
const conditionFields = computed<ConditionFieldOption[]>(() =>
  excludeReadTimeCalcFields(props.modelFields ?? [])
    .filter(f => !!f.fieldKey && !EXPORT_HIDDEN_KEYS.includes(f.fieldKey) && f.type !== "ARRAY_MAX")
    .map(f => ({ fieldKey: f.fieldKey, label: f.name || f.fieldKey, type: f.type, dictId: f.dictId }))
);

/** 当前方案的取数方式（脚本方式的提示与筛选语义不同） */
const isScriptPlan = computed(() => selectedPlan.value?.mode === "SCRIPT");

/** 本次生效的行数上限：平台上限与方案上限取小 */
const effectiveLimit = computed(() => {
  const planMax = Number(selectedPlan.value?.exportMaxRows ?? 0);
  const platformMax = Number(props.maxRows ?? 0);
  if (planMax > 0 && platformMax > 0) return Math.min(planMax, platformMax);
  return planMax > 0 ? planMax : platformMax;
});

/** 上限提示文案：配置值缺失时不写死数字 */
const limitText = computed(() => (effectiveLimit.value > 0 ? String(effectiveLimit.value) : "平台上限"));

/** 方案为该字段预设的单元格类型（未标记返回 undefined，按文本导出） */
const cellTypeOf = (fieldKey: string): BizExportCellType | undefined => selectedPlan.value?.exportCellTypes?.[fieldKey];

/** 方案预设的单元格样式：图片/文件列在此只读提示，取消勾选该列即按普通文本导出 */
const mediaTip = computed(() => {
  const map = selectedPlan.value?.exportCellTypes ?? {};
  const labelOf = (key: string) => fieldOptions.value.find(f => f.fieldKey === key)?.label ?? key;
  const images = Object.keys(map).filter(key => map[key] === "IMAGE").map(labelOf);
  const files = Object.keys(map).filter(key => map[key] === "FILE").map(labelOf);
  const parts: string[] = [];
  if (images.length) parts.push(`图片：${images.join("、")}`);
  if (files.length) parts.push(`文件：${files.join("、")}`);
  return parts.length ? `方案已标记导出行展示——${parts.join("；")}。取消勾选该列则按普通文本导出。` : "";
});

// ============================================================
// 进行中任务与导出记录
// ============================================================
const historyApi = bizDataApi().exportHistory;
const historyTableRef = ref<ProTableInstance>();
/** 一键清空请求中 */
const clearing = ref(false);
/** 本人进行中的导出任务（无则不渲染进度卡片） */
const runningTask = ref<BizExportTask | null>(null);
/** 轮询定时器（关闭弹窗/任务结束时停止） */
let pollTimer: ReturnType<typeof setInterval> | undefined;
/** 本次会话跟踪的任务ID（任务结束后据此判定完成/失败） */
let trackedTaskId = "";

/** 历史记录的「导出内容」：模型 / 方案（方案为空表示模型直查） */
function exportContent(row: { modelName?: string; planName?: string }): string {
  const model = row.modelName || "数据模型";
  return row.planName ? `${model} / ${row.planName}` : model;
}

/** 进度文案：脚本方式执行期没有分批回调，先给出阶段提示避免误判卡死 */
const runningText = computed(() => {
  const task = runningTask.value;
  if (!task) return "";
  if (task.mode === "SCRIPT" && !task.processedRows) return "正在执行查询脚本，完成后开始写出数据";
  return `已处理 ${task.processedRows ?? 0} 行`;
});

const historyColumns = reactive<ColumnProps<BizExportTaskVO>[]>([
  { prop: "content", label: "导出内容", minWidth: 220, showOverflowTooltip: true },
  { prop: "status", label: "状态", width: 90 },
  { prop: "processedRows", label: "行数", width: 90 },
  { prop: "createTime", label: "导出时间", width: 170 },
  { prop: "operation", label: "操作", width: 70, fixed: "right" }
]);

function startPolling() {
  if (pollTimer) return;
  pollTimer = setInterval(() => void refreshCurrent(), 2000);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = undefined;
  }
}

/**
 * 读取本人进行中任务：有任务则刷新卡片并保持轮询；任务结束则停轮询、按结果提示并刷新历史。
 */
async function refreshCurrent() {
  try {
    const { data } = await bizDataApi().exportCurrent();
    if (data) {
      runningTask.value = data;
      trackedTaskId = String(data.taskId);
      startPolling();
      return;
    }
    const finishedId = trackedTaskId;
    trackedTaskId = "";
    runningTask.value = null;
    stopPolling();
    //仅跟踪过任务才刷新历史并提示（首次打开时表格自身会拉一次，避免重复请求）
    if (finishedId) {
      await historyTableRef.value?.search();
      await notifyFinished(finishedId);
    }
  } catch {
    //全局拦截器已弹错，这里仅停止轮询避免重复报错
    stopPolling();
  }
}

/**
 * 任务结束提示：从历史取最新一条，命中当前任务时按状态给出成功/失败（含失败原因）。
 *
 * @param taskId 刚结束的任务ID
 */
async function notifyFinished(taskId: string) {
  const { data } = await bizDataApi().exportHistory({ pageNum: 1, pageSize: 1 });
  const latest = data?.data?.[0];
  if (latest && String(latest.id) === taskId) {
    if (latest.status === "DONE") {
      ElNotification({ title: "导出完成", message: `${latest.processedRows ?? 0} 行数据已生成，可在导出记录中下载`, type: "success" });
    } else if (latest.status === "FAILED") {
      ElNotification({ title: "导出失败", message: latest.error || "请稍后重试", type: "error" });
    }
  } else {
    ElNotification({ title: "提示", message: "导出已结束，可在导出记录中查看结果", type: "info" });
  }
}

/** 下载历史文件（GET 新窗口直下，文件名由后端确定） */
function onDownload(row: BizExportTaskVO) {
  window.open(buildExportDownloadUrl(String(row.id)), "_blank");
}

/** 一键清空本人导出记录（仅终态；进行中任务不受影响） */
function onClear() {
  ElMessageBox.confirm("确定清空我的导出记录吗？对应的历史文件将一并删除，正在导出的任务不受影响。", "清空导出记录", {
    type: "warning"
  })
    .then(async () => {
      clearing.value = true;
      try {
        await bizDataApi().exportClear();
        await historyTableRef.value?.search();
      } finally {
        clearing.value = false;
      }
    })
    .catch(() => {});
}

/**
 * 导出任务提交成功后立即开始轮询进行中任务（调用方递增 submitToken 触发）。
 */
function onTaskStarted() {
  startPolling();
  void refreshCurrent();
}

// ============================================================
// 导出设置（方案 / 字段 / 条件）
// ============================================================
/** 方案下拉文案：区分取数方式并标记停用 */
function planLabel(plan: BizExportPlanOption): string {
  const modeLabel = plan.mode === "SCRIPT" ? "脚本查询" : plan.mode === "HOOK" ? "钩子加工" : "模型直查";
  return `${plan.name}（${modeLabel}${plan.enabled ? "" : "，已停用"}）`;
}

/**
 * 按当前方案重算默认导出列：方案导出列优先，未配置时取列表可见列，均为空表示导出全部可导出字段
 */
function resetColumnsByPlan() {
  const allowed = new Set(fieldOptions.value.map(f => f.fieldKey));
  const planColumns = (selectedPlan.value?.exportColumns ?? []).filter(key => allowed.has(key));
  const fallback = (props.defaultColumns ?? []).filter(key => allowed.has(key));
  columns.value = planColumns.length ? planColumns : fallback;
}

/** 方案切换：按新方案重算默认导出列 */
function onPlanChange() {
  resetColumnsByPlan();
}

/**
 * 追加一条空条件（字段类型决定默认算子）
 */
function addFilter() {
  filters.value.push(emptyConditionItem());
}

/** 条件值形态判定：区间/多值/无值的取不同取数规则 */
function isBlankValue(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (Array.isArray(value)) return value.length === 0 || value.every(v => v === undefined || v === null || v === "");
  return typeof value === "string" && value.trim() === "";
}

/**
 * 条件项转后端 filters：区间取 value/value2，多值取数组，为空/不为空不带值；未选字段或值缺失的行丢弃
 *
 * @returns 转换结果（filters=可下发条件，dropped=被丢弃的行数）
 */
function toBizDataFilters(items: ConditionItem[]): { filters: BizDataFilter[]; dropped: number } {
  const result: BizDataFilter[] = [];
  let dropped = 0;
  for (const item of items) {
    if (!item.fieldKey) {
      dropped++;
      continue;
    }
    const op = (item.operator || "eq") as BizDataFilterOp;
    if (op === "isNull" || op === "isNotNull") {
      result.push({ field: item.fieldKey, op });
      continue;
    }
    if (op === "between") {
      const range = Array.isArray(item.value) ? item.value : [];
      if (isBlankValue(range[0]) || isBlankValue(range[1])) {
        dropped++;
        continue;
      }
      result.push({ field: item.fieldKey, op, value: range[0], value2: range[1] });
      continue;
    }
    if (isBlankValue(item.value)) {
      dropped++;
      continue;
    }
    result.push({ field: item.fieldKey, op, value: item.value });
  }
  return { filters: result, dropped };
}

/**
 * 初始化设置区：默认选中首个方案，按方案重算默认列，列表当前条件转为初值
 */
function initDialog() {
  planId.value = planOptions.value[0]?.id ? String(planOptions.value[0].id) : "";
  columns.value = [];
  filters.value = [];
  resetColumnsByPlan();
  filters.value = (props.defaultFilters ?? []).map(item => ({
    fieldKey: item.field,
    operator: (item.op ?? "eq") as ConditionOperator,
    valueType: "CONST" as const,
    value:
      item.op === "between"
        ? [item.value, item.value2]
        : item.op === "in" || item.op === "notIn"
          ? Array.isArray(item.value)
            ? [...item.value]
            : isBlankValue(item.value)
              ? []
              : [item.value]
          : item.value
  }));
}

watch(
  () => props.modelValue,
  value => {
    if (value) initDialog();
  }
);

watch(
  () => props.submitToken,
  value => {
    if (value) onTaskStarted();
  }
);

/** 弹窗打开：读取本人进行中任务（可重入）并开始轮询 */
function onOpened() {
  void refreshCurrent();
}

/** 弹窗关闭：停轮询、清临时状态，避免下次打开残留上次未提交的改动（后台任务不受影响） */
function onClosed() {
  stopPolling();
  runningTask.value = null;
  trackedTaskId = "";
  clearing.value = false;
  filters.value = [];
  columns.value = [];
}

onBeforeUnmount(stopPolling);

/** 确认导出：校验条件后把本次设置交给调用方发起任务 */
function onConfirm() {
  if (!planId.value) {
    ElMessage.warning("请选择导出方案");
    return;
  }
  const converted = toBizDataFilters(filters.value);
  if (converted.dropped > 0) {
    ElMessage.warning(`有 ${converted.dropped} 条筛选条件未填写完整，已忽略`);
  }
  emit("confirm", { planId: planId.value, columns: [...columns.value], filters: converted.filters });
}
</script>

<style scoped lang="scss">
/* 内容区在弹窗内滚动：导出设置 + 进度卡片 + 历史表格再多也不会撑出屏幕（预留标题与底部按钮高度） */
.export-body {
  max-height: calc(100vh - 220px);
  padding-right: 4px;
  overflow-y: auto;
}

.export-form-tip {
  margin-top: 4px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-secondary);
}

/* 下拉项内右侧的只读标记：提示该列在方案里已设为图片/文件 */
.export-option-tag {
  margin-left: 8px;
  vertical-align: middle;
}

.export-filter {
  width: 100%;
}

.export-filter-empty {
  padding: 4px 0 6px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-secondary);
}

.export-filter-add {
  margin-top: 6px;
}

.export-divider {
  margin: 12px 0;
}

.current-task {
  padding: 10px 12px;
  background: var(--el-color-warning-light-9);
  border-radius: 4px;

  .current-task-head {
    display: flex;
    gap: 8px;
    align-items: center;

    .current-task-title {
      font-weight: 600;
    }

    .current-task-target {
      color: var(--el-text-color-secondary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .current-task-progress {
    margin-top: 8px;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
}

.history-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;

  .history-title {
    font-weight: 600;
  }
}

/* ProTable 根节点 height:100%，需要外部给定高度才能在弹窗内稳定展示 5 行 + 分页 */
.history-table {
  height: 320px;
}

.export-error-icon {
  font-size: 16px;
  color: var(--el-color-danger);
  cursor: help;
}

.export-footer {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.export-limit-tip {
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-secondary);
  text-align: left;
}
</style>

<style lang="scss">
/* 失败原因 tooltip：长文案换行展示（非 scoped，popper 挂载在 body） */
.export-error-tooltip {
  max-width: 320px;
  line-height: 18px;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
