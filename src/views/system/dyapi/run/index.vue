<template>
  <div class="table-box">
    <div v-if="ownerId" class="df-run-filter">
      <span>当前筛选：{{ ownerTypeLabel }}「{{ ownerName || ownerId }}」</span>
      <el-button link type="primary" @click="clearOwnerFilter">查看全部</el-button>
    </div>
    <ProTable ref="proTableRef" :columns="columns" :request-api="requestApi" :tool-button="['refresh']">
      <template #operation="scope">
        <el-tooltip content="详情" placement="top">
          <el-button class="minBtn" icon="View" link type="primary" @click="openDetail(scope.row)" />
        </el-tooltip>
        <el-tooltip v-if="scope.row.status === 'RUNNING'" content="取消运行" placement="top">
          <span class="minBtn">
            <el-popconfirm :hide-after="0" :title="`确定取消运行中的实例[${scope.row.id}]？`" width="240" @confirm="cancelRun(scope.row)">
              <template #reference>
                <el-button :loading="cancelingId === scope.row.id" icon="CircleClose" link type="danger" />
              </template>
            </el-popconfirm>
          </span>
        </el-tooltip>
      </template>
    </ProTable>
  </div>
</template>

<script lang="tsx" setup>
import { computed, onBeforeUnmount, reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import type { PageResult, ResultData } from "@/api/interface";
import { dataFlow } from "@/api/modules/system/dataFlow";

/**
 * 数据流记录（通用页）：按宿主归属过滤——动态接口或定时任务的流程运行。
 * <p>入口：接口行操作 / 任务行操作，携带 ownerType/ownerId 查询参数；列表存在运行中实例时每 3 秒自动刷新。</p>
 */
defineOptions({ name: "DataFlowRunList" });

const route = useRoute();
const router = useRouter();
const proTableRef = ref<ProTableInstance>();
const cancelingId = ref<string>();

/** 宿主过滤（URL 查询参数带入，可在页内清除） */
const ownerType = ref<string>((route.query.ownerType as string) ?? "");
const ownerId = ref<string>((route.query.ownerId as string) ?? "");
const ownerName = ref<string>((route.query.ownerName as string) ?? "");
const ownerTypeLabel = computed(() => (ownerType.value === "TASK" ? "定时任务" : "动态接口"));

const OWNER_OPTIONS = [
  { label: "动态接口", value: "API" },
  { label: "定时任务", value: "TASK" }
];

const RUN_STATUS_OPTIONS = [
  { label: "运行中", value: "RUNNING" },
  { label: "成功", value: "SUCCESS" },
  { label: "失败", value: "FAILED" },
  { label: "已取消", value: "CANCELED" }
];

const TRIGGER_OPTIONS = [
  { label: "手动", value: "MANUAL" },
  { label: "动态接口", value: "API" },
  { label: "定时任务", value: "CRON" }
];

const RUN_STATUS_TAG: Record<string, "success" | "danger" | "warning" | "info"> = {
  RUNNING: "warning",
  SUCCESS: "success",
  FAILED: "danger",
  CANCELED: "info"
};

const RUN_STATUS_LABEL: Record<string, string> = {
  RUNNING: "运行中",
  SUCCESS: "成功",
  FAILED: "失败",
  CANCELED: "已取消"
};

const OWNER_LABEL: Record<string, string> = { API: "动态接口", TASK: "定时任务" };

const TRIGGER_LABEL: Record<string, string> = {
  MANUAL: "手动",
  API: "动态接口",
  CRON: "定时任务"
};

const triggerLabel = (type?: string) => (type ? TRIGGER_LABEL[type] ?? type : "-");

/** 运行中实例的心跳文案（>60 秒无活动提示疑似中断） */
const describeHeartbeat = (row: DataFlowRun): string => {
  if (!row.heartbeatAt) return "无心跳";
  const time = new Date(String(row.heartbeatAt).replace(" ", "T")).getTime();
  if (Number.isNaN(time)) return "无心跳";
  const seconds = Math.max(0, Math.floor((Date.now() - time) / 1000));
  return seconds > 60 ? `疑似中断（${seconds} 秒无活动）` : `最近活动 ${seconds} 秒前`;
};

const columns = reactive<ColumnProps<DataFlowRun>[]>([
  {
    prop: "ownerType",
    label: "宿主",
    minWidth: 210,
    enum: OWNER_OPTIONS,
    search: { el: "select" },
    render: scope => (
      <span class="df-run-owner">
        <el-tag size="small" type={scope.row.ownerType === "TASK" ? "warning" : "primary"}>
          {OWNER_LABEL[scope.row.ownerType] ?? scope.row.ownerType}
        </el-tag>
        <span class="df-run-owner__name">{scope.row.ownerName ?? scope.row.ownerId}</span>
      </span>
    )
  },
  {
    prop: "status",
    label: "状态",
    width: 100,
    enum: RUN_STATUS_OPTIONS,
    search: { el: "select" },
    render: scope => (
      <el-tag type={RUN_STATUS_TAG[scope.row.status]}>{RUN_STATUS_LABEL[scope.row.status] ?? scope.row.status}</el-tag>
    )
  },
  {
    prop: "triggerType",
    label: "触发方式",
    width: 110,
    enum: TRIGGER_OPTIONS,
    search: { el: "select" },
    render: scope => <span>{triggerLabel(scope.row.triggerType)}</span>
  },
  {
    prop: "operatorName",
    label: "运行身份",
    minWidth: 120,
    search: { el: "input" },
    render: scope => <span>{scope.row.operatorName ?? "-"}</span>
  },
  {
    prop: "startedAt",
    label: "开始时间",
    width: 200,
    search: {
      el: "date-picker",
      span: 2,
      props: { type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss" }
    }
  },
  {
    prop: "durationMs",
    label: "耗时",
    width: 100,
    render: scope => <span>{formatDuration(scope.row.durationMs)}</span>
  },
  {
    prop: "rowsRead",
    label: "读取行数",
    width: 100,
    render: scope => <span>{scope.row.rowsRead ?? 0}</span>
  },
  {
    prop: "rowsWritten",
    label: "写入行数",
    width: 100,
    render: scope => <span>{scope.row.rowsWritten ?? 0}</span>
  },
  {
    prop: "currentNodeName",
    label: "当前节点",
    minWidth: 190,
    render: scope => {
      if (scope.row.status !== "RUNNING") return <span class="df-run-muted">-</span>;
      const heartbeat = (scope.row as any)._heartbeatText as string | undefined;
      const stale = Boolean(heartbeat?.startsWith("疑似中断"));
      return (
        <span class="df-run-current">
          <span class="df-run-current__node">{scope.row.currentNodeName ?? scope.row.currentNodeId ?? "准备中"}</span>
          <span class={["df-run-current__heartbeat", stale ? "is-stale" : ""]}>{heartbeat ?? "无心跳"}</span>
        </span>
      );
    }
  },
  {
    prop: "errorMessage",
    label: "错误信息",
    minWidth: 200,
    showOverflowTooltip: true
  },
  {
    prop: "operation",
    label: "操作",
    width: 90,
    fixed: "right"
  }
]);

// ==================== 自动刷新（仅存在运行中实例时） ====================

let pollTimer: number | undefined;

const stopPolling = () => {
  if (pollTimer !== undefined) {
    window.clearInterval(pollTimer);
    pollTimer = undefined;
  }
};

const startPolling = () => {
  if (pollTimer !== undefined) return;
  pollTimer = window.setInterval(() => {
    // 页面不可见时暂停轮询，回到前台后下一轮继续
    if (document.visibilityState !== "visible") return;
    proTableRef.value?.getTableList();
  }, 3000);
};

const requestApi = async (params: any): Promise<ResultData<PageResult<DataFlowRun>>> => {
  const { startedAt, ...rest } = params;
  const query: Record<string, any> = { ...rest };
  if (ownerType.value) query.ownerType = ownerType.value;
  if (ownerId.value) query.ownerId = ownerId.value;
  if (Array.isArray(startedAt) && startedAt.length === 2) {
    query.startTime = startedAt[0];
    query.endTime = startedAt[1];
  }
  const res = await dataFlow().runList(query);
  const page = res.data;
  const rows = (page?.data ?? []).map(row => ({ ...row, _heartbeatText: describeHeartbeat(row) }));
  if (page) page.data = rows;
  if (rows.some(row => row.status === "RUNNING")) {
    startPolling();
  } else {
    stopPolling();
  }
  return res;
};

onBeforeUnmount(stopPolling);

const clearOwnerFilter = () => {
  ownerType.value = "";
  ownerId.value = "";
  ownerName.value = "";
  proTableRef.value?.getTableList();
};

const openDetail = (row: DataFlowRun) => {
  router.push(`/system/dyapi/run/${row.id}`);
};

const cancelRun = (row: DataFlowRun) => {
  cancelingId.value = row.id;
  dataFlow()
    .cancel(row.id)
    .then(hit => {
      if (hit.data) {
        ElMessage.success("已发出取消请求");
      } else {
        ElMessage.info("该实例已结束，无需取消");
      }
    })
    .finally(() => {
      cancelingId.value = undefined;
      proTableRef.value?.getTableList();
    });
};

// ==================== 格式化 ====================

const formatDuration = (ms?: number): string => {
  if (ms === undefined || ms === null) return "-";
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`;
};
</script>

<style lang="scss" scoped>
.df-run-filter {
  display: flex;
  flex: none;
  gap: 8px;
  align-items: center;
  padding: 6px 12px;
  margin-bottom: var(--element-spacing);
  font-size: 13px;
  color: var(--el-text-color-regular);
  background: var(--el-color-primary-light-9);
  border-radius: 4px;
}

.df-run-owner {
  display: inline-flex;
  gap: 6px;
  align-items: baseline;
  min-width: 0;

  .df-run-owner__name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.df-run-current {
  display: inline-flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.35;

  .df-run-current__node {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .df-run-current__heartbeat {
    font-size: 12px;
    color: var(--el-text-color-secondary);

    &.is-stale {
      color: var(--el-color-danger);
    }
  }
}

.df-run-muted {
  color: var(--el-text-color-secondary);
}
</style>
