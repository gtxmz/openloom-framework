<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :pagination="true"
      :request-api="logApi().getAccessLog"
      :default-sort="{ prop: 'time', order: 'descending' }"
      @refresh="onRefresh"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader="">
        <LogPayloadBar ref="payloadBarRef" type="access" variant="icon" />
        <span v-auth="PERMS.LOG_ACCESS_CHANGE_STATUS" style="margin: 0 10px">日志记录开关</span>
        <el-switch
          v-model="status"
          v-auth="PERMS.LOG_ACCESS_CHANGE_STATUS"
          :loading="changingStatus || status === undefined"
          @change="onStatusChange"
        />
      </template>
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button
          v-auth="PERMS.LOG_ACCESS_LIST"
          :loading="viewingId === scope.row.id"
          icon="View"
          link
          type="info"
          @click="viewLog(scope.row)"
        />
      </template>
    </ProTable>
    <AccessDialog ref="accessDialogRef" />
  </div>
</template>
<!--访问日志（所有访问本系统接口的记录，带@AccessLogIgnore注解的接口不会记录）-->
<script lang="tsx" setup>
import { ColumnProps } from "@/components/ProTable/interface";
import { onMounted, reactive, ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { logApi } from "@/api/modules/platform/log";
import { ElMessage, ElMessageBox } from "element-plus";
import AccessDialog from "./accessDialog.vue";
import LogPayloadBar from "./LogPayloadBar.vue";
import { PERMS } from "@/utils/perms";

const proTableRef = ref<InstanceType<typeof ProTable>>();
const accessDialogRef = ref<InstanceType<typeof AccessDialog>>();
const payloadBarRef = ref<InstanceType<typeof LogPayloadBar>>();
const onRefresh = () => payloadBarRef.value?.refresh();
const status = ref<boolean>();
const changingStatus = ref(false);
const viewingId = ref("");
const columns = reactive<ColumnProps<AccessLogProps>[]>([
  { type: "index", label: "序号", width: 60 },
  { prop: "url", label: "请求地址", minWidth: 200, search: { el: "input" }, sortable: false, changeSortable: false },
  { prop: "traceId", label: "跟踪ID", minWidth: 120, search: { el: "input" } },
  {
    prop: "method",
    label: "请求方式",
    width: 120,
    sortable: false,
    enum: [
      { label: "GET", value: "GET" },
      { label: "POST", value: "POST" },
      { label: "PUT", value: "PUT" },
      { label: "DELETE", value: "DELETE" },
      { label: "PATCH", value: "PATCH" }
    ],
    search: { el: "select" },
    changeSortable: false
  },
  { prop: "user", label: "操作人员", minWidth: 120, sortable: false, search: { el: "input" }, changeSortable: false },
  { prop: "ip", label: "操作IP", minWidth: 120, sortable: false, search: { el: "input" }, changeSortable: false },
  {
    prop: "success",
    label: "操作状态",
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
    label: "操作日期",
    width: 200,
    sortable: true,
    search: {
      el: "date-picker",
      span: 2,
      props: { type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss" }
    },
    changeSortable: true
  },
  {
    prop: "cost",
    label: "耗时(ms)",
    width: 140,
    sortable: true,
    search: { el: "input-number-range" },
    changeSortable: true
  },
  { prop: "browserId", label: "浏览器指纹", width: 150, isShow: false, search: { el: "input" } },
  { prop: "operation", label: "操作", width: 80, fixed: "right" }
]);
const viewLog = (log: AccessLogProps) => {
  viewingId.value = log.id;
  logApi()
    .getAccessLogDetail(log.id)
    .then(res => accessDialogRef.value?.acceptParams(res.data))
    .finally(() => (viewingId.value = ""));
};
const onStatusChange = (val: boolean | string | number) => {
  ElMessageBox.confirm(
    `确认${val ? "启用" : "停用"}访问日志吗？<br />${val ? "启用后<span style='color:red'>系统性能会降低</span>，建议需要调试问题时开启<br />注意：带<span style='color:rgb(237, 197, 67)'>@AccessLogIgnore</span>注解的接口不会记录日志" : ""}`,
    "提示",
    {
      confirmButtonText: "确认",
      cancelButtonText: "取消",
      dangerouslyUseHTMLString: true,
      type: "warning"
    }
  )
    .then(() => {
      changingStatus.value = true;
      logApi()
        .changeAccessLogStatus(status.value!)
        .then(() => {
          changingStatus.value = false;
          ElMessage.success("操作成功！");
        })
        .catch(() => {
          status.value = !status.value;
          changingStatus.value = false;
        });
    })
    .catch(() => {
      status.value = !val;
    });
};

onMounted(() => {
  logApi()
    .getAccessLogStatus()
    .then(res => {
      status.value = res.data;
    })
    .catch(() => (status.value = undefined));
});
</script>
<style lang="scss" scoped></style>
