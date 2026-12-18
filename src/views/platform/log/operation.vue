<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :pagination="true"
      :request-api="logApi().getOpLogList"
      :default-sort="{ prop: 'time', order: 'descending' }"
      @refresh="onRefresh"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader="">
        <LogPayloadBar ref="payloadBarRef" type="op" variant="icon" />
      </template>
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button
          v-auth="PERMS.LOG_OP_LIST"
          :loading="viewingId === scope.row.id"
          icon="View"
          link
          type="info"
          @click="viewLog(scope.row)"
        />
      </template>
    </ProTable>
    <OperationDialog ref="operationDialogRef" />
  </div>
</template>
<!--操作日志（接口带@Log注解的日志，一般记录重要操作）-->
<script lang="tsx" setup>
import { ColumnProps } from "@/components/ProTable/interface";
import { reactive, ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { logApi } from "@/api/modules/platform/log";
import OperationDialog from "./operationDialog.vue";
import LogPayloadBar from "./LogPayloadBar.vue";
import { PERMS } from "@/utils/perms";

const proTableRef = ref<InstanceType<typeof ProTable>>();
const operationDialogRef = ref<InstanceType<typeof OperationDialog>>();
const payloadBarRef = ref<InstanceType<typeof LogPayloadBar>>();
const viewingId = ref("");
const onRefresh = () => payloadBarRef.value?.refresh();
const columns = reactive<ColumnProps<OpLogProps>[]>([
  { type: "index", label: "序号", width: 60 },
  { prop: "url", label: "请求地址", minWidth: 200, search: { el: "input" }, sortable: false, changeSortable: false },
  { prop: "traceId", label: "跟踪ID", width: 180, search: { el: "input" } },
  { prop: "module", label: "模块", width: 120, sortable: false, search: { el: "input" }, changeSortable: false },
  {
    prop: "businessType",
    label: "操作类型",
    width: 120,
    sortable: false,
    enum: [
      { label: "新增", value: "ADD" },
      { label: "更新", value: "UPDATE" },
      { label: "新增或更新", value: "ADD_OR_UPDATE" },
      { label: "批量导入", value: "BATCH_IMPORT" },
      { label: "删除", value: "DELETE" },
      { label: "查询", value: "SELECT" },
      { label: "其他", value: "OTHER" }
    ],
    fieldNames: { label: "label", value: "value" },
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
  { prop: "cost", label: "耗时(ms)", width: 140, sortable: true, search: { el: "input-number-range" }, changeSortable: true },
  { prop: "operation", label: "操作", width: 80, fixed: "right" }
]);
const viewLog = (log: OpLogProps) => {
  viewingId.value = log.id;
  logApi()
    .getOpLogDetail(log.id)
    .then(res => operationDialogRef.value?.acceptParams(res.data))
    .finally(() => (viewingId.value = ""));
};
</script>
<style lang="scss" scoped></style>
