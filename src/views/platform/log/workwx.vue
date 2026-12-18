<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :pagination="true"
      :request-api="logApi().getWorkwxLogList"
      :default-sort="{ prop: 'time', order: 'descending' }"
    >
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button
          v-auth="PERMS.LOG_WORKWX_LIST"
          :loading="viewingId === scope.row.id"
          icon="View"
          link
          type="info"
          @click="viewLog(scope.row)"
        />
      </template>
    </ProTable>
    <WorkwxLogDialog ref="dialogRef" />
  </div>
</template>
<!--企业微信消息日志（主动发送、撤回、素材上传的审计记录）-->
<script lang="tsx" setup>
import { ColumnProps } from "@/components/ProTable/interface";
import { reactive, ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { logApi } from "@/api/modules/platform/log";
import WorkwxLogDialog from "./workwxDialog.vue";
import { PERMS } from "@/utils/perms";

const proTableRef = ref<InstanceType<typeof ProTable>>();
const dialogRef = ref<InstanceType<typeof WorkwxLogDialog>>();
const viewingId = ref("");
const MSG_TYPES = [
  { label: "文本", value: "text" },
  { label: "文本卡片", value: "textcard" },
  { label: "图文", value: "news" },
  { label: "素材图文", value: "mpnews" },
  { label: "图片", value: "image" },
  { label: "语音", value: "voice" },
  { label: "视频", value: "video" },
  { label: "文件", value: "file" },
  { label: "撤回", value: "recall" },
  { label: "素材上传", value: "upload" }
];
const columns = reactive<ColumnProps<WorkwxSendLogProps>[]>([
  { type: "index", label: "序号", width: 60 },
  { prop: "appName", label: "应用名称", minWidth: 120, sortable: false, search: { el: "input" }, changeSortable: false },
  {
    prop: "msgType",
    label: "消息类型",
    width: 120,
    sortable: false,
    enum: MSG_TYPES,
    fieldNames: { label: "label", value: "value" },
    search: { el: "select" },
    changeSortable: false,
    render: scope => <span>{MSG_TYPES.find(type => type.value === scope.row.msgType)?.label ?? scope.row.msgType}</span>
  },
  { prop: "touser", label: "接收成员", minWidth: 150, sortable: false, search: { el: "input" }, changeSortable: false },
  { prop: "msgId", label: "消息ID", minWidth: 200, sortable: false, showOverflowTooltip: true, changeSortable: false },
  {
    prop: "success",
    label: "发送状态",
    width: 110,
    sortable: false,
    enum: [
      { label: "成功", value: true },
      { label: "失败", value: false }
    ],
    search: { el: "select" },
    changeSortable: false,
    render: scope => <el-tag type={scope.row.success ? "success" : "danger"}>{scope.row.success ? "成功" : "失败"}</el-tag>
  },
  { prop: "errcode", label: "错误码", width: 100, sortable: false, changeSortable: false },
  { prop: "cost", label: "耗时(ms)", width: 100, sortable: false, changeSortable: false },
  {
    prop: "time",
    label: "发送时间",
    width: 200,
    sortable: true,
    search: {
      el: "date-picker",
      span: 2,
      props: { type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss" }
    },
    changeSortable: true
  },
  { prop: "operation", label: "操作", width: 80, fixed: "right" }
]);
const viewLog = (log: WorkwxSendLogProps) => {
  viewingId.value = log.id;
  logApi()
    .getWorkwxLogDetail(log.id)
    .then(res => dialogRef.value?.acceptParams(res.data))
    .finally(() => (viewingId.value = ""));
};
</script>
<style lang="scss" scoped></style>
