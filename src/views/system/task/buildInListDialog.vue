<template>
  <el-dialog
    v-model="show"
    :close-on-click-modal="false"
    body-class="dialog-body"
    destroy-on-close
    draggable
    title="内置任务列表"
    width="920px"
  >
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :pagination="false"
      :request-api="taskApi().getBuildInList"
      :show-search="false"
      :tool-button="false"
    >
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button
          :disabled="!hasPerms(PERMS.TASK_LIST)"
          class="minBtn"
          icon="View"
          link
          type="info"
          @click="toJobLog(scope.row)"
        />
      </template>
    </ProTable>
    <template #footer>
      <span class="dialog-footer">
        <el-button type="primary" @click="close">关 闭</el-button>
      </span>
    </template>
  </el-dialog>
</template>
<script lang="tsx" setup>
import ProTable from "@/components/ProTable/index.vue";
import { taskApi } from "@/api/modules/system/task";
import { reactive, ref } from "vue";
import { ColumnProps } from "@/components/ProTable/interface";
import { hasPerms, PERMS } from "@/utils/perms";
import { router } from "@/routers";

const columns = reactive<ColumnProps<Task>[]>([
  {
    prop: "name",
    minWidth: 140,
    label: "任务名",
    search: { el: "input" }
  },
  {
    prop: "cronExpression",
    label: "cron表达式",
    minWidth: 140
  },
  {
    prop: "lastRunTime",
    label: "上次运行时间",
    minWidth: 160
  },
  {
    prop: "nextRunTime",
    label: "下次运行时间",
    minWidth: 160
  },
  {
    prop: "concurrent",
    label: "允许并发",
    minWidth: 100,
    render: scope => {
      return <el-switch model-value={scope.row.concurrent} active-value={true} inactive-value={false} disabled />;
    }
  },
  {
    prop: "enable",
    label: "状态",
    minWidth: 100,
    render: scope => {
      return <el-switch model-value={scope.row.enable} active-value={true} inactive-value={false} disabled />;
    }
  },
  { prop: "operation", label: "日志", width: 80, fixed: "right" }
]);

const show = ref(false);
const open = () => {
  show.value = true;
};
const close = () => {
  show.value = false;
};
const toJobLog = (row: Task) => {
  const jobName = row.name || "0";
  router.push("/system/task/log/name/" + jobName);
};
defineExpose({
  open
});
</script>
<style lang="scss" scoped>
.dialog-body {
  height: 500px;
}
</style>
