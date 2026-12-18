<template>
  <el-dialog v-model="showDialog" title="重试日志" width="1200px" draggable destroy-on-close :close-on-click-modal="false">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :request-api="logApi().getReqRetryLogList"
      :pagination="false"
      :show-search="false"
      :tool-button="false"
      :init-param="id"
    >
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button v-auth="PERMS.LOG_REQ_LIST" type="info" link icon="View" @click="viewLog(scope.row)" />
      </template>
    </ProTable>
  </el-dialog>
  <ReqDialog ref="reqDialogInRetryRef" />
</template>
<script setup lang="tsx">
import { logApi } from "@/api/modules/platform/log";
import { reactive, ref } from "vue";
import { ColumnProps } from "@/components/ProTable/interface";
import { PERMS } from "@/utils/perms";
import ProTable from "@/components/ProTable/index.vue";
import ReqDialog from "@/views/platform/log/reqDialog.vue";

const showDialog = ref(false);
const id = ref({ logId: "" });
const reqDialogInRetryRef = ref<InstanceType<typeof ReqDialog>>();
const columns = reactive<ColumnProps<Omit<ReqLogProps, "retryCount" | "finish">>[]>([
  { type: "index", label: "序号", width: 60 },
  { prop: "code", label: "接口编码", width: 120, search: { el: "input" } },
  { prop: "name", label: "接口名称", width: 150, search: { el: "input" } },
  { prop: "url", label: "请求地址", search: { el: "input" } },
  {
    prop: "method",
    label: "请求类型",
    width: 120,
    enum: [
      { label: "GET", value: "GET" },
      { label: "POST", value: "POST" },
      { label: "PUT", value: "PUT" },
      { label: "DELETE", value: "DELETE" }
    ],
    search: { el: "select" }
  },
  {
    prop: "success",
    label: "请求结果",
    width: 100,
    enum: [
      { label: "成功", value: true },
      { label: "失败", value: false }
    ],
    search: { el: "select" },
    render: scope => {
      return <el-tag type={scope.row.success ? "success" : "danger"}>{scope.row.success ? "成功" : "失败"}</el-tag>;
    }
  },
  {
    prop: "time",
    label: "时间",
    width: 200,
    search: {
      el: "date-picker",
      span: 1,
      props: { type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss" }
    }
  },
  { prop: "cost", label: "耗时(ms)", width: 120, search: { el: "input-number-range" } },
  { prop: "operation", label: "操作", width: 80, fixed: "right" }
]);
const viewLog = (log: ReqLogProps) => {
  //第二个参数是重试记录自身 id，正文按该次尝试读取
  reqDialogInRetryRef.value?.acceptParams(log, log.id);
};
const acceptParams = (data: string) => {
  showDialog.value = true;
  id.value.logId = data;
};
defineExpose({
  acceptParams
});
</script>
<style scoped lang="scss"></style>
