<template>
  <div class="main-box stat-wrapper">
    <div class="card stat-head">
      <span class="head-title">运行统计</span>
      <span class="head-desc">
        按任务开始时间统计；成功率 = 成功 / 已结束任务，执行中不计入分母；单次统计超出上限时请缩小时间范围。
      </span>
    </div>

    <div class="card stat-filter">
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
      <el-select v-model="sceneKey" class="filter-scene" placeholder="全部场景" filterable clearable :value-on-clear="''">
        <el-option v-for="item in sceneOptions" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
      <el-button icon="Refresh" :loading="loading" @click="loadStats">刷新</el-button>
    </div>

    <div class="stat-cards">
      <div v-for="card in metricCards" :key="card.label" class="card stat-card">
        <span class="stat-card__label">{{ card.label }}</span>
        <span class="stat-card__value">{{ card.value }}</span>
        <span class="stat-card__hint">{{ card.hint }}</span>
      </div>
    </div>

    <div class="stat-tables">
      <div class="card table-card">
        <div class="card-title">状态分布</div>
        <ProTable
          :columns="statusColumns"
          :data="stats.statusStats"
          height="100%"
          :pagination="false"
          :show-search="false"
          size="small"
          stripe
          :tool-button="['setting']"
        >
          <template #empty>
            <el-empty description="所选条件下暂无生成任务" :image-size="80" />
          </template>
        </ProTable>
      </div>

      <div class="card table-card">
        <div class="card-title">场景分布</div>
        <ProTable
          :columns="sceneColumns"
          :data="stats.sceneStats"
          height="100%"
          :pagination="false"
          :show-search="false"
          size="small"
          stripe
          :tool-button="['setting']"
        >
          <template #empty>
            <el-empty description="所选条件下暂无生成任务" :image-size="80" />
          </template>
        </ProTable>
      </div>

      <div class="card table-card">
        <div class="card-title">失败归因分布</div>
        <ProTable
          :columns="failColumns"
          :data="stats.failStats"
          height="100%"
          :pagination="false"
          :show-search="false"
          size="small"
          stripe
          :tool-button="['setting']"
        >
          <template #empty>
            <el-empty description="所选条件下暂无失败归因" :image-size="80" />
          </template>
        </ProTable>
      </div>

      <div class="card table-card table-card--wide">
        <div class="card-title">按天趋势</div>
        <ProTable
          :columns="dailyColumns"
          :data="stats.dailyStats"
          height="100%"
          :pagination="false"
          :show-search="false"
          size="small"
          stripe
          :tool-button="['setting']"
        >
          <template #empty>
            <el-empty description="所选条件下暂无按天数据" :image-size="80" />
          </template>
        </ProTable>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import dayjs from "dayjs";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps } from "@/components/ProTable/interface";
import { aiGenApi, type AiRunStats, type AiRunStatsDaily, type AiRunStatsFail, type AiRunStatsParams, type AiRunStatsScene, type AiRunStatsStatus } from "@/ai/api";
import type { AiFailCategory, AiRunStatus } from "@/ai/core/types";

defineOptions({ name: "AiRunStat" });

const TIME_FORMAT = "YYYY-MM-DD HH:mm:ss";

/** 状态文案 */
const statusLabelMap: Record<AiRunStatus, string> = {
  RUNNING: "执行中",
  SUCCEEDED: "正常结束",
  FAILED: "失败",
  INTERRUPTED: "已中断",
  TIMEOUT: "超时"
};

/** 失败归因文案 */
const failLabelMap: Record<AiFailCategory, string> = {
  MODEL: "模型侧",
  TOOL: "工具侧",
  VALIDATE: "校验未通过",
  PLATFORM: "平台边界",
  BUDGET: "预算耗尽"
};

/** 统计结果（接口未返回时用空值兜底，避免模板取值报错） */
const stats = ref<AiRunStats>({
  summary: {
    total: 0,
    running: 0,
    succeeded: 0,
    failed: 0,
    timeout: 0,
    interrupted: 0,
    successRate: 0,
    avgSteps: 0,
    avgDurationMs: 0,
    inputTokens: 0,
    outputTokens: 0
  },
  statusStats: [],
  sceneStats: [],
  failStats: [],
  dailyStats: []
});
const loading = ref(false);

/** 时间范围（默认最近 7 天；清空后由后端按默认窗口统计） */
const timeRange = ref<[string, string] | null>([
  dayjs().subtract(7, "day").format(TIME_FORMAT),
  dayjs().format(TIME_FORMAT)
]);

/** 时间快捷项 */
const timeShortcuts = [
  { text: "最近 24 小时", value: () => [dayjs().subtract(24, "hour").toDate(), new Date()] },
  { text: "最近 7 天", value: () => [dayjs().subtract(7, "day").toDate(), new Date()] },
  { text: "最近 30 天", value: () => [dayjs().subtract(30, "day").toDate(), new Date()] }
];

/** 不允许选择未来日期 */
const disabledDate = (date: Date) => dayjs(date).isAfter(dayjs(), "day");

/** 场景筛选（空串=全部） */
const sceneKey = ref("");
const sceneOptions = ref<{ value: string; label: string }[]>([]);

/** 统一把后端可能为字符串的数值转为数字 */
function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatInt(value: unknown): string {
  return num(value).toLocaleString("zh-CN");
}

function formatRate(value: unknown): string {
  return `${(num(value) * 100).toFixed(1)}%`;
}

function formatSteps(value: unknown): string {
  return num(value).toFixed(1);
}

function formatDuration(value: unknown): string {
  const ms = num(value);
  if (ms < 1) return "0 ms";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  return `${(ms / 60_000).toFixed(1)} min`;
}

const intFormatter = (_row: unknown, _column: unknown, value: unknown) => formatInt(value);
const rateFormatter = (_row: unknown, _column: unknown, value: unknown) => formatRate(value);
const stepsFormatter = (_row: unknown, _column: unknown, value: unknown) => formatSteps(value);
const durationFormatter = (_row: unknown, _column: unknown, value: unknown) => formatDuration(value);

const statusText = (status: AiRunStatus): string => statusLabelMap[status] ?? status;
const failText = (category: AiFailCategory): string => failLabelMap[category] ?? category;
const sceneText = (key: string): string => sceneOptions.value.find(item => item.value === key)?.label ?? (key || "—");

/** 指标卡：沿用总览口径，执行中不计入成功率分母 */
const metricCards = computed(() => {
  const summary = stats.value.summary;
  return [
    {
      label: "任务总数",
      value: formatInt(summary.total),
      hint: `成功 ${formatInt(summary.succeeded)} ｜ 失败 ${formatInt(summary.failed)} ｜ 执行中 ${formatInt(summary.running)}`
    },
    {
      label: "成功率",
      value: formatRate(summary.successRate),
      hint: `分母为已结束任务；超时 ${formatInt(summary.timeout)} ｜ 中断 ${formatInt(summary.interrupted)}`
    },
    {
      label: "平均步数",
      value: formatSteps(summary.avgSteps),
      hint: "全部任务的步骤数均值"
    },
    {
      label: "平均耗时",
      value: formatDuration(summary.avgDurationMs),
      hint: `Token 输入 ${formatInt(summary.inputTokens)} / 输出 ${formatInt(summary.outputTokens)}`
    }
  ];
});

const statusColumns = reactive<ColumnProps<AiRunStatsStatus>[]>([
  { prop: "status", label: "状态", minWidth: 120, render: scope => statusText(scope.row.status) },
  { prop: "count", label: "任务数", width: 100, formatter: intFormatter },
  { prop: "rate", label: "占比", width: 100, formatter: rateFormatter }
]);

const sceneColumns = reactive<ColumnProps<AiRunStatsScene>[]>([
  { prop: "sceneKey", label: "场景", minWidth: 160, render: scope => sceneText(scope.row.sceneKey) },
  { prop: "count", label: "任务数", width: 90, formatter: intFormatter },
  { prop: "succeeded", label: "成功数", width: 90, formatter: intFormatter },
  { prop: "successRate", label: "成功率", width: 100, formatter: rateFormatter },
  { prop: "avgSteps", label: "平均步数", width: 100, formatter: stepsFormatter },
  { prop: "avgDurationMs", label: "平均耗时", width: 110, formatter: durationFormatter }
]);

const failColumns = reactive<ColumnProps<AiRunStatsFail>[]>([
  { prop: "failCategory", label: "失败分类", minWidth: 140, render: scope => failText(scope.row.failCategory) },
  { prop: "count", label: "任务数", width: 100, formatter: intFormatter },
  { prop: "rate", label: "占失败任务", width: 110, formatter: rateFormatter }
]);

const dailyColumns = reactive<ColumnProps<AiRunStatsDaily>[]>([
  { prop: "day", label: "日期", minWidth: 120 },
  { prop: "total", label: "任务数", width: 100, formatter: intFormatter },
  { prop: "succeeded", label: "成功数", width: 100, formatter: intFormatter },
  { prop: "failed", label: "失败数", width: 100, formatter: intFormatter },
  { prop: "successRate", label: "成功率", width: 110, formatter: rateFormatter },
  { prop: "avgDurationMs", label: "平均耗时", width: 120, formatter: durationFormatter }
]);

/** 组装统计请求：空条件不下发，交给后端默认口径 */
function buildRequest(): AiRunStatsParams {
  const request: AiRunStatsParams = {};
  if (timeRange.value && timeRange.value.length === 2) {
    request.startTime = timeRange.value[0];
    request.endTime = timeRange.value[1];
  }
  if (sceneKey.value) request.sceneKey = sceneKey.value;
  return request;
}

async function loadStats() {
  loading.value = true;
  try {
    const { data } = await aiGenApi().runStats(buildRequest());
    if (data) stats.value = data;
  } catch {
    // 全局拦截器已提示
  } finally {
    loading.value = false;
  }
}

/** 场景下拉：包含已停用场景，便于回看历史任务 */
async function loadSceneOptions() {
  try {
    const { data } = await aiGenApi().sceneList({ pageNum: 1, pageSize: 500 });
    sceneOptions.value = (data?.data ?? []).map(item => ({
      value: item.sceneKey,
      label: item.name ? `${item.name}（${item.sceneKey}）` : item.sceneKey
    }));
  } catch {
    sceneOptions.value = [];
  }
}

watch([timeRange, sceneKey], () => loadStats(), { deep: true });

onMounted(() => {
  loadSceneOptions();
  loadStats();
});
</script>

<style lang="scss" scoped>
.stat-wrapper {
  flex-direction: column;
  gap: var(--element-spacing);
  overflow-y: auto;
}

.stat-head {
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

.stat-filter {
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

  .filter-scene {
    flex: 0 1 240px;
    min-width: 160px;
  }
}

.stat-cards {
  display: grid;
  flex: none;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--element-spacing);
}

.stat-card {
  display: flex;
  flex-direction: column;
  gap: 4px;

  &__label {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__value {
    font-size: 24px;
    font-weight: 600;
    line-height: 1.2;
    color: var(--el-color-info-dark-2);
  }

  &__hint {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.stat-tables {
  display: grid;
  flex: 1 1 0;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--element-spacing);
  min-height: 360px;
}

.table-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 260px;

  .card-title {
    flex: none;
    margin-bottom: 8px;
    font-size: 15px;
    font-weight: bold;
    color: var(--el-color-info-dark-2);
    letter-spacing: 0.5px;
  }

  :deep(.pro-table-wrapper) {
    flex: 1;
    min-height: 0;
  }

  :deep(.table-main) {
    height: auto;
    min-height: 0;
  }
}

.table-card--wide {
  grid-column: 1 / -1;
}

@media (max-width: 1200px) {
  .stat-cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .stat-tables {
    grid-template-columns: minmax(0, 1fr);
  }

  .table-card--wide {
    grid-column: auto;
  }
}
</style>
