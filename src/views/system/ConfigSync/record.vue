<!-- 配置同步记录：测试区与正式区各自查看本库的同步留痕（谁、什么时候、同步了什么、成没成） -->
<template>
  <div class="table-box">
    <ProTable ref="proTableRef" :columns="columns" :pagination="true" :request-api="requestApi">
      <template #operation="scope">
        <el-button icon="View" link type="primary" @click="openDetail(scope.row)" />
      </template>
    </ProTable>
    <RecordDialog ref="recordDialogRef" />
  </div>
</template>

<script lang="tsx" setup>
import { reactive, ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps } from "@/components/ProTable/interface";
import { configSyncApi } from "@/api/modules/system/configSync";
import RecordDialog from "./recordDialog.vue";

defineOptions({ name: "ConfigSyncRecord" });

const proTableRef = ref<InstanceType<typeof ProTable>>();
const recordDialogRef = ref<InstanceType<typeof RecordDialog>>();

/** 动作类型筛选项（与后端 SyncLogAction 枚举名一致，展示文案由后端回填 actionLabel） */
const ACTION_OPTIONS = [
  { label: "导出同步包", value: "EXPORT" },
  { label: "在线同步", value: "EXECUTE" },
  { label: "接收同步", value: "RECEIVE" },
  { label: "离线包应用", value: "IMPORT" },
  { label: "初始化清零", value: "RESET" }
];

/** 同步类动作：明细由逐行同步结论构成，与预检结果表同构 */
const SYNC_ACTIONS: ConfigSyncLogAction[] = ["EXECUTE", "RECEIVE", "IMPORT"];

/** 分页请求：两端各自只看本库记录，互不依赖 */
const requestApi = (params: ReqConfigSyncLogParams) => configSyncApi().logPage(params);

/** 空值显示占位 */
const orDash = (v?: string | number | null): string => (v == null || v === "" ? "--" : String(v));

/** 发起人：接收端没有登录态，展示包内发起人；无发起人时退回本环境认证账号 */
const operatorOf = (row: ConfigSyncLog): string => orDash(row.operatorName ?? row.targetAccount);

/** 环境列：有来源与目标时展示「来源 → 目标」，本地动作给固定文案 */
const environmentOf = (row: ConfigSyncLog): string => {
  const parts = [row.sourceName, row.targetName].filter(Boolean);
  if (parts.length) return parts.join(" → ");
  if (row.action === "EXPORT") return "本地导出";
  if (row.action === "RESET") return "本机清零";
  return "--";
};

/** 变更行数：仅同步类动作有意义，失败行数为 0 时不展示 */
const changedOf = (row: ConfigSyncLog): string => {
  if (!SYNC_ACTIONS.includes(row.action)) return "--";
  const text = `新增 ${row.createdCount ?? 0} / 更新 ${row.updatedCount ?? 0} / 删除 ${row.deletedCount ?? 0}`;
  return row.failedCount ? `${text} / 失败 ${row.failedCount}` : text;
};

const openDetail = (row: ConfigSyncLog) => recordDialogRef.value?.acceptParams(row);

const columns = reactive<ColumnProps<ConfigSyncLog>[]>([
  { type: "index", label: "序号", width: 60 },
  {
    prop: "createTime",
    label: "记录时间",
    width: 170,
    sortable: false,
    search: {
      el: "date-picker",
      key: "dateRange",
      span: 2,
      props: { type: "daterange", valueFormat: "YYYY-MM-DD", unlinkPanels: true }
    }
  },
  {
    prop: "action",
    label: "动作",
    width: 110,
    sortable: false,
    enum: ACTION_OPTIONS,
    fieldNames: { label: "label", value: "value" },
    search: { el: "select" },
    changeSortable: false,
    render: scope => <span>{scope.row.actionLabel}</span>
  },
  {
    prop: "success",
    label: "结果",
    width: 90,
    sortable: false,
    enum: [
      { label: "成功", value: true },
      { label: "失败", value: false }
    ],
    fieldNames: { label: "label", value: "value" },
    search: { el: "select" },
    changeSortable: false,
    render: scope => (
      <el-tag type={scope.row.success ? "success" : "danger"} effect="light">
        {scope.row.success ? "成功" : "失败"}
      </el-tag>
    )
  },
  {
    prop: "operatorName",
    label: "发起人",
    width: 120,
    sortable: false,
    search: { el: "input", key: "keyword", props: { placeholder: "发起人/账号/环境" } },
    changeSortable: false,
    render: scope => <span>{operatorOf(scope.row)}</span>
  },
  {
    prop: "environment",
    label: "来源 → 目标",
    minWidth: 200,
    sortable: false,
    changeSortable: false,
    render: scope => <span>{environmentOf(scope.row)}</span>
  },
  { prop: "objectCount", label: "对象数", width: 90, sortable: false, changeSortable: false },
  {
    prop: "changed",
    label: "新增/更新/删除",
    width: 190,
    sortable: false,
    changeSortable: false,
    render: scope => <span>{changedOf(scope.row)}</span>
  },
  { prop: "costMs", label: "耗时(ms)", width: 110, sortable: false, changeSortable: false },
  { prop: "message", label: "结果说明", minWidth: 220, sortable: false, showOverflowTooltip: true, changeSortable: false },
  { prop: "operation", label: "操作", width: 80, fixed: "right" }
]);
</script>

<style lang="scss" scoped></style>
