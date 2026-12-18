<template>
  <div class="main-box monitor-wrapper">
    <!-- 页面标题与统计口径 -->
    <div class="card monitor-head">
      <span class="head-title">查询监控</span>
      <span class="head-desc">统计全部业务查询调用（模型直查 / 脚本 / 钩子），数据保留 31 天。</span>
    </div>

    <!-- 筛选区：时间范围 / 模型 / 场景 -->
    <div class="card monitor-filter">
      <el-date-picker
        v-model="timeRange"
        class="filter-range"
        type="datetimerange"
        value-format="YYYY-MM-DD HH:mm:ss"
        start-placeholder="开始时间"
        end-placeholder="结束时间"
        :shortcuts="timeShortcuts"
        :disabled-date="disabledDate"
        :clearable="true"
      />
      <el-select
        v-model="modelId"
        class="filter-model"
        placeholder="全部模型"
        filterable
        clearable
        :value-on-clear="''"
      >
        <el-option v-for="item in modelSelectOptions" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
      <el-select v-model="scene" class="filter-scene" placeholder="全部场景" clearable :value-on-clear="''">
        <el-option v-for="item in sceneOptions" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
      <el-button icon="Refresh" :loading="summaryTableRef?.loading || calcTableRef?.loading" @click="refresh">刷新</el-button>
    </div>

    <!-- 调用汇总：按模型 + 场景（+ 脚本版本）聚合 -->
    <div class="card table-card no-card">
      <div class="card-title">调用汇总</div>
      <ProTable
        ref="summaryTableRef"
        :columns="summaryColumns"
        :data="summaryItems"
        :pagination="false"
        :show-search="false"
        :tool-button="['setting']"
        height="100%"
        size="small"
        stripe
      >
        <template #empty>
          <el-empty description="所选条件下暂无调用记录" :image-size="80" />
        </template>
      </ProTable>
    </div>

    <!-- 脚本版本分布：由汇总行按 scriptId + scriptVersion 前端二次聚合 -->
    <div class="card table-card no-card">
      <div class="card-title">脚本版本分布</div>
      <ProTable
        :columns="versionColumns"
        :data="versionRows"
        :pagination="false"
        :show-search="false"
        :tool-button="['setting']"
        height="100%"
        size="small"
        stripe
      >
        <template #empty>
          <el-empty description="暂无脚本版本调用数据" :image-size="80" />
        </template>
      </ProTable>
    </div>

    <!-- 计算监控：按模型 + 计算字段 + 触发阶段聚合留痕（场景筛选不适用） -->
    <div class="card table-card no-card">
      <div class="card-title">计算监控</div>
      <ProTable
        ref="calcTableRef"
        :columns="calcColumns"
        :data="calcItems"
        :pagination="false"
        :show-search="false"
        :tool-button="['setting']"
        height="100%"
        size="small"
        stripe
      >
        <template #empty>
          <el-empty description="所选条件下暂无计算留痕" :image-size="80" />
        </template>
      </ProTable>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import dayjs from "dayjs";
import { bizQueryMonitorApi } from "@/api/modules/system/bizQueryMonitor";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";

defineOptions({ name: "BizQueryMonitor" });

/** 调用汇总表实例（静态数据模式下加载态由 ProTable 自身 loading 驱动） */
const summaryTableRef = ref<ProTableInstance>();
/** 计算监控表实例 */
const calcTableRef = ref<ProTableInstance>();

const TIME_FORMAT = "YYYY-MM-DD HH:mm:ss";

/** 时间范围（默认最近 24 小时；清空后由后端按最近 24 小时统计） */
const timeRange = ref<[string, string] | null>([
  dayjs().subtract(24, "hour").format(TIME_FORMAT),
  dayjs().format(TIME_FORMAT)
]);

/** 时间快捷项：1 小时 / 24 小时 / 7 天 */
const timeShortcuts = [
  { text: "最近 1 小时", value: () => [dayjs().subtract(1, "hour").toDate(), new Date()] },
  { text: "最近 24 小时", value: () => [dayjs().subtract(24, "hour").toDate(), new Date()] },
  { text: "最近 7 天", value: () => [dayjs().subtract(7, "day").toDate(), new Date()] }
];

/** 数据覆盖范围（当前租户、当前筛选下现存最早/最晚桶起点；聚合数据保留 31 天，超出即无数据） */
const coverage = reactive<{ earliestTime: string; latestTime: string }>({ earliestTime: "", latestTime: "" });

/** 日期禁选：早于数据起点、晚于今天（按天比较，时间部分不参与判定） */
const disabledDate = (date: Date) => {
  const day = dayjs(date);
  if (day.isAfter(dayjs(), "day")) return true;
  return !!coverage.earliestTime && day.isBefore(dayjs(coverage.earliestTime), "day");
};

/** 默认时间窗是否已按数据覆盖范围夹取过（只对首次加载生效，用户改选后不再干预） */
let rangeInited = false;

/** 默认窗口起点若早于现存最早数据，则提升到最早数据，避免打开页面即落在空区间 */
function clampInitialRange() {
  if (rangeInited || !coverage.earliestTime) return;
  rangeInited = true;
  const defaultStart = dayjs().subtract(24, "hour");
  if (dayjs(coverage.earliestTime).isAfter(defaultStart)) {
    timeRange.value = [dayjs(coverage.earliestTime).format(TIME_FORMAT), dayjs().format(TIME_FORMAT)];
  }
}

/** 筛选条件（空串=不限） */
const modelId = ref("");
const scene = ref("");

/** 读场景文案（与查询方案场景保持一致） */
const sceneOptions = [
  { value: "LIST", label: "列表" },
  { value: "EXPORT", label: "导出" },
  { value: "BY_IDS", label: "按标识" },
  { value: "LOOKUP", label: "选择器" },
  { value: "AGGREGATE", label: "聚合" }
];
const sceneLabelMap: Record<string, string> = Object.fromEntries(sceneOptions.map(item => [item.value, item.label]));

/** 模型选项：接口不可用时保持空，模型列回退展示模型ID */
const modelOptions = ref<BizQueryMonitorModelOption[]>([]);
const modelNameMap = computed(() => {
  const map = new Map<string, string>();
  modelOptions.value.forEach(item => map.set(item.modelId, item.modelName || item.modelCode || item.modelId));
  return map;
});

/** 汇总行 */
const summaryItems = ref<BizQueryMonitorItem[]>([]);

/** 计算监控行（按模型/字段/阶段聚合留痕） */
const calcItems = ref<BizCalcMonitorItem[]>([]);

/** 计算触发阶段文案 */
const stageOptions = [
  { value: "TRIAL", label: "试算" },
  { value: "SUBMIT", label: "提交" },
  { value: "TASK_SAVE", label: "办理保存" },
  { value: "APPLY", label: "审批回存" },
  { value: "IMPORT", label: "导入" },
  { value: "RECALC", label: "单条重算" }
];
const stageLabelMap: Record<string, string> = Object.fromEntries(stageOptions.map(item => [item.value, item.label]));

/** 模型下拉选项：接口选项 + 汇总结果中出现的模型（接口缺失时也能筛选） */
const modelSelectOptions = computed(() => {
  const options = modelOptions.value.map(item => ({
    value: item.modelId,
    label: item.modelName || item.modelCode || item.modelId
  }));
  const known = new Set(options.map(item => item.value));
  summaryItems.value.forEach(item => {
    if (!item.modelId || known.has(item.modelId)) return;
    known.add(item.modelId);
    options.push({ value: item.modelId, label: item.modelId });
  });
  return options;
});

/** 脚本版本分布行：按 scriptId + scriptVersion 二次聚合（模型直查行无 scriptId，不参与） */
interface VersionStat {
  scriptId: string;
  scriptVersion?: number;
  calls: number;
  failures: number;
}

const versionRows = computed<VersionStat[]>(() => {
  const map = new Map<string, VersionStat>();
  summaryItems.value.forEach(item => {
    if (!item.scriptId) return;
    const key = `${item.scriptId}#${item.scriptVersion ?? ""}`;
    const stat = map.get(key);
    if (stat) {
      stat.calls += Number(item.calls) || 0;
      stat.failures += Number(item.failures) || 0;
      return;
    }
    map.set(key, {
      scriptId: item.scriptId,
      scriptVersion: item.scriptVersion,
      calls: Number(item.calls) || 0,
      failures: Number(item.failures) || 0
    });
  });
  return Array.from(map.values()).sort((a, b) => b.calls - a.calls);
});

function modelLabel(id: string): string {
  return modelNameMap.value.get(id) || id || "—";
}

function sceneText(sceneValue: string): string {
  return sceneLabelMap[sceneValue] ?? sceneValue ?? "—";
}

function stageText(stageValue: string): string {
  return stageLabelMap[stageValue] ?? stageValue ?? "—";
}

/** 计算失败率（百分比数值；调用量为 0 时按 0 展示） */
function failRate(callsValue: unknown, failuresValue: unknown): number {
  const calls = Number(callsValue) || 0;
  const failures = Number(failuresValue) || 0;
  return calls === 0 ? 0 : (failures / calls) * 100;
}

function formatInt(value: unknown): string {
  const num = Number(value);
  return Number.isFinite(num) ? num.toLocaleString("zh-CN") : "0";
}

function formatMs(value: unknown): string {
  const num = Number(value);
  return `${Number.isFinite(num) ? Math.round(num * 10) / 10 : 0} ms`;
}

/** 比率按 0~1 的比值换算为百分比展示（后端 errorRate/timeoutRate 为 0~1 比值） */
function formatRate(value: unknown): string {
  const num = Number(value);
  return `${Number.isFinite(num) ? (num * 100).toFixed(2) : "0.00"}%`;
}

const intFormatter = (_row: unknown, _column: unknown, value: unknown) => formatInt(value);
const msFormatter = (_row: unknown, _column: unknown, value: unknown) => formatMs(value);
const rateFormatter = (_row: unknown, _column: unknown, value: unknown) => formatRate(value);

/** 调用汇总列：模型/场景沿用原文案映射，数值列沿用原格式化口径 */
const summaryColumns = reactive<ColumnProps<BizQueryMonitorItem>[]>([
  { prop: "modelId", label: "模型", minWidth: 160, render: scope => modelLabel(scope.row.modelId) },
  { prop: "scene", label: "场景", width: 90, render: scope => sceneText(scope.row.scene) },
  { prop: "calls", label: "调用量", width: 96, formatter: intFormatter },
  { prop: "failures", label: "失败", width: 80, formatter: intFormatter },
  { prop: "timeoutRate", label: "超时率", width: 92, formatter: rateFormatter },
  { prop: "slowCalls", label: "慢查询", width: 90, formatter: intFormatter },
  { prop: "overflowCalls", label: "触顶", width: 80, formatter: intFormatter },
  { prop: "avgMs", label: "平均耗时", width: 102, formatter: msFormatter },
  { prop: "p95Ms", label: "P95", width: 96, formatter: msFormatter },
  { prop: "maxMs", label: "最大耗时", width: 102, formatter: msFormatter },
  { prop: "errorRate", label: "错误率", width: 92, formatter: rateFormatter }
]);

/** 脚本版本分布列 */
const versionColumns = reactive<ColumnProps<VersionStat>[]>([
  { prop: "scriptId", label: "脚本ID", minWidth: 180 },
  {
    prop: "scriptVersion",
    label: "版本",
    width: 100,
    render: scope => (scope.row.scriptVersion == null ? "—" : String(scope.row.scriptVersion))
  },
  { prop: "calls", label: "调用量", width: 110, formatter: intFormatter },
  { prop: "failures", label: "失败数", width: 110, formatter: intFormatter }
]);

/** 计算监控列 */
const calcColumns = reactive<ColumnProps<BizCalcMonitorItem>[]>([
  { prop: "modelId", label: "模型", minWidth: 160, render: scope => modelLabel(scope.row.modelId) },
  { prop: "fieldKey", label: "计算字段", minWidth: 140 },
  { prop: "stage", label: "阶段", width: 96, render: scope => stageText(scope.row.stage) },
  { prop: "calls", label: "计算次数", width: 100, formatter: intFormatter },
  { prop: "failures", label: "失败", width: 80, formatter: intFormatter },
  {
    prop: "failRate",
    label: "失败率",
    width: 92,
    render: scope => formatRate(failRate(scope.row.calls, scope.row.failures))
  },
  { prop: "avgMs", label: "平均耗时", width: 102, formatter: msFormatter },
  { prop: "maxMs", label: "最大耗时", width: 102, formatter: msFormatter }
]);

/** 组装汇总请求：空条件不下发，交给后端按默认口径（最近 24 小时）统计 */
function buildRequest(): ReqBizQueryMonitor {
  const request: ReqBizQueryMonitor = {};
  if (timeRange.value && timeRange.value.length === 2) {
    request.startTime = timeRange.value[0];
    request.endTime = timeRange.value[1];
  }
  if (modelId.value) request.modelId = modelId.value;
  if (scene.value) request.scene = scene.value;
  return request;
}

async function loadSummary() {
  if (summaryTableRef.value) summaryTableRef.value.loading = true;
  try {
    const { data } = await bizQueryMonitorApi().getSummary(buildRequest());
    summaryItems.value = data?.items ?? [];
    coverage.earliestTime = data?.earliestTime ?? "";
    coverage.latestTime = data?.latestTime ?? "";
    clampInitialRange();
  } finally {
    if (summaryTableRef.value) summaryTableRef.value.loading = false;
  }
}

/** 计算监控请求：时间窗与模型口径同调用汇总，场景对计算留痕不适用 */
async function loadCalcSummary() {
  if (calcTableRef.value) calcTableRef.value.loading = true;
  try {
    const request = buildRequest();
    delete request.scene;
    const { data } = await bizQueryMonitorApi().getCalcSummary(request);
    calcItems.value = data ?? [];
  } finally {
    if (calcTableRef.value) calcTableRef.value.loading = false;
  }
}

/** 刷新：调用汇总与计算监控一起重取 */
function refresh() {
  loadSummary();
  loadCalcSummary();
}

/** 模型选项为可选接口：失败/未提供时降级为模型ID展示，不影响汇总查询 */
async function loadModelOptions() {
  try {
    const { data } = await bizQueryMonitorApi().getModelOptions();
    modelOptions.value = data ?? [];
  } catch {
    modelOptions.value = [];
  }
}

// 筛选变化自动重新统计（时间范围/模型/场景）
watch([timeRange, modelId, scene], () => loadSummary(), { deep: true });
// 计算监控不含场景维度，仅时间范围与模型变化时重取
watch([timeRange, modelId], () => loadCalcSummary(), { deep: true });

onMounted(() => {
  loadModelOptions();
  loadSummary();
  loadCalcSummary();
});
</script>

<style lang="scss" scoped>
.monitor-wrapper {
  flex-direction: column;
  gap: var(--element-spacing);
  overflow-y: auto;
}

.monitor-head {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;

  .head-title {
    font-size: 18px;
    font-weight: bold;
    color: var(--el-color-info-dark-2);
    letter-spacing: 0.5px;
  }

  .head-desc {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.monitor-filter {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;

  .filter-range {
    flex: 0 1 380px;
    min-width: 260px;
    max-width: 100%;
  }

  .filter-model {
    flex: 0 1 220px;
    min-width: 160px;
  }

  .filter-scene {
    flex: 0 1 160px;
    min-width: 120px;
  }
}

.table-card {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  min-height: 180px;
  min-width: 0;

  .card-title {
    flex: none;
    margin-bottom: 8px;
    font-size: 15px;
    font-weight: bold;
    color: var(--el-color-info-dark-2);
    letter-spacing: 0.5px;
  }

  /* 三张表平分页面高度：ProTable 撑满卡片剩余空间，表头固定、表体在表格内部滚动 */
  :deep(.pro-table-wrapper) {
    flex: 1;
    min-height: 0;
  }

  :deep(.table-main) {
    height: auto;
    min-height: 0;
  }
}
</style>
