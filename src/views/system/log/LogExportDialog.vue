<!-- 下载进程日志：单机直接打包原始文件，集群选择日期范围拉取各节点流式合并后打包 -->
<template>
  <el-dialog
    v-model="visible"
    :close-on-click-modal="false"
    append-to-body
    destroy-on-close
    draggable
    title="下载进程日志"
    width="820px"
  >
    <div v-loading="loading" class="log-export">
      <el-alert
        v-if="info"
        :closable="false"
        :title="
          info.clusterMode
            ? '集群模式：按所选日期范围拉取全部在线节点的日志，按时间流式合并后打包为 zip；合并日志每行行首标注 [nodeId] 以标识来源节点。'
            : '单机模式：按所选日期范围将当前节点原始日志文件打包为 zip；滚动日志按文件名日期归集，活动日志仅在范围包含今天时打包。'
        "
        show-icon
        :type="info.clusterMode ? 'info' : 'success'"
      />

      <el-form class="export-form" label-width="88px">
        <el-form-item label="日期范围">
          <el-date-picker
            v-model="dateRange"
            :disabled="!!runningTask"
            end-placeholder="结束日期"
            format="YYYY-MM-DD"
            range-separator="至"
            start-placeholder="起始日期"
            type="daterange"
            unlink-panels
            value-format="YYYY-MM-DD"
            :disabled-date="disabledDate"
          />
          <span class="form-tip">
            最多跨度 {{ info?.maxRangeDays }} 天（含首尾），结束日期不能晚于今天；按 Asia/Shanghai 时区日期筛选
          </span>
        </el-form-item>
        <el-form-item>
          <el-button :disabled="!!runningTask || loading" :loading="starting" type="primary" @click="startExport">
            <Icon icon="mdi:tray-arrow-down" width="16" />
            <span class="btn-text">开始导出</span>
          </el-button>
          <span class="form-tip ml10">任务全局互斥，结果保留 {{ info?.keepHours ?? 24 }} 小时，页面刷新后仍可查看进度</span>
        </el-form-item>
      </el-form>

      <div v-if="runningTask" class="running-box">
        <div class="running-head">
          <span>正在导出</span>
          <span class="stage">{{ stageLabel(runningTask.stage) }}</span>
        </div>
        <el-progress :percentage="runningTask.percent ?? 0" striped striped-flow :stroke-width="14" />
        <div class="running-meta">
          <span>已处理行数：{{ formatNumber(runningTask.processedLines) }}</span>
          <span>
            已处理数据：{{ formatBytes(runningTask.processedBytes) }} / {{ formatBytes(runningTask.totalBytes) }}
          </span>
          <span v-if="runningTask.mode === 'CLUSTER'">
            节点：{{ runningTask.nodeCount ?? 0 }} 个（无日志节点 {{ runningTask.emptyNodeCount ?? 0 }} 个）
          </span>
          <span v-if="runningTask.userName">
            发起人：{{ runningTask.userName
            }}<template v-if="runningTask.account">（{{ runningTask.account }}）</template>
          </span>
        </div>
      </div>

      <div class="history-head">
        <span>导出历史（保留 {{ info?.keepHours ?? 24 }} 小时）</span>
        <el-tooltip :enterable="false" content="刷新导出历史" effect="dark" placement="top">
          <el-button :loading="historyLoading" circle plain type="primary" @click="loadHistory()">
            <Icon v-if="!historyLoading" icon="ep:refresh" width="20" />
          </el-button>
        </el-tooltip>
      </div>
      <el-table :data="history" border max-height="300" size="small">
        <el-table-column label="发起时间" width="150">
          <template #default="{ row }">{{ formatTime(row.createTime) }}</template>
        </el-table-column>
        <el-table-column label="模式/范围" min-width="170">
          <template #default="{ row }">
            <el-tag :type="row.mode === 'CLUSTER' ? 'warning' : 'success'" effect="plain" size="small">
              {{ row.mode === 'CLUSTER' ? '集群合并' : '单机打包' }}
            </el-tag>
            <span v-if="row.dateFrom && row.dateTo" class="range">{{ row.dateFrom }} ~ {{ row.dateTo }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="88">
          <template #default="{ row }">
            <el-tag :type="statusTag(row.status)" size="small">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="大小" width="92">
          <template #default="{ row }">{{ row.fileSize != null ? formatBytes(row.fileSize) : "-" }}</template>
        </el-table-column>
        <el-table-column label="行数" width="105">
          <template #default="{ row }">{{ row.mode === "CLUSTER" ? formatNumber(row.processedLines) : "-" }}</template>
        </el-table-column>
        <el-table-column label="发起人" min-width="105" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.userName || "-" }}<template v-if="row.account">（{{ row.account }}）</template>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="86" fixed="right">
          <template #default="{ row }">
            <template v-if="row.status === 'DONE'">
              <el-tooltip v-if="!row.expired" :enterable="false" content="下载导出文件" effect="dark" placement="top">
                <el-button class="minBtn" icon="Download" link type="primary" @click="download(row as LogExportTask)" />
              </el-tooltip>
              <el-tooltip v-else :enterable="false" content="导出文件已过期，请重新导出" effect="dark" placement="top">
                <span class="expired">已过期</span>
              </el-tooltip>
            </template>
            <el-tooltip v-else-if="row.status === 'FAILED'" :content="row.error || '导出失败'" placement="top">
              <span class="failed">失败</span>
            </el-tooltip>
            <span v-else class="muted">{{ stageLabel(row.stage) }}</span>
          </template>
        </el-table-column>
      </el-table>
      <p v-if="info && history.length === 0" class="empty-tip">暂无导出记录</p>
    </div>
  </el-dialog>
</template>
<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { ElMessage, ElNotification } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import { buildLogExportDownloadUrl, logApi } from "@/api/modules/platform/log";

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void }>();

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit("update:modelValue", value)
});

const info = ref<LogExportInfo | null>(null);
const dateRange = ref<[string, string] | null>(null);
const currentTask = ref<LogExportTask | null>(null);
const history = ref<LogExportTask[]>([]);
const loading = ref(false);
const historyLoading = ref(false);
const starting = ref(false);
const notifiedKey = ref("");
let pollTimer: number | undefined;

const runningTask = computed(() => (currentTask.value?.status === "RUNNING" ? currentTask.value : null));

const ensurePolling = () => {
  if (pollTimer !== undefined) return;
  pollTimer = window.setInterval(() => {
    if (document.visibilityState !== "visible") return;
    void pollCurrent(true);
  }, 2000);
};

const stopPolling = () => {
  if (pollTimer !== undefined) {
    window.clearInterval(pollTimer);
    pollTimer = undefined;
  }
};

const terminalKey = (task: LogExportTask | null) =>
  task && task.status !== "RUNNING" ? `${task.taskId}:${task.status}` : "";

const applyCurrent = (task: LogExportTask | null, notify: boolean) => {
  currentTask.value = task;
  if (!task || task.status === "RUNNING") return;
  const key = terminalKey(task);
  if (notifiedKey.value === key) return;
  notifiedKey.value = key;
  if (!notify) return;
  if (task.status === "DONE") {
    ElNotification.success({
      title: "进程日志导出完成",
      message: task.fileName ? `已生成 ${task.fileName}，可在导出历史中下载` : "压缩包已生成，可在导出历史中下载"
    });
  } else {
    ElNotification.error({
      title: "进程日志导出失败",
      message: task.error || "请稍后重试"
    });
  }
  void loadHistory().catch(() => {});
};

const pollCurrent = async (notify: boolean) => {
  try {
    const { data } = await logApi().exportCurrent();
    applyCurrent(data ?? null, notify);
  } catch {
    //轮询偶发失败静默处理，下一轮继续
  }
};

const loadHistory = async () => {
  historyLoading.value = true;
  try {
    const { data } = await logApi().exportHistory({ pageNum: 1, pageSize: 20 });
    history.value = data?.data ?? [];
  } finally {
    historyLoading.value = false;
  }
};

const loadAll = async () => {
  loading.value = true;
  try {
    const [infoRes, currentRes, historyRes] = await Promise.all([
      logApi().exportInfo(),
      logApi().exportCurrent(),
      logApi().exportHistory({ pageNum: 1, pageSize: 20 })
    ]);
    info.value = infoRes.data;
    history.value = historyRes.data?.data ?? [];
    if (info.value) {
      if (!dateRange.value) {
        dateRange.value = [info.value.today, info.value.today];
      }
    } else {
      dateRange.value = null;
    }
    applyCurrent(currentRes.data ?? null, false);
    notifiedKey.value = terminalKey(currentRes.data ?? null);
    ensurePolling();
  } finally {
    loading.value = false;
  }
};

const resetState = () => {
  info.value = null;
  dateRange.value = null;
  currentTask.value = null;
  history.value = [];
  notifiedKey.value = "";
  starting.value = false;
};

const disabledDate = (time: Date) => {
  const today = info.value?.today;
  if (!today) return false;
  return time.getTime() > new Date(`${today}T23:59:59`).getTime();
};

const startExport = async () => {
  if (starting.value || runningTask.value) return;
  if (!dateRange.value || dateRange.value.length !== 2 || !dateRange.value[0] || !dateRange.value[1]) {
    ElMessage.warning("请选择日期范围");
    return;
  }
  const [from, to] = dateRange.value;
  if (from > to) {
    ElMessage.warning("起始日期不能晚于结束日期");
    return;
  }
  if (info.value && info.value.today && to > info.value.today) {
    ElMessage.warning("结束日期不能晚于今天");
    return;
  }
  const days = Math.floor((Date.parse(`${to}T00:00:00`) - Date.parse(`${from}T00:00:00`)) / 86400000) + 1;
  if (info.value && info.value.maxRangeDays && days > info.value.maxRangeDays) {
    ElMessage.warning(`日期跨度不能超过 ${info.value.maxRangeDays} 天`);
    return;
  }
  const params: LogExportStartParams = { dateFrom: from, dateTo: to };
  starting.value = true;
  try {
    await logApi().exportStart(params);
    notifiedKey.value = "";
    await pollCurrent(true);
    await loadHistory();
    ensurePolling();
    ElMessage.success("已开始导出，可关闭弹窗继续其他操作");
  } finally {
    starting.value = false;
  }
};

const download = (task: LogExportTask) => {
  window.open(buildLogExportDownloadUrl(task.taskId), "_blank");
};

const stageLabel = (stage?: string) => {
  const map: Record<string, string> = {
    PREPARING: "准备中",
    MERGING: "合并中",
    SAVING: "打包中",
    DONE: "已完成",
    FAILED: "失败"
  };
  return stage ? map[stage] ?? stage : "-";
};

const statusLabel = (status?: string) => {
  const map: Record<string, string> = { RUNNING: "进行中", DONE: "已完成", FAILED: "失败" };
  return status ? map[status] ?? status : "-";
};

const statusTag = (status?: string): "success" | "danger" | "warning" | "info" => {
  if (status === "DONE") return "success";
  if (status === "FAILED") return "danger";
  if (status === "RUNNING") return "warning";
  return "info";
};

const formatNumber = (value?: number | null) => Number(value ?? 0).toLocaleString("zh-CN");

const formatBytes = (value?: number | null) => {
  const bytes = Number(value ?? 0);
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let num = bytes;
  let index = 0;
  while (num >= 1024 && index < units.length - 1) {
    num /= 1024;
    index++;
  }
  return `${num.toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
};

const formatTime = (value?: string) => {
  if (!value) return "-";
  return String(value).replace("T", " ").slice(0, 19);
};

watch(
  () => props.modelValue,
  open => {
    if (open) {
      resetState();
      void loadAll().catch(() => {});
    } else {
      stopPolling();
    }
  }
);

onBeforeUnmount(stopPolling);
</script>
<style lang="scss" scoped>
.log-export {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.export-form {
  margin-bottom: 0;

  .form-tip {
    margin-left: 10px;
    font-size: 12px;
    line-height: 18px;
    color: var(--el-text-color-secondary);
  }
}

.btn-text {
  margin-left: 4px;
}

.running-box {
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);

  .running-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;
    font-size: 13px;
    font-weight: 600;
  }

  .stage {
    color: var(--el-color-primary);
    font-weight: 400;
  }

  .running-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
    margin-top: 8px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.history-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 4px;
  font-size: 13px;
  font-weight: 600;
}

.range {
  margin-left: 6px;
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.expired,
.muted {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

.failed {
  font-size: 12px;
  color: var(--el-color-danger);
  cursor: help;
}

.empty-tip {
  margin: 0;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  text-align: center;
}
</style>
