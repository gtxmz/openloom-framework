<template>
  <div class="table-box">
    <ProTable ref="proTableRef" :columns="columns" :pagination="true" :request-api="taskApi().getLogList" :request-auto="false">
      <!-- 表格 header 按钮 -->
      <template #tableHeader>
        <el-tooltip :enterable="false" content="清空所有定时任务的日志" effect="dark" placement="top">
          <el-button v-auth="PERMS.TASK_LOG_CLEAR" circle plain type="danger" @click="clearLog()">
            <Icon icon="ep:delete" width="20" />
          </el-button>
        </el-tooltip>
      </template>
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button v-auth="PERMS.TASK_LIST" class="minBtn" icon="View" link type="info" @click="openDialog(scope.row)" />
      </template>
    </ProTable>
    <LogDialog ref="logDialogRef" />
  </div>
</template>
<script lang="tsx" setup>
import { useRoute } from "vue-router";
import ProTable from "@/components/ProTable/index.vue";
import { onMounted, reactive, ref } from "vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { PERMS } from "@/utils/perms";
import { taskApi } from "@/api/modules/system/task";
import { Icon } from "@iconify/vue/offline";
import { ElMessage, ElMessageBox } from "element-plus";
import LogDialog from "./logDialog.vue";

const route = useRoute();
const taskId = route.params && route.params.jobId;
const name = route.params && route.params.jobName;
const proTableRef = ref<ProTableInstance>();
const logDialogRef = ref<InstanceType<typeof LogDialog>>();
const columns = reactive<ColumnProps<TaskLog>[]>([
  {
    prop: "name",
    minWidth: 140,
    label: "任务名",
    search: { el: "input" }
  },
  {
    prop: "taskId",
    minWidth: 140,
    label: "任务Id",
    search: { el: "input" }
  },
  {
    prop: "nodeId",
    minWidth: 140,
    label: "节点Id",
    search: { el: "input-number" }
  },
  {
    prop: "time",
    label: "执行时间",
    minWidth: 160,
    search: {
      el: "date-picker",
      span: 2,
      props: { type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss" }
    },
    sortable: true
  },
  {
    prop: "cost",
    label: "耗时(ms)",
    minWidth: 120,
    search: { el: "input-number-range" },
    sortable: true
  },
  {
    prop: "user",
    label: "用户",
    minWidth: 100,
    search: { el: "input" }
  },
  {
    prop: "success",
    label: "执行结果",
    minWidth: 100,
    search: { el: "select" },
    enum: [
      { label: "成功", value: true },
      { label: "失败", value: false }
    ],
    render: scope => {
      return (
        <el-tag type={scope.row.success === void 0 ? "info" : scope.row.success ? "success" : "danger"}>
          {scope.row.success === void 0 ? "执行中" : scope.row.success ? "成功" : "失败"}
        </el-tag>
      );
    }
  },
  { prop: "operation", label: "操作", width: 100, fixed: "right" }
]);
const openDialog = (row: TaskLog) => {
  logDialogRef.value?.open(row);
};
const clearLog = () => {
  ElMessageBox({
    title: "提示",
    message: () => {
      return (
        <div class="message-box">
          <span>确定清空</span>
          <el-tag type="warning">所有定时任务</el-tag>
          <span>的日志？</span>
          <el-alert type="error" closable={false}>
            请注意：清空后数据无法恢复
          </el-alert>
        </div>
      );
    },
    showCancelButton: true,
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning",
    boxType: "confirm"
  })
    .then(() => {
      taskApi()
        .clearLog()
        .then(() => {
          ElMessage.success("操作成功！");
          proTableRef.value?.getTableList();
        });
    })
    .catch(() => {});
};
onMounted(() => {
  proTableRef.value!.searchParam.name = name;
  proTableRef.value!.searchParam.taskId = taskId;
  proTableRef.value!.getTableList();
});
</script>
<style lang="scss" scoped></style>
