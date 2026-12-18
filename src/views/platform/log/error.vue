<template>
  <div class="table-box">
    <ProTable
      :columns="columns"
      :pagination="true"
      :request-api="logApi().getErrorLog"
      :default-sort="{ prop: 'createTime', order: 'descending' }"
    >
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button v-auth="PERMS.LOG_ERROR_LIST" icon="View" link type="info" @click="viewLog(scope.row.stackTrace)" />
      </template>
    </ProTable>
    <ErrorDialog ref="errorDialogRef" />
  </div>
</template>
<script lang="tsx" setup>
import { logApi } from "@/api/modules/platform/log";
import { PERMS } from "@/utils/perms";
import ProTable from "@/components/ProTable/index.vue";
import ErrorDialog from "@/views/platform/log/errorDialog.vue";
import { reactive, ref } from "vue";
import { ColumnProps } from "@/components/ProTable/interface";

const errorDialogRef = ref<InstanceType<typeof ErrorDialog>>();
const columns = reactive<ColumnProps<ErrorLogProps>[]>([
  { type: "index", label: "序号", width: 60 },
  { prop: "id", label: "ID", width: 200, sortable: true, search: { el: "input" }, changeSortable: true },
  {
    prop: "createTime",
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
  { prop: "user", label: "操作人员", width: 200, sortable: false, search: { el: "input" }, changeSortable: false },
  { prop: "traceId", label: "跟踪ID", width: 200, sortable: true, search: { el: "input" }, changeSortable: true },
  {
    prop: "stackTrace",
    label: "错误详情",
    align: "left",
    showOverflowTooltip: false,
    minWidth: 200,
    sortable: false,
    search: { el: "input" },
    changeSortable: false,
    render: scope => {
      return <div>{scope.row.stackTrace?.split("\n")[0]}</div>;
    }
  },
  { prop: "operation", label: "操作", width: 80, fixed: "right" }
]);
const viewLog = (stackTrace?: string) => {
  errorDialogRef.value?.acceptParams(stackTrace);
};
</script>
<style lang="scss" scoped></style>
