<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :pagination="true"
      :request-api="logApi().getReqLogList"
      :default-sort="{ prop: 'time', order: 'descending' }"
      @refresh="onRefresh"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader="">
        <LogPayloadBar ref="payloadBarRef" type="req" variant="icon" />
      </template>
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button
          v-auth="PERMS.LOG_REQ_LIST"
          :loading="viewingId === scope.row.id"
          class="minBtn"
          icon="View"
          link
          type="info"
          @click="viewLog(scope.row)"
        />
        <el-tooltip :enterable="false" :disabled="scope.row.success" content="" effect="dark" placement="top">
          <template #content>重推</template>
          <el-button
            v-auth="PERMS.LOG_REQ_RE_PUSH"
            :disabled="
              !scope.row.retryable || scope.row.success || !scope.row.finish || (!!rePushId && rePushId !== scope.row.id)
            "
            :loading="rePushId === scope.row.id"
            class="minBtn"
            icon="Upload"
            link
            type="info"
            @click="rePush(scope.row.id)"
          />
        </el-tooltip>
      </template>
    </ProTable>
    <ReqDialog ref="reqDialogRef" />
    <ReqRetryDialog ref="reqRetryDialogRef" />
  </div>
</template>
<!--请求外部接口的日志-->
<script lang="tsx" setup>
import { logApi } from "@/api/modules/platform/log";
import ProTable from "@/components/ProTable/index.vue";
import ReqDialog from "@/views/platform/log/reqDialog.vue";
import ReqRetryDialog from "@/views/platform/log/reqRetryDialog.vue";
import LogPayloadBar from "@/views/platform/log/LogPayloadBar.vue";
import { reactive, ref } from "vue";
import { ColumnProps } from "@/components/ProTable/interface";
import { ElMessage } from "element-plus";
import { PERMS } from "@/utils/perms";

const proTableRef = ref<InstanceType<typeof ProTable>>();
const reqDialogRef = ref<InstanceType<typeof ReqDialog>>();
const reqRetryDialogRef = ref<InstanceType<typeof ReqRetryDialog>>();
const payloadBarRef = ref<InstanceType<typeof LogPayloadBar>>();
const onRefresh = () => payloadBarRef.value?.refresh();
const rePushId = ref("");
const viewingId = ref("");
const columns = reactive<ColumnProps<ReqLogProps>[]>([
  { type: "index", label: "序号", width: 60 },
  { prop: "code", label: "接口编码", width: 180, sortable: false, search: { el: "input" }, changeSortable: false },
  { prop: "name", label: "接口名称", width: 180, sortable: false, search: { el: "input" }, changeSortable: false },
  { prop: "url", label: "请求地址", minWidth: 200, sortable: false, search: { el: "input" }, changeSortable: false },
  {
    prop: "method",
    label: "请求类型",
    width: 120,
    sortable: false,
    enum: [
      { label: "GET", value: "GET" },
      { label: "POST", value: "POST" },
      { label: "PUT", value: "PUT" },
      { label: "DELETE", value: "DELETE" }
    ],
    search: { el: "select" },
    changeSortable: false
  },
  {
    prop: "success",
    label: "请求结果",
    width: 120,
    sortable: false,
    enum: [
      { label: "成功", value: true },
      { label: "失败", value: false }
    ],
    search: { el: "select" },
    changeSortable: false,
    render: scope => {
      return <el-tag type={scope.row.success ? "success" : "danger"}>{scope.row.success ? "成功" : "失败"}</el-tag>;
    }
  },
  {
    prop: "time",
    label: "时间",
    width: 200,
    sortable: true,
    search: {
      el: "date-picker",
      span: 2,
      props: { type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss" }
    },
    changeSortable: true
  },
  { prop: "cost", label: "耗时(ms)", width: 140, sortable: true, search: { el: "input-number-range" }, changeSortable: false },
  { prop: "user", label: "用户", width: 200, sortable: false, search: { el: "input" }, changeSortable: false },
  {
    prop: "retryCount",
    label: "重试次数",
    width: 130,
    sortable: true,
    search: { el: "input-number-range" },
    changeSortable: false,
    render: scope => {
      return (
        <>
          <el-link onClick={() => showRetryLog(scope.row.id)}>{scope.row.retryCount}</el-link>
        </>
      );
    }
  },
  {
    prop: "finish",
    label: "请求状态",
    width: 120,
    sortable: false,
    enum: [
      { label: "已完成", value: true },
      { label: "重试中", value: false }
    ],
    search: { el: "select" },
    changeSortable: false,
    render: scope => {
      return <el-tag type={scope.row.finish ? "success" : "info"}>{scope.row.finish ? "已完成" : "重试中"}</el-tag>;
    }
  },
  { prop: "operation", label: "操作", width: 80, fixed: "right" }
]);
const viewLog = (log: ReqLogProps) => {
  viewingId.value = log.id;
  logApi()
    .getReqLogDetail(log.id)
    .then(res => reqDialogRef.value?.acceptParams(res.data))
    .finally(() => (viewingId.value = ""));
};
const showRetryLog = (id: string) => {
  reqRetryDialogRef.value?.acceptParams(id);
  return true;
};
const rePush = (id: string) => {
  rePushId.value = id;
  logApi()
    .rePushReqLog(id)
    .then(() => {
      rePushId.value = "";
      ElMessage.success("重推完成！");
      proTableRef.value?.getTableList();
    })
    .catch(() => (rePushId.value = ""));
};
</script>
<style lang="scss" scoped></style>
