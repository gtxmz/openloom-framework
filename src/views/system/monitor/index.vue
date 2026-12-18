<template>
  <div class="main-box monitor-page">
    <!-- 工具栏：节点切换 / 数据新鲜度 / 轮询控制 / 历史入口 -->
    <div class="card monitor-toolbar">
      <div class="toolbar-left">
        <span class="head-title">系统监控</span>
        <el-select
          v-model="selectedNodeId"
          class="node-select"
          placeholder="选择节点"
          :disabled="snapshots.length <= 1"
          @change="onNodeChange"
        >
          <el-option v-for="item in snapshots" :key="item.nodeId" :label="nodeLabel(item)" :value="nodeValue(item)" />
        </el-select>
        <span class="sample-time">采样于 {{ sampleClock }}</span>
        <el-tag v-if="lagSeconds > LAG_WARN_SECONDS" size="small" effect="light" type="warning">
          数据滞后 {{ lagSeconds }} 秒
        </el-tag>
      </div>
      <div class="toolbar-right">
        <el-tag size="small" effect="plain" :type="polling ? 'success' : 'info'">
          {{ polling ? "自动刷新中（5秒）" : "已暂停" }}
        </el-tag>
        <el-button :icon="polling ? 'VideoPause' : 'VideoPlay'" @click="togglePolling">
          {{ polling ? "暂停" : "继续" }}
        </el-button>
        <el-button icon="Refresh" :loading="loading" @click="load">刷新</el-button>
        <el-button icon="Tickets" @click="openHistory">历史</el-button>
        <el-button icon="QuestionFilled" @click="openGuide">说明</el-button>
      </div>
    </div>

    <el-alert
      v-if="!enabled && loaded"
      class="monitor-alert"
      type="warning"
      :closable="false"
      show-icon
      title="系统监控采集未启用"
      description="配置项 openloom.monitor.enabled 当前为 false：后端已停止采样与落库，页面不会更新；保存配置后立即生效。"
    />

    <!-- 指标卡 -->
    <div class="metric-grid">
      <!-- CPU -->
      <div class="card metric-card">
        <div class="metric-head">
          <span class="metric-title">CPU</span>
          <span class="metric-sub">{{ detail?.system?.cpuCores ?? snapshot?.cpuCores ?? "—" }} 逻辑核</span>
        </div>
        <div class="metric-body cpu-body">
          <el-progress
            type="dashboard"
            :percentage="pct(snapshot?.cpuUsage)"
            :width="112"
            :stroke-width="10"
            :color="usageColor(pct(snapshot?.cpuUsage))"
          />
          <div class="metric-facts">
            <div>
              <span>1分钟负载</span>
              <b>{{ snapshot?.loadAvg ?? "—" }}</b>
            </div>
            <div>
              <span>每核使用率</span>
              <el-tooltip class="core-tip" effect="dark" placement="top" popper-class="monitor-core-tip" :content="coreTip">
                <b class="link-text">查看明细</b>
              </el-tooltip>
            </div>
          </div>
        </div>
      </div>

      <!-- 系统内存 -->
      <div class="card metric-card">
        <div class="metric-head">
          <span class="metric-title">系统内存</span>
          <span class="metric-sub">{{ formatBytes(snapshot?.memTotal) }}</span>
        </div>
        <div class="metric-body">
          <el-progress
            :percentage="pct(snapshot?.memUsage)"
            :stroke-width="14"
            :color="usageColor(pct(snapshot?.memUsage))"
          />
          <div class="metric-facts">
            <div>
              <span>已用</span>
              <b>{{ formatBytes(snapshot?.memUsed) }}</b>
            </div>
            <div>
              <span>交换区</span>
              <b>{{ formatBytes(snapshot?.swapUsed) }} / {{ formatBytes(snapshot?.swapTotal) }}</b>
            </div>
          </div>
        </div>
      </div>

      <!-- 磁盘 -->
      <div class="card metric-card">
        <div class="metric-head">
          <span class="metric-title">磁盘</span>
          <el-tag v-if="diskStale" size="small" effect="light" type="warning">数据陈旧</el-tag>
          <span class="metric-sub">采集于 {{ diskTimeText }}</span>
        </div>
        <div class="metric-body">
          <el-progress
            :percentage="pct(snapshot?.diskUsage)"
            :stroke-width="14"
            :color="usageColor(pct(snapshot?.diskUsage))"
          />
          <div class="metric-facts">
            <div>
              <span>已用</span>
              <b>{{ formatBytes(snapshot?.diskUsed) }}</b>
            </div>
            <div>
              <span>总容量</span>
              <b>{{ formatBytes(snapshot?.diskTotal) }}</b>
            </div>
          </div>
          <el-collapse v-if="(detail?.disks?.length ?? 0) > 0" class="disk-collapse">
            <el-collapse-item :title="`各磁盘明细（${detail?.disks?.length} 个）`" name="disks">
              <div v-for="disk in detail?.disks" :key="disk.name" class="disk-row">
                <span class="disk-name" :title="disk.name">{{ disk.name }}</span>
                <el-progress
                  class="disk-bar"
                  :percentage="pct(disk.usage)"
                  :stroke-width="6"
                  :show-text="false"
                  :color="usageColor(pct(disk.usage))"
                />
                <span class="disk-num">{{ formatBytes(disk.used) }} / {{ formatBytes(disk.total) }}</span>
              </div>
            </el-collapse-item>
          </el-collapse>
          <div v-else class="metric-tip">磁盘数据采集中，磁盘按分钟异步采集</div>
        </div>
      </div>

      <!-- 应用进程 -->
      <div class="card metric-card">
        <div class="metric-head">
          <span class="metric-title">应用进程</span>
          <span class="metric-sub">PID {{ snapshot?.pid ?? "—" }}</span>
        </div>
        <div class="metric-body">
          <div class="big-value">
            <span class="big-num">{{ pct(snapshot?.procCpu) }}<i>%</i></span>
            <span class="big-label">进程 CPU</span>
          </div>
          <div class="metric-facts">
            <div>
              <span>常驻内存</span>
              <b>{{ formatBytes(snapshot?.procRss) }}</b>
            </div>
            <div>
              <span>启动时间</span>
              <b>{{ formatDateTime(snapshot?.procStartTime) }}</b>
            </div>
            <div>
              <span>JVM 运行</span>
              <b>{{ formatDuration(snapshot?.jvmUptime) }}</b>
            </div>
          </div>
        </div>
      </div>

      <!-- JVM 堆 -->
      <div class="card metric-card">
        <div class="metric-head">
          <span class="metric-title">JVM 堆内存</span>
          <span class="metric-sub">上限 {{ formatBytes(snapshot?.heapMax) }}</span>
        </div>
        <div class="metric-body">
          <el-progress :percentage="heapUsage" :stroke-width="14" :color="usageColor(heapUsage)" />
          <div class="metric-facts">
            <div>
              <span>已用</span>
              <b>{{ formatBytes(snapshot?.heapUsed) }}</b>
            </div>
            <div>
              <span>已提交</span>
              <b>{{ formatBytes(snapshot?.heapCommitted) }}</b>
            </div>
          </div>
        </div>
      </div>

      <!-- 非堆与元空间 -->
      <div class="card metric-card">
        <div class="metric-head">
          <span class="metric-title">非堆内存</span>
          <span class="metric-sub">{{ formatBytes(snapshot?.nonHeapUsed) }}</span>
        </div>
        <div class="metric-body">
          <div class="metric-facts">
            <div>
              <span>
                元空间
                <el-tooltip
                  placement="top"
                  popper-class="monitor-tip-popper"
                  content="包含类元数据与运行时脚本的编译产物。脚本按记录分代，改脚本只替换该脚本旧代，旧代在 GC 后卸载；台阶应随 GC 回落，长期不回落才需排查。详见「说明 → 平台脚本与元空间」。"
                >
                  <el-icon class="tip-icon"><QuestionFilled /></el-icon>
                </el-tooltip>
              </span>
              <b>{{ metaspaceText }}</b>
            </div>
            <div>
              <span>代码缓存</span>
              <b>{{ formatBytes(codeCache?.used) }}</b>
            </div>
            <div>
              <span>压缩类空间</span>
              <b>{{ formatBytes(compressedClass?.used) }}</b>
            </div>
            <div>
              <span>直接缓冲</span>
              <b>{{ formatBytes(detail?.jvm?.directBufferUsed) }}</b>
            </div>
          </div>
        </div>
      </div>

      <!-- GC -->
      <div class="card metric-card">
        <div class="metric-head">
          <span class="metric-title">GC</span>
        </div>
        <div class="metric-body">
          <div class="gc-summary">
            <div class="gc-item">
              <span class="gc-value">{{ toNumber(snapshot?.gcCount) }}</span>
              <span class="gc-label">累计次数</span>
            </div>
            <div class="gc-item">
              <span class="gc-value">{{ toNumber(snapshot?.gcTime) }}<i>ms</i></span>
              <span class="gc-label">累计耗时</span>
            </div>
            <div class="gc-item">
              <span class="gc-value">{{ snapshot?.oldGcCount ?? "—" }}</span>
              <span class="gc-label">Full GC 次数</span>
            </div>
            <div class="gc-item">
              <span class="gc-value">{{ snapshot?.oldGcTime ?? "—" }}<i>ms</i></span>
              <span class="gc-label">Full GC 耗时</span>
            </div>
          </div>
          <div v-for="gc in detail?.gcs" :key="gc.name" class="gc-row">
            <span class="gc-name" :title="gc.name">
              {{ gc.name }}<em v-if="gc.old" class="gc-old-tag">Full</em>
            </span>
            <span class="gc-num">{{ toNumber(gc.count) }} 次 / {{ toNumber(gc.time) }} ms</span>
          </div>
        </div>
      </div>

      <!-- 线程与类加载 -->
      <div class="card metric-card">
        <div class="metric-head">
          <span class="metric-title">线程与类加载</span>
          <span class="metric-sub">{{ detail?.jvm?.javaVersion ? `Java ${detail.jvm.javaVersion}` : "" }}</span>
        </div>
        <div class="metric-body">
          <div class="metric-facts">
            <div>
              <span>当前线程</span>
              <b>{{ toNumber(snapshot?.threadCount) }}</b>
            </div>
            <div>
              <span>线程峰值</span>
              <b>{{ toNumber(snapshot?.threadPeak) }}</b>
            </div>
            <div>
              <span>
                已加载类
                <el-tooltip
                  placement="top"
                  popper-class="monitor-tip-popper"
                  content="包含运行时脚本的编译产物。类数上限与脚本条数相关，改脚本后旧代随 GC 退场，不能仅凭短期上涨判定泄漏。"
                >
                  <el-icon class="tip-icon"><QuestionFilled /></el-icon>
                </el-tooltip>
              </span>
              <b>{{ toNumber(snapshot?.classLoaded) }}</b>
            </div>
            <div>
              <span>系统</span>
              <b class="system-text" :title="systemText">{{ systemText || "—" }}</b>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 实时趋势：打开即回填后端内存缓存的最近 30 分钟，之后按 5 秒采样追加，最长保留 1 小时 -->
    <div class="card trend-card">
      <div class="trend-head">
        <span class="metric-title">实时趋势</span>
        <span class="metric-sub">
          打开即回填最近 30 分钟，之后每 5 秒累积，最长 1 小时（{{ trend.length }}/{{ TREND_MAX }} 点），历史数据请用「历史数据」
        </span>
      </div>
      <el-tabs v-model="activeTrendTab">
        <el-tab-pane label="资源" name="resource" />
        <el-tab-pane label="内存" name="memory" />
        <el-tab-pane label="GC" name="gc" />
      </el-tabs>
      <div v-if="activeTrendTab === 'gc'" class="trend-note">
        GC 曲线为相邻两次采样（5 秒）之间的新增次数与耗时（含 Full GC），非累计值；累计值见上方「GC」卡片
      </div>
      <div v-if="trend.length < 2" class="trend-empty">
        趋势数据不足两个采样点（打开页面即回填最近 30 分钟，之后每 5 秒采集一次）
      </div>
      <template v-else>
        <ECharts v-if="activeTrendTab === 'resource'" :option="resourceOption" :height="260" />
        <ECharts v-else-if="activeTrendTab === 'memory'" :option="memoryOption" :height="260" />
        <ECharts v-else :option="gcOption" :height="260" />
      </template>
    </div>

    <MonitorHistoryDrawer ref="historyDrawerRef" :snapshots="snapshots" @closed="onHistoryClosed" />
    <MonitorGuideDrawer ref="guideDrawerRef" />
  </div>
</template>

<script lang="ts" setup>
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref } from "vue";
import dayjs from "dayjs";
import { QuestionFilled } from "@element-plus/icons-vue";
import ECharts from "@/components/ECharts/index.vue";
import type { ECOption } from "@/components/ECharts/config";
import { monitorApi } from "@/api/modules/system/monitor";
import MonitorHistoryDrawer from "./components/MonitorHistoryDrawer.vue";
import MonitorGuideDrawer from "./components/MonitorGuideDrawer.vue";
import { buildGcOption, buildMemoryOption, buildResourceOption } from "./monitorChart";
import { formatBytes, formatDuration, pct, parseDate, toChartPoint, toNumber } from "./monitorFormat";

defineOptions({ name: "SystemMonitor" });

/** 轮询间隔（毫秒） */
const POLL_INTERVAL = 5000;
/** 实时趋势最多保留的点数（1 小时 × 12 点/分钟） */
const TREND_MAX = 720;
/** 打开页面时向后端回填的趋势时长（分钟，与服务端缓冲上限一致） */
const TREND_MINUTES = 30;
/** 数据滞后告警阈值（秒） */
const LAG_WARN_SECONDS = 30;
/** 磁盘数据陈旧阈值（秒），磁盘按分钟异步采集 */
const DISK_STALE_SECONDS = 120;

const snapshots = ref<MonitorSnapshot[]>([]);
const selectedNodeId = ref<number>();
const enabled = ref(true);
const loaded = ref(false);
const serverTime = ref(Date.now());
const loading = ref(false);
const polling = ref(true);
const trend = ref<(MonitorSnapshot | MonitorSeriesPoint)[]>([]);
const activeTrendTab = ref("resource");
const historyDrawerRef = ref<InstanceType<typeof MonitorHistoryDrawer>>();
const guideDrawerRef = ref<InstanceType<typeof MonitorGuideDrawer>>();

/** 当前选中节点快照（切换节点后由后端按 nodeId 决定哪个节点带明细） */
const snapshot = computed<MonitorSnapshot | undefined>(() => {
  if (!snapshots.value.length) return undefined;
  return snapshots.value.find(item => item.nodeId === selectedNodeId.value) ?? snapshots.value[0];
});
const detail = computed<MonitorDetail | undefined>(() => snapshot.value?.detail);

const formatDateTime = (value?: string | null): string => {
  const millis = parseDate(value);
  return Number.isFinite(millis) ? dayjs(millis).format("MM-DD HH:mm") : "—";
};

const usageColor = (value: number): string => {
  if (value >= 90) return "#f56c6c";
  if (value >= 75) return "#e6a23c";
  return "#67c23a";
};

const nodeLabel = (item: MonitorSnapshot): string => {
  const host = item.hostName || `节点${item.nodeId ?? "-"}`;
  const base = item.nodeIp ? `${host}（${item.nodeIp}）` : host;
  return item.nodeKey ? `${base} · ${item.nodeKey}` : base;
};

const nodeValue = (item: MonitorSnapshot): number => Number(item.nodeId ?? 0);

/** 采样时刻（用快照时间戳，避免把客户端刷新时间误当成采集时间） */
const sampleClock = computed(() => {
  const millis = toNumber(snapshot.value?.timeMillis) || parseDate(snapshot.value?.time);
  return Number.isFinite(millis) && millis > 0 ? dayjs(millis).format("HH:mm:ss") : "—";
});

/** 服务端时间与快照时间的差值：其他节点最多滞后一个采集周期 */
const lagSeconds = computed(() => {
  const millis = toNumber(snapshot.value?.timeMillis);
  if (!millis || !serverTime.value) return 0;
  return Math.max(0, Math.round((serverTime.value - millis) / 1000));
});

const diskTimeText = computed(() => {
  const millis = parseDate(detail.value?.diskTime);
  return Number.isFinite(millis) ? dayjs(millis).format("HH:mm:ss") : "采集中";
});

const diskStale = computed(() => {
  const millis = parseDate(detail.value?.diskTime);
  return Number.isFinite(millis) && serverTime.value - millis > DISK_STALE_SECONDS * 1000;
});

const heapUsage = computed(() => {
  const max = toNumber(snapshot.value?.heapMax);
  return max > 0 ? pct((toNumber(snapshot.value?.heapUsed) / max) * 100) : 0;
});

const metaspaceText = computed(() => {
  const max = toNumber(snapshot.value?.metaspaceMax);
  const used = formatBytes(snapshot.value?.metaspaceUsed);
  return max > 0 ? `${used} / ${formatBytes(max)}` : `${used}（不限）`;
});

const coreTip = computed(() => {
  const cores = detail.value?.cpuCores ?? [];
  if (!cores.length) return "暂无每核数据";
  return cores.map((value, index) => `核${index}：${pct(value)}%`).join("\n");
});

const poolUsed = (keyword: string): number | undefined =>
  (detail.value?.memoryPools ?? []).find(pool => (pool.name ?? "").includes(keyword))?.used;
const codeCache = computed(() => ({ used: poolUsed("Code Cache") }));
const compressedClass = computed(() => ({ used: poolUsed("Compressed Class") }));

const systemText = computed(() => {
  const sys = detail.value?.system;
  const jvm = detail.value?.jvm;
  const parts: string[] = [];
  if (sys?.osName) parts.push(`${sys.osName} ${sys.osVersion ?? ""}`.trim());
  if (sys?.osArch) parts.push(sys.osArch);
  if (jvm?.jvmName) parts.push(jvm.jvmName);
  return parts.join(" · ");
});

const chartPoints = computed(() => trend.value.map((item, index) => toChartPoint(item, trend.value[index - 1])));
const resourceOption = computed<ECOption>(() => buildResourceOption(chartPoints.value));
const memoryOption = computed<ECOption>(() => buildMemoryOption(chartPoints.value));
const gcOption = computed<ECOption>(() => buildGcOption(chartPoints.value));

/** 趋势点时刻：优先服务端时间戳，回退解析时间字符串 */
const trendTime = (item?: MonitorSnapshot | MonitorSeriesPoint): number => {
  const millis = Number(item?.timeMillis);
  return Number.isFinite(millis) && millis > 0 ? millis : parseDate(item?.time);
};

/** 同一采集时刻只保留一个点，且时间不得倒退（回填与轮询交错时保持升序） */
const pushTrend = (item?: MonitorSnapshot) => {
  if (!item) return;
  const millis = trendTime(item);
  if (!Number.isFinite(millis)) return;
  const lastMillis = trendTime(trend.value[trend.value.length - 1]);
  if (Number.isFinite(lastMillis) && millis <= lastMillis) return;
  trend.value = [...trend.value, item].slice(-TREND_MAX);
};

/** 趋势回填请求序号：连续切换节点时丢弃过期响应 */
let trendSeq = 0;
/** 用后端内存缓冲回填最近 TREND_MINUTES 分钟，保留本地比服务端更新的尾点 */
const loadTrend = async () => {
  const nodeId = selectedNodeId.value;
  if (nodeId == null) return;
  const seq = ++trendSeq;
  try {
    const { data } = await monitorApi().trend({ nodeId, minutes: TREND_MINUTES });
    if (seq !== trendSeq || selectedNodeId.value !== nodeId) return;
    const points = (data ?? []).filter(item => Number.isFinite(trendTime(item)));
    const serverLast = trendTime(points[points.length - 1]);
    const tail = trend.value.filter(item => trendTime(item) > (Number.isFinite(serverLast) ? serverLast : -Infinity));
    trend.value = [...points, ...tail].slice(-TREND_MAX);
  } catch {
    // 回填失败不影响轮询累积
  }
};

const applyLive = (data?: MonitorLive, targetNodeId?: number) => {
  if (!data) return;
  enabled.value = data.enabled !== false;
  serverTime.value = Number(data.serverTime) || Date.now();
  const list = data.snapshots ?? [];
  snapshots.value = list;
  const prevNodeId = selectedNodeId.value;
  if (selectedNodeId.value == null) {
    selectedNodeId.value = data.selectedNodeId;
  } else if (
    targetNodeId === selectedNodeId.value &&
    data.selectedNodeId != null &&
    !list.some(item => item.nodeId === selectedNodeId.value)
  ) {
    // 选中节点已下线：回退到后端给定的默认节点
    selectedNodeId.value = data.selectedNodeId;
  }
  loaded.value = true;
  pushTrend(snapshot.value);
  if (selectedNodeId.value != null && selectedNodeId.value !== prevNodeId) {
    // 首次确定节点（或节点下线回退）时回填趋势；手动切换节点由 onNodeChange 触发
    loadTrend();
  }
};

let inflight = false;
const load = async () => {
  if (inflight) return;
  inflight = true;
  loading.value = true;
  const targetNodeId = selectedNodeId.value;
  try {
    const { data } = await monitorApi().live({ nodeId: targetNodeId });
    applyLive(data, targetNodeId);
  } finally {
    inflight = false;
    loading.value = false;
  }
};

let timer: ReturnType<typeof setInterval> | undefined;
const startPolling = () => {
  if (!timer) timer = setInterval(load, POLL_INTERVAL);
};
const stopPolling = () => {
  if (timer) {
    clearInterval(timer);
    timer = undefined;
  }
};

const togglePolling = () => {
  polling.value = !polling.value;
  if (polling.value) {
    load();
    startPolling();
  } else {
    stopPolling();
  }
};

const onNodeChange = () => {
  trend.value = [];
  load();
  loadTrend();
};

const openHistory = () => {
  stopPolling();
  historyDrawerRef.value?.open(selectedNodeId.value);
};

const onHistoryClosed = () => {
  if (polling.value) startPolling();
  load();
  loadTrend();
};

/** 说明抽屉不消费数据，打开时无需暂停轮询 */
const openGuide = () => {
  guideDrawerRef.value?.open();
};

/** 浏览器页签隐藏时停止轮询，回到前台回填趋势并立即刷新一次 */
const onVisibilityChange = () => {
  if (document.hidden) {
    stopPolling();
  } else {
    loadTrend();
    if (polling.value) {
      load();
      startPolling();
    }
  }
};

onMounted(() => {
  load();
  startPolling();
  document.addEventListener("visibilitychange", onVisibilityChange);
});

onActivated(() => {
  if (polling.value) {
    load();
    loadTrend();
    startPolling();
  }
});

onDeactivated(stopPolling);

onUnmounted(() => {
  stopPolling();
  document.removeEventListener("visibilitychange", onVisibilityChange);
});
</script>

<style lang="scss" scoped>
.monitor-page {
  flex-direction: column;
  gap: var(--element-spacing);
  overflow-y: auto;
}

.monitor-toolbar {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;

  .toolbar-left,
  .toolbar-right {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;

    /* 覆盖 Element Plus 相邻按钮默认 margin-left:12px，间距统一由容器 gap 控制 */
    :deep(.el-button + .el-button) {
      margin-left: 0;
    }
  }

  .head-title {
    font-size: 18px;
    font-weight: bold;
    color: var(--el-color-info-dark-2);
    letter-spacing: 0.5px;
  }

  .node-select {
    width: 260px;
  }

  .sample-time {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.monitor-alert {
  flex: none;
}

.metric-grid {
  display: grid;
  flex: none;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: var(--element-spacing);
}

.metric-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 10px;
}

.metric-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;

  .metric-title {
    font-size: 15px;
    font-weight: bold;
    color: var(--el-color-info-dark-2);
    letter-spacing: 0.5px;
  }

  .metric-sub {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.metric-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.cpu-body {
  flex-direction: row;
  align-items: center;
  gap: 16px;

  .metric-facts {
    flex: 1;
  }
}

.metric-facts {
  display: flex;
  flex-direction: column;
  gap: 6px;

  > div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    font-size: 13px;

    span {
      color: var(--el-text-color-secondary);
    }

    b {
      font-weight: 600;
      color: var(--el-text-color-primary);
    }
  }

  .system-text {
    max-width: 60%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.link-text {
  color: var(--el-color-primary);
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
}

.big-value {
  display: flex;
  align-items: baseline;
  gap: 8px;

  .big-num {
    font-size: 30px;
    font-weight: bold;
    color: var(--el-color-info-dark-2);

    i {
      margin-left: 2px;
      font-size: 14px;
      font-style: normal;
    }
  }

  .big-label {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.metric-tip {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.disk-collapse {
  border-top: none;

  .disk-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 0;

    .disk-name {
      flex: 0 0 96px;
      overflow: hidden;
      font-size: 12px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .disk-bar {
      flex: 1;
      min-width: 0;
    }

    .disk-num {
      flex: 0 0 auto;
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }
  }
}

.gc-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 16px 28px;

  .gc-item {
    display: flex;
    flex-direction: column;

    .gc-value {
      font-size: 22px;
      font-weight: bold;
      color: var(--el-color-info-dark-2);

      i {
        margin-left: 2px;
        font-size: 12px;
        font-style: normal;
      }
    }

    .gc-label {
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }
  }
}

.gc-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);

  .gc-name {
    max-width: 72%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .gc-old-tag {
    font-style: normal;
    font-size: 10px;
    line-height: 16px;
    padding: 0 4px;
    margin-left: 4px;
    border-radius: 2px;
    color: var(--el-color-warning);
    background: var(--el-color-warning-light-9);
  }
}

.trend-card {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 8px;
}

.trend-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;

  .metric-title {
    font-size: 15px;
    font-weight: bold;
    color: var(--el-color-info-dark-2);
    letter-spacing: 0.5px;
  }

  .metric-sub {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.trend-note {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.trend-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 260px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.tip-icon {
  margin-left: 2px;
  font-size: 13px;
  color: var(--el-text-color-placeholder);
  vertical-align: -2px;
  cursor: help;

  &:hover {
    color: var(--el-color-primary);
  }
}
</style>

<style lang="scss">
/* 每核使用率明细为多行长文案，必须换行展示 */
.monitor-core-tip {
  max-width: 320px;
  white-space: pre-line;
  line-height: 1.6;
}

/* 指标说明文案较长，限制宽度并换行 */
.monitor-tip-popper {
  max-width: 320px;
  line-height: 1.7;
}
</style>
