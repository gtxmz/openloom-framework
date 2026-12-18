<template>
  <el-dialog v-model="visible" class="fire-dialog" title="计划执行记录" width="1250px" append-to-body destroy-on-close>
    <div class="fire-tip">展示每个计划时刻的登记、认领与收尾结果；MISSED 表示错过补执行窗口，可点「补跑」重新执行该任务。</div>
    <div class="fire-table">
      <ProTable
        ref="proTableRef"
        :columns="columns"
        :request-api="taskApi().fireList"
        :init-param="initParam"
        :pagination="true"
        :default-sort="{ prop: 'fireTime', order: 'descending' }"
      />
    </div>
  </el-dialog>
</template>

<script lang="tsx" setup>
import { reactive, ref } from "vue";
import { ElMessage } from "element-plus";
import { taskApi } from "@/api/modules/system/task";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps } from "@/components/ProTable/interface";

const visible = ref(false);
const proTableRef = ref();
const initParam = reactive<Record<string, string>>({});

const statusType: Record<TaskFireStatus, string> = {
  PENDING: "info",
  CLAIMED: "primary",
  RUNNING: "primary",
  SUCCESS: "success",
  FAILED: "danger",
  SKIPPED: "info",
  MISSED: "warning",
  RETRY: "warning",
  STALE: "danger"
};

const modeLabel: Record<TaskScheduleMode, string> = {
  CLUSTER_SINGLE: "全集群单次",
  ALL_NODES: "每节点各一次",
  LEADER_ONLY: "仅主节点"
};

const triggerLabel: Record<TaskFireTriggerType, string> = {
  CRON: "cron 到点",
  MANUAL: "手动触发",
  RETRY: "失败重试",
  MISFIRE: "漏执行标记",
  REPLAY: "人工补跑"
};

const replay = (row: TaskFire) => {
  taskApi()
    .replayFire(row.id)
    .then(() => {
      ElMessage.success("已登记补跑，请稍后刷新查看结果");
      proTableRef.value?.getTableList();
    });
};

const columns = reactive<ColumnProps<TaskFire>[]>([
  {
    prop: "jobKey",
    label: "任务",
    minWidth: 150,
    search: { el: "input" }
  },
  {
    prop: "fireTime",
    label: "计划时刻",
    width: 170,
    sortable: true,
    search: {
      el: "date-picker",
      span: 2,
      props: { type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss" }
    }
  },
  {
    prop: "status",
    label: "状态",
    width: 110,
    search: { el: "select" },
    enum: [
      { label: "待认领", value: "PENDING" },
      { label: "已认领", value: "CLAIMED" },
      { label: "执行中", value: "RUNNING" },
      { label: "成功", value: "SUCCESS" },
      { label: "失败", value: "FAILED" },
      { label: "跳过", value: "SKIPPED" },
      { label: "错过", value: "MISSED" },
      { label: "待重试", value: "RETRY" },
      { label: "失联作废", value: "STALE" }
    ],
    render: scope => <el-tag type={statusType[scope.row.status] as any}>{scope.row.status}</el-tag>
  },
  {
    prop: "triggerType",
    label: "触发来源",
    width: 110,
    search: { el: "select" },
    enum: [
      { label: "cron 到点", value: "CRON" },
      { label: "手动触发", value: "MANUAL" },
      { label: "失败重试", value: "RETRY" },
      { label: "人工补跑", value: "REPLAY" }
    ],
    render: scope => triggerLabel[scope.row.triggerType] || scope.row.triggerType
  },
  {
    prop: "scheduleMode",
    label: "调度语义",
    width: 120,
    render: scope => modeLabel[scope.row.scheduleMode] || scope.row.scheduleMode
  },
  {
    prop: "nodeScope",
    label: "执行范围",
    width: 130,
    render: scope => (scope.row.nodeScope === "*" ? "全集群" : scope.row.nodeScope)
  },
  {
    prop: "nodeId",
    label: "认领节点",
    width: 130,
    render: scope => scope.row.nodeId || <span>-</span>
  },
  {
    prop: "attempts",
    label: "尝试",
    width: 80,
    render: scope => `${scope.row.attempts ?? 0}/${scope.row.maxAttempts ?? 0}`
  },
  {
    prop: "nextRetryTime",
    label: "下次重试",
    width: 170,
    render: scope => scope.row.nextRetryTime || <span>-</span>
  },
  {
    prop: "finishTime",
    label: "完成时间",
    width: 170,
    render: scope => scope.row.finishTime || <span>-</span>
  },
  {
    prop: "error",
    label: "失败原因",
    minWidth: 200,
    showOverflowTooltip: true,
    render: scope => scope.row.error || <span>-</span>
  },
  {
    prop: "operation",
    label: "操作",
    width: 90,
    fixed: "right",
    render: scope => (
      <el-popconfirm
        title={`确定对任务[${scope.row.jobKey}]立即补跑一次？`}
        width={220}
        hide-after={0}
        onConfirm={() => replay(scope.row)}
      >
        {{ reference: () => <el-button link type="primary" icon="RefreshRight" /> }}
      </el-popconfirm>
    )
  }
]);

/** 打开记录查看：可预置任务名过滤 */
const open = (jobKey?: string) => {
  initParam.jobKey = jobKey || "";
  visible.value = true;
  proTableRef.value?.getTableList();
};

defineExpose({ open });
</script>

<style lang="scss" scoped>
.fire-tip {
  flex: none;
  margin-bottom: 8px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.fire-table {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
</style>

<style lang="scss">
.fire-dialog {
  // 固定弹窗高度，内容超出时由表格主体内部滚动
  display: flex;
  flex-direction: column;
  height: 70vh;
  overflow: hidden;

  .el-dialog__body {
    flex: 1;
    min-height: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .fire-table .pro-table-wrapper,
  .fire-table .table-main {
    min-height: 0;
  }
}
</style>
