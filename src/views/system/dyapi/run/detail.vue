<template>
  <div class="run-detail">
    <div class="run-detail__header">
      <div class="run-detail__title">
        <el-button link icon="Back" @click="goBack" />
        <span class="run-detail__host">{{ run?.ownerName ?? run?.ownerId ?? "-" }}</span>
        <el-tag v-if="run" size="small" :type="run.ownerType === 'TASK' ? 'warning' : 'primary'">{{ ownerLabel }}</el-tag>
        <el-tag v-if="run" size="small" :type="STATUS_TAG[run.status]">{{ STATUS_LABEL[run.status] ?? run.status }}</el-tag>
        <span class="run-detail__id">运行 ID {{ runId }}</span>
      </div>
      <div class="run-detail__actions">
        <span v-if="run?.status === 'RUNNING'" class="run-detail__current">
          当前节点：{{ run.currentNodeName ?? run.currentNodeId ?? "准备中" }}
          <span class="run-detail__heartbeat">{{ heartbeatText }}</span>
        </span>
        <el-popconfirm
          v-if="run?.status === 'RUNNING'"
          :hide-after="0"
          :title="`确定取消运行中的实例[${runId}]？`"
          width="240"
          @confirm="cancelRun"
        >
          <template #reference>
            <el-button type="danger" :loading="canceling" icon="CircleClose">取消运行</el-button>
          </template>
        </el-popconfirm>
        <el-button icon="Refresh" :loading="loading" @click="refreshAll">刷新</el-button>
        <el-switch v-model="autoRefresh" active-text="自动刷新" @change="onAutoRefreshChange" />
      </div>
    </div>

    <div v-if="run" class="run-detail__summary">
      <span class="run-detail__item"><label>触发方式</label>{{ triggerLabel }}</span>
      <span class="run-detail__item"><label>运行身份</label>{{ run.operatorName ?? "-" }}</span>
      <span class="run-detail__item"><label>来源 IP</label>{{ run.triggerIp ?? "-" }}</span>
      <span class="run-detail__item"><label>开始</label>{{ run.startedAt ?? "-" }}</span>
      <span class="run-detail__item"><label>结束</label>{{ run.endedAt ?? "-" }}</span>
      <span class="run-detail__item"><label>耗时</label>{{ formatDuration(run.durationMs) }}</span>
      <span class="run-detail__item"><label>读取/写入</label>{{ run.rowsRead ?? 0 }} / {{ run.rowsWritten ?? 0 }}</span>
      <span v-if="run.failNodeId" class="run-detail__item is-error"><label>失败节点</label>{{ failNodeName }}</span>
    </div>

    <div ref="splitBoxRef" class="run-detail__split">
      <div class="run-detail__canvas" :style="{ height: `${splitRatio * 100}%` }">
        <RunTraceCanvas
          :owner-type="run?.ownerType ?? 'API'"
          :graph-snapshot="run?.graphSnapshot ?? ''"
          :nodes="nodes"
          :active-edge-ids="run?.activeEdgeIds ?? ''"
        />
      </div>
      <div class="run-detail__splitter" :class="{ 'is-dragging': splitDragging }" @pointerdown="onSplitterDown" />
      <div class="run-detail__panels">
        <el-tabs v-model="activeTab" class="run-detail__tabs">
          <el-tab-pane label="日志" name="logs">
            <div ref="logBoxRef" class="run-log" @scroll="onLogScroll">
              <el-empty v-if="!logs.length" description="暂无日志" :image-size="70" />
              <div v-for="log in logs" :key="log.id" class="run-log__row" :class="`is-${log.level.toLowerCase()}`">
                <span class="run-log__time">{{ log.createdAt }}</span>
                <el-tag size="small" :type="LOG_LEVEL_TAG[log.level]" class="run-log__level">{{ log.level }}</el-tag>
                <span v-if="log.nodeName" class="run-log__node">{{ log.nodeName }}</span>
                <span class="run-log__msg">{{ log.message }}</span>
              </div>
            </div>
          </el-tab-pane>

          <el-tab-pane label="统计" name="stats">
            <div class="run-stats">
              <div class="run-stats__cards">
                <div class="run-stats__card"><label>节点总数</label><strong>{{ stats.total }}</strong></div>
                <div class="run-stats__card is-success"><label>成功</label><strong>{{ stats.success }}</strong></div>
                <div class="run-stats__card is-danger"><label>失败</label><strong>{{ stats.failed }}</strong></div>
                <div class="run-stats__card is-warning"><label>跳过</label><strong>{{ stats.skipped }}</strong></div>
                <div class="run-stats__card"><label>读取行数</label><strong>{{ run?.rowsRead ?? 0 }}</strong></div>
                <div class="run-stats__card"><label>写入行数</label><strong>{{ run?.rowsWritten ?? 0 }}</strong></div>
                <div class="run-stats__card"><label>总耗时</label><strong>{{ formatDuration(run?.durationMs) }}</strong></div>
                <div class="run-stats__card">
                  <label>写作速度（推算）</label>
                  <strong>{{ avgWriteSpeed }}</strong>
                </div>
              </div>
              <div class="run-stats__table">
                <el-table :data="nodes" size="small" height="100%" border>
                  <el-table-column prop="seq" label="#" width="55" align="center" />
                  <el-table-column prop="nodeName" label="节点" min-width="160" show-overflow-tooltip>
                    <template #default="{ row }">{{ row.nodeName ?? row.nodeId }}</template>
                  </el-table-column>
                  <el-table-column prop="nodeType" label="类型" min-width="150" show-overflow-tooltip />
                  <el-table-column label="状态" width="90" align="center">
                    <template #default="{ row }">
                      <el-tag size="small" :type="NODE_STATUS_TAG[row.status]">{{ NODE_STATUS_LABEL[row.status] ?? row.status }}</el-tag>
                    </template>
                  </el-table-column>
                  <el-table-column prop="startedAt" label="开始时间" width="185" />
                  <el-table-column label="耗时" width="95" align="right">
                    <template #default="{ row }">{{ formatDuration(row.durationMs) }}</template>
                  </el-table-column>
                  <el-table-column prop="rowsIn" label="入行" width="80" align="right" />
                  <el-table-column prop="rowsOut" label="出行" width="80" align="right" />
                  <el-table-column prop="attempt" label="尝试" width="65" align="center" />
                  <el-table-column prop="errorMessage" label="错误信息" min-width="180" show-overflow-tooltip />
                  <el-table-column label="样例" width="70" align="center" fixed="right">
                    <template #default="{ row }">
                      <el-button v-if="row.samplePayloadId" link type="primary" @click="openSample(row as DataFlowRunNode)">查看</el-button>
                      <span v-else class="run-stats__muted">-</span>
                    </template>
                  </el-table-column>
                </el-table>
              </div>
            </div>
          </el-tab-pane>

          <el-tab-pane label="变量" name="vars">
            <div class="run-vars">
              <div class="run-vars__tip">包含触发入参与节点预定义变量，运行中按节点完成实时刷新；超长值已截断。</div>
              <el-input v-model="varKeyword" placeholder="搜索变量名或内容" clearable class="run-vars__search" />
              <div class="run-vars__list">
                <div v-if="!varsParsed.ok" class="run-vars__empty">变量快照解析失败</div>
                <el-empty v-else-if="!filteredVars.length" description="暂无变量" :image-size="70" />
                <div v-for="item in filteredVars" :key="item.key" class="run-vars__row">
                  <div class="run-vars__key">
                    {{ item.key }}
                    <el-tag v-if="item.truncated" size="small" type="warning">已截断</el-tag>
                  </div>
                  <pre class="run-vars__value">{{ item.value }}</pre>
                </div>
              </div>
            </div>
          </el-tab-pane>
        </el-tabs>
      </div>
    </div>

    <el-dialog v-model="sampleVisible" title="节点样例数据" width="720px" destroy-on-close>
      <pre class="run-sample">{{ sampleText }}</pre>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import RunTraceCanvas from "./RunTraceCanvas.vue";
import { dataFlow } from "@/api/modules/system/dataFlow";

/**
 * 运行详情：上方只读执行链路画布（节点状态/走通连线回放），下方日志/统计/变量页签。
 *
 * 运行中每 2 秒刷新详情、节点记录与增量日志；页面不可见或切走时暂停，终态自动停止轮询。
 */
defineOptions({ name: "DataFlowRunDetail" });

const route = useRoute();
const router = useRouter();
const runId = String(route.params.runId ?? "");

const run = ref<DataFlowRun>();
const nodes = ref<DataFlowRunNode[]>([]);
const logs = ref<DataFlowRunLog[]>([]);
const loading = ref(false);
const canceling = ref(false);
const autoRefresh = ref(true);
const activeTab = ref("logs");

const STATUS_TAG: Record<string, "success" | "danger" | "warning" | "info"> = {
  RUNNING: "warning",
  SUCCESS: "success",
  FAILED: "danger",
  CANCELED: "info"
};
const STATUS_LABEL: Record<string, string> = { RUNNING: "运行中", SUCCESS: "成功", FAILED: "失败", CANCELED: "已取消" };
const NODE_STATUS_TAG: Record<string, "success" | "danger" | "warning" | "info" | "primary"> = {
  PENDING: "info",
  RUNNING: "warning",
  SUCCESS: "success",
  FAILED: "danger",
  SKIPPED: "info"
};
const NODE_STATUS_LABEL: Record<string, string> = {
  PENDING: "待执行",
  RUNNING: "运行中",
  SUCCESS: "成功",
  FAILED: "失败",
  SKIPPED: "跳过"
};
const LOG_LEVEL_TAG: Record<string, "info" | "warning" | "danger"> = { INFO: "info", WARN: "warning", ERROR: "danger" };
const OWNER_LABEL: Record<string, string> = { API: "动态接口", TASK: "定时任务" };
const TRIGGER_LABEL: Record<string, string> = { MANUAL: "手动", API: "动态接口", CRON: "定时任务" };

const ownerLabel = computed(() => (run.value ? OWNER_LABEL[run.value.ownerType] ?? run.value.ownerType : "-"));
const triggerLabel = computed(() => {
  const type = run.value?.triggerType;
  return type ? TRIGGER_LABEL[type] ?? type : "-";
});
const failNodeName = computed(() => {
  const id = run.value?.failNodeId;
  if (!id) return "-";
  return nodes.value.find(node => node.nodeId === id)?.nodeName ?? id;
});

// ==================== 心跳 / 耗时 ====================

const heartbeatText = computed(() => {
  if (run.value?.status !== "RUNNING") return "";
  if (!run.value.heartbeatAt) return "无心跳";
  const time = new Date(String(run.value.heartbeatAt).replace(" ", "T")).getTime();
  if (Number.isNaN(time)) return "无心跳";
  const seconds = Math.max(0, Math.floor((Date.now() - time) / 1000));
  return seconds > 60 ? `疑似中断（${seconds} 秒无活动）` : `最近活动 ${seconds} 秒前`;
});

const formatDuration = (ms?: number | null): string => {
  if (ms === undefined || ms === null) return "-";
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`;
};

// ==================== 统计 ====================

const stats = computed(() => {
  let success = 0;
  let failed = 0;
  let skipped = 0;
  nodes.value.forEach(node => {
    if (node.status === "SUCCESS") success += 1;
    else if (node.status === "FAILED") failed += 1;
    else if (node.status === "SKIPPED") skipped += 1;
  });
  return { total: nodes.value.length, success, failed, skipped };
});

/** 平均写入速度：写入行数 / 总耗时（推算值） */
const avgWriteSpeed = computed(() => {
  const duration = run.value?.durationMs;
  const written = run.value?.rowsWritten ?? 0;
  if (!duration || !written) return "-";
  return `${(written / (duration / 1000)).toFixed(1)} 行/秒`;
});

// ==================== 日志 ====================

const logBoxRef = ref<HTMLElement>();
let logNearBottom = true;

const onLogScroll = () => {
  const box = logBoxRef.value;
  if (!box) return;
  logNearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 30;
};

const scrollLogToBottom = () => {
  void nextTick(() => {
    const box = logBoxRef.value;
    if (box && logNearBottom) box.scrollTop = box.scrollHeight;
  });
};

const appendLogs = (incoming: DataFlowRunLog[]) => {
  if (!incoming.length) return;
  const seen = new Set(logs.value.map(log => log.id));
  incoming.forEach(log => {
    if (!seen.has(log.id)) logs.value.push(log);
  });
  scrollLogToBottom();
};

/** 增量拉取日志（afterId 为当前最后一条日志 ID） */
const loadLogs = async (reset: boolean) => {
  const afterId = reset ? undefined : logs.value[logs.value.length - 1]?.id;
  try {
    const res = await dataFlow().runLogs(runId, afterId);
    if (reset) {
      logs.value = res.data ?? [];
      logNearBottom = true;
      scrollLogToBottom();
    } else {
      appendLogs(res.data ?? []);
    }
  } catch {
    // 全局拦截器已提示，轮询下次重试
  }
};

// ==================== 加载 ====================

const loadDetail = async () => {
  const res = await dataFlow().runDetail(runId);
  run.value = res.data;
};

const loadNodes = async () => {
  const res = await dataFlow().runNodes(runId);
  nodes.value = res.data ?? [];
};

const refreshAll = async () => {
  loading.value = true;
  try {
    await Promise.all([loadDetail(), loadNodes(), loadLogs(true)]);
  } catch {
    // 全局拦截器已提示
  } finally {
    loading.value = false;
  }
};

// ==================== 轮询 ====================

let pollTimer: number | undefined;
let polling = false;

const stopPolling = () => {
  if (pollTimer !== undefined) {
    window.clearInterval(pollTimer);
    pollTimer = undefined;
  }
};

const tick = async () => {
  if (document.visibilityState !== "visible" || polling) return;
  polling = true;
  try {
    await Promise.all([loadDetail(), loadNodes(), loadLogs(false)]);
    if (run.value?.status !== "RUNNING") stopPolling();
  } catch {
    // 单次失败保留轮询
  } finally {
    polling = false;
  }
};

const startPolling = () => {
  if (pollTimer !== undefined) return;
  pollTimer = window.setInterval(() => void tick(), 2000);
};

const onAutoRefreshChange = (value: any) => {
  if (value) {
    startPolling();
  } else {
    stopPolling();
  }
};

const syncPollingState = () => {
  if (autoRefresh.value && run.value?.status === "RUNNING") startPolling();
  else stopPolling();
};

// ==================== 取消 / 样例 / 返回 ====================

const cancelRun = () => {
  canceling.value = true;
  dataFlow()
    .cancel(runId)
    .then(hit => {
      ElMessage[hit.data ? "success" : "info"](hit.data ? "已发出取消请求" : "该实例已结束，无需取消");
    })
    .finally(() => {
      canceling.value = false;
      void refreshAll().then(syncPollingState);
    });
};

const sampleVisible = ref(false);
const sampleText = ref("");

const openSample = (row: DataFlowRunNode) => {
  if (!row.id) return;
  sampleText.value = "加载中...";
  sampleVisible.value = true;
  dataFlow()
    .readSample(row.id)
    .then(res => {
      try {
        sampleText.value = JSON.stringify(JSON.parse(res.data ?? ""), null, 2);
      } catch {
        sampleText.value = res.data ?? "";
      }
    })
    .catch(() => {
      sampleText.value = "样例数据读取失败";
    });
};

const goBack = () => {
  router.push("/system/dyapi/run");
};

// ==================== 变量 ====================

const varKeyword = ref("");

const varsParsed = computed(() => {
  const raw = run.value?.varsSnapshot;
  if (!raw) return { ok: true, list: [] as Array<{ key: string; value: string; truncated: boolean }> };
  try {
    const obj = JSON.parse(raw);
    const list = Object.entries(obj ?? {}).map(([key, value]) => ({
      key,
      value:
        typeof value === "string"
          ? value
          : typeof value === "undefined"
            ? "null"
            : JSON.stringify(value, null, 2) ?? String(value),
      truncated: Boolean(value && typeof value === "object" && (value as any).__truncated__)
    }));
    return { ok: true, list };
  } catch {
    return { ok: false, list: [] as Array<{ key: string; value: string; truncated: boolean }> };
  }
});

const filteredVars = computed(() => {
  const keyword = varKeyword.value.trim().toLowerCase();
  if (!keyword) return varsParsed.value.list;
  return varsParsed.value.list.filter(item => item.key.toLowerCase().includes(keyword) || item.value.toLowerCase().includes(keyword));
});

// ==================== 分栏拖拽（画布占比 30%~80%，最小 240px） ====================

const splitBoxRef = ref<HTMLElement>();
const splitRatio = ref(0.58);
const splitDragging = ref(false);
const SPLIT_MIN_RATIO = 0.3;
const SPLIT_MAX_RATIO = 0.8;
const CANVAS_MIN_HEIGHT = 240;

const onSplitMove = (event: PointerEvent) => {
  const box = splitBoxRef.value;
  if (!box) return;
  const rect = box.getBoundingClientRect();
  if (!rect.height) return;
  const minRatio = Math.min(SPLIT_MAX_RATIO, Math.max(SPLIT_MIN_RATIO, CANVAS_MIN_HEIGHT / rect.height));
  splitRatio.value = Math.min(SPLIT_MAX_RATIO, Math.max(minRatio, (event.clientY - rect.top) / rect.height));
};

const onSplitUp = () => {
  splitDragging.value = false;
  document.removeEventListener("pointermove", onSplitMove);
  document.removeEventListener("pointerup", onSplitUp);
};

const onSplitterDown = (event: PointerEvent) => {
  splitDragging.value = true;
  event.preventDefault();
  document.addEventListener("pointermove", onSplitMove);
  document.addEventListener("pointerup", onSplitUp);
};

// ==================== 生命周期 ====================

void refreshAll().then(syncPollingState);

onActivated(() => {
  if (!logs.value.length) void refreshAll().then(syncPollingState);
  else syncPollingState();
});

onDeactivated(stopPolling);

onBeforeUnmount(() => {
  stopPolling();
  onSplitUp();
});
</script>

<style lang="scss" scoped>
.run-detail {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: 10px 12px;
  overflow: hidden;
  box-sizing: border-box;
}

.run-detail__header {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  min-height: 32px;
}

.run-detail__title {
  display: flex;
  gap: 8px;
  align-items: center;
  min-width: 0;

  .run-detail__host {
    overflow: hidden;
    font-size: 16px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .run-detail__id {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.run-detail__actions {
  display: flex;
  gap: 12px;
  align-items: center;

  .run-detail__current {
    font-size: 13px;
    color: var(--el-text-color-regular);
  }

  .run-detail__heartbeat {
    margin-left: 6px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.run-detail__summary {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  gap: 6px 20px;
  padding: 8px 12px;
  margin: 8px 0;
  font-size: 13px;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-lighter, #f5f7fa);
  border-radius: 4px;

  .run-detail__item {
    display: inline-flex;
    gap: 6px;
    align-items: baseline;

    label {
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }

    &.is-error {
      color: var(--el-color-danger);
    }
  }
}

.run-detail__split {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.run-detail__canvas {
  flex: none;
  min-height: 240px;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
  border-radius: 4px;
}

.run-detail__splitter {
  flex: none;
  height: 8px;
  cursor: row-resize;
  background: transparent;

  &::after {
    display: block;
    width: 48px;
    height: 3px;
    margin: 2.5px auto 0;
    content: "";
    background: var(--el-border-color, #dcdfe6);
    border-radius: 2px;
    transition: background-color 0.2s;
  }

  &:hover::after,
  &.is-dragging::after {
    background: var(--el-color-primary, #409eff);
  }
}

.run-detail__panels {
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.run-detail__tabs {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;

  :deep(.el-tabs__header) {
    flex: none;
    margin-bottom: 0;
  }

  :deep(.el-tabs__content) {
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  :deep(.el-tab-pane) {
    height: 100%;
    overflow: hidden;
  }
}

.run-log {
  height: 100%;
  padding: 6px 4px;
  overflow: auto;
  font-size: 13px;
  box-sizing: border-box;

  .run-log__row {
    display: flex;
    gap: 8px;
    align-items: baseline;
    padding: 2px 6px;
    line-height: 1.5;
    border-radius: 3px;

    &.is-error {
      color: var(--el-color-danger);
      background: var(--el-color-danger-light-9);
    }

    &.is-warn {
      color: var(--el-color-warning-dark-2);
    }
  }

  .run-log__time {
    flex: none;
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .run-log__level {
    flex: none;
  }

  .run-log__node {
    flex: none;
    color: var(--el-color-primary);
  }

  .run-log__msg {
    word-break: break-all;
    white-space: pre-wrap;
  }
}

.run-stats {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  padding-top: 8px;
  box-sizing: border-box;

  .run-stats__cards {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    gap: 8px;
  }

  .run-stats__card {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 110px;
    padding: 6px 12px;
    background: var(--el-fill-color-lighter, #f5f7fa);
    border-radius: 4px;

    label {
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }

    strong {
      font-size: 16px;
      color: var(--el-text-color-primary);
    }

    &.is-success strong {
      color: var(--el-color-success);
    }

    &.is-danger strong {
      color: var(--el-color-danger);
    }

    &.is-warning strong {
      color: var(--el-color-warning);
    }
  }

  .run-stats__table {
    flex: 1;
    min-height: 0;
  }

  .run-stats__muted {
    color: var(--el-text-color-secondary);
  }
}

.run-vars {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  padding-top: 8px;
  box-sizing: border-box;

  .run-vars__tip {
    flex: none;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .run-vars__search {
    flex: none;
    width: 300px;
  }

  .run-vars__list {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  .run-vars__empty {
    padding: 24px 0;
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
  }

  .run-vars__row {
    padding: 6px 8px;
    margin-bottom: 6px;
    border: 1px solid var(--el-border-color-lighter, #ebeef5);
    border-radius: 4px;
  }

  .run-vars__key {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-bottom: 4px;
    font-weight: 600;
    color: var(--el-color-primary);
  }

  .run-vars__value {
    max-height: 220px;
    margin: 0;
    overflow: auto;
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-size: 12px;
    white-space: pre-wrap;
    word-break: break-all;
  }
}

.run-sample {
  max-height: 420px;
  padding: 8px 12px;
  margin: 0;
  overflow: auto;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-all;
  background: var(--el-fill-color-lighter, #f5f7fa);
  border-radius: 4px;
}
</style>
