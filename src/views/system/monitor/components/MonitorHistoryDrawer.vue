<template>
  <el-drawer
    v-model="visible"
    title="系统监控历史数据"
    size="76%"
    destroy-on-close
    :close-on-click-modal="false"
    @closed="onClosed"
  >
    <div class="history-body">
      <div class="filter-bar">
        <el-select v-model="nodeId" class="node-select" placeholder="选择节点">
          <el-option
            v-for="item in snapshots"
            :key="item.nodeId"
            :label="nodeLabel(item)"
            :value="nodeValue(item)"
          />
        </el-select>
        <el-date-picker
          v-model="range"
          type="datetimerange"
          value-format="YYYY-MM-DD HH:mm:ss"
          start-placeholder="开始时间"
          end-placeholder="结束时间"
          :shortcuts="shortcuts"
          :default-time="defaultTime"
        />
        <el-button type="primary" icon="Search" :loading="seriesLoading" @click="search">查询</el-button>
        <span class="filter-tip">曲线由服务端按时间桶聚合，最长返回 720 个点</span>
      </div>

      <div v-loading="seriesLoading" class="chart-grid">
        <div class="chart-card">
          <div class="chart-title">资源使用率</div>
          <ECharts v-if="chartPoints.length" :option="resourceOption" :height="240" />
          <div v-else class="chart-empty">所选时间范围无数据</div>
        </div>
        <div class="chart-card">
          <div class="chart-title">内存分布</div>
          <ECharts v-if="chartPoints.length" :option="memoryOption" :height="240" />
          <div v-else class="chart-empty">所选时间范围无数据</div>
        </div>
        <div class="chart-card">
          <div class="chart-title">GC 次数与耗时（每点为相邻采样间的增量，含 Full GC）</div>
          <ECharts v-if="chartPoints.length" :option="gcOption" :height="240" />
          <div v-else class="chart-empty">所选时间范围无数据</div>
        </div>
      </div>

      <div class="table-block">
        <div class="chart-title">采样明细</div>
        <ProTable
          ref="historyTableRef"
          :columns="sampleColumns"
          :request-api="fetchSamples"
          :page-size="20"
          :show-search="false"
          :tool-button="false"
          height="360"
          size="small"
        />
      </div>
    </div>
  </el-drawer>
</template>

<script lang="ts" setup>
import { computed, reactive, ref } from "vue";
import dayjs from "dayjs";
import ECharts from "@/components/ECharts/index.vue";
import type { ECOption } from "@/components/ECharts/config";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { monitorApi } from "@/api/modules/system/monitor";
import { buildGcOption, buildMemoryOption, buildResourceOption } from "../monitorChart";
import { formatBytes, pct, toChartPoint, toNumber } from "../monitorFormat";

defineOptions({ name: "MonitorHistoryDrawer" });

const props = defineProps<{ snapshots: MonitorSnapshot[] }>();
const emit = defineEmits<{ (e: "closed"): void }>();

const visible = ref(false);
const nodeId = ref<number>();
const range = ref<[string, string]>();
const series = ref<MonitorSeriesPoint[]>([]);
const seriesLoading = ref(false);
/** 采样明细表实例（服务端分页由 ProTable 接管） */
const historyTableRef = ref<ProTableInstance>();

const defaultTime: [Date, Date] = [new Date(2000, 0, 1, 0, 0, 0), new Date(2000, 0, 1, 23, 59, 59)];

const shortcuts = [
  { text: "最近1小时", value: () => [dayjs().subtract(1, "hour").toDate(), dayjs().toDate()] },
  { text: "最近6小时", value: () => [dayjs().subtract(6, "hour").toDate(), dayjs().toDate()] },
  { text: "最近24小时", value: () => [dayjs().subtract(1, "day").toDate(), dayjs().toDate()] },
  { text: "最近7天", value: () => [dayjs().subtract(7, "day").toDate(), dayjs().toDate()] }
];

const nodeLabel = (item: MonitorSnapshot): string => {
  const host = item.hostName || `节点${item.nodeId ?? "-"}`;
  const base = item.nodeIp ? `${host}（${item.nodeIp}）` : host;
  return item.nodeKey ? `${base} · ${item.nodeKey}` : base;
};

const nodeValue = (item: MonitorSnapshot): number => Number(item.nodeId ?? 0);

const nodeText = (row: MonitorSample): string => {
  const host = row.hostName || `节点${row.nodeId ?? "-"}`;
  return row.nodeIp ? `${host}（${row.nodeIp}）` : host;
};

/** 采样明细列：数值与容量按原文字口径渲染，列对齐沿用 ProTable 默认居中 */
const sampleColumns = reactive<ColumnProps<MonitorSample>[]>([
  { prop: "time", label: "采样时间", width: 170 },
  { prop: "nodeId", label: "节点", width: 180, render: scope => nodeText(scope.row) },
  { prop: "cpuUsage", label: "CPU", width: 90, render: scope => `${pct(scope.row.cpuUsage)}%` },
  { prop: "memUsage", label: "内存", width: 90, render: scope => `${pct(scope.row.memUsage)}%` },
  { prop: "diskUsage", label: "磁盘", width: 90, render: scope => `${pct(scope.row.diskUsage)}%` },
  { prop: "procCpu", label: "进程CPU", width: 100, render: scope => `${pct(scope.row.procCpu)}%` },
  { prop: "heapUsed", label: "堆已用", width: 110, render: scope => formatBytes(scope.row.heapUsed) },
  { prop: "nonHeapUsed", label: "非堆已用", width: 110, render: scope => formatBytes(scope.row.nonHeapUsed) },
  { prop: "metaspaceUsed", label: "元空间", width: 110, render: scope => formatBytes(scope.row.metaspaceUsed) },
  { prop: "gcCount", label: "累计GC次数", width: 110, render: scope => String(toNumber(scope.row.gcCount)) },
  { prop: "gcTime", label: "累计GC耗时", width: 110, render: scope => `${toNumber(scope.row.gcTime)} ms` },
  {
    prop: "oldGcCount",
    label: "累计Full GC次数",
    width: 130,
    render: scope => (scope.row.oldGcCount == null ? "—" : String(scope.row.oldGcCount))
  },
  {
    prop: "oldGcTime",
    label: "累计Full GC耗时",
    width: 140,
    render: scope => (scope.row.oldGcTime == null ? "—" : `${scope.row.oldGcTime} ms`)
  },
  { prop: "threadCount", label: "线程数", width: 90, render: scope => String(toNumber(scope.row.threadCount)) },
  { prop: "classLoaded", label: "已加载类", width: 100, render: scope => String(toNumber(scope.row.classLoaded)) }
]);

const chartPoints = computed(() => series.value.map((item, index) => toChartPoint(item, series.value[index - 1])));
const resourceOption = computed<ECOption>(() => buildResourceOption(chartPoints.value));
const memoryOption = computed<ECOption>(() => buildMemoryOption(chartPoints.value));
const gcOption = computed<ECOption>(() => buildGcOption(chartPoints.value));

const loadSeries = async () => {
  if (nodeId.value == null || !range.value?.length) return;
  seriesLoading.value = true;
  try {
    const { data } = await monitorApi().historySeries({ nodeId: nodeId.value, time: [...range.value] });
    series.value = data ?? [];
  } finally {
    seriesLoading.value = false;
  }
};

/** 采样明细分页请求：节点与时间范围取当前筛选条件（翻页时只换页码，口径不变） */
const fetchSamples = async (params: { pageNum: number; pageSize: number }) => {
  if (nodeId.value == null) return { data: { data: [], total: 0 } };
  return monitorApi().historyList({
    nodeId: nodeId.value,
    time: range.value ? [...range.value] : undefined,
    pageNum: params.pageNum,
    pageSize: params.pageSize
  });
};

/** 查询：曲线重取，明细回到第一页重新请求 */
const search = () => {
  loadSeries();
  const table = historyTableRef.value;
  if (!table) return;
  table.pageable.pageNum = 1;
  table.getTableList();
};

const open = (defaultNodeId?: number) => {
  nodeId.value = defaultNodeId ?? props.snapshots[0]?.nodeId;
  range.value = [dayjs().subtract(1, "hour").format("YYYY-MM-DD HH:mm:ss"), dayjs().format("YYYY-MM-DD HH:mm:ss")];
  series.value = [];
  visible.value = true;
  // 明细表随抽屉内容重建，挂载后按当前筛选自动请求第一页
  search();
};

/** 关闭即清空数据，图表随 destroy-on-close 卸载并释放实例 */
const onClosed = () => {
  series.value = [];
  emit("closed");
};

defineExpose({ open });
</script>

<style lang="scss" scoped>
.history-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;

  .node-select {
    width: 240px;
  }

  .filter-tip {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.chart-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(360px, 1fr));
  gap: 12px;
}

.chart-card {
  min-width: 0;
  padding: 8px 12px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.chart-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: bold;
  color: var(--el-color-info-dark-2);
}

.chart-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 240px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.table-block {
  display: flex;
  flex-direction: column;
  gap: 8px;

  /* 表格固定 360px 高，容器随内容排布，避免全局满高样式把分页条裁掉 */
  :deep(.pro-table-wrapper),
  :deep(.table-main) {
    height: auto;
    overflow: visible;
  }

  :deep(.el-table) {
    flex: none;
  }
}
</style>
