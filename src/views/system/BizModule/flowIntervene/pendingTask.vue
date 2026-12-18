<template>
  <div class="pending-task">
    <ProTable generic="any" ref="proTableRef" :columns="columns" :request-api="requestApi" @search="handleSearchReset" @reset="handleSearchReset">
      <!-- 批量转办 -->
      <template #tableHeader="scope">
        <el-tooltip :enterable="false" effect="dark" placement="top">
          <template #content>{{ scope.isSelected ? `转办选中的 ${scope.selectedListIds.length} 条待办` : "请先勾选待办" }}</template>
          <el-button
            :disabled="!scope.isSelected"
            circle
            plain
            type="primary"
            icon="Switch"
            @click="openTransferDialog(scope.selectedList)"
          />
        </el-tooltip>
      </template>
      <!-- 行内转办 -->
      <template #operation="scope">
        <el-tooltip :enterable="false" effect="dark" placement="top" :content="transferDisabled(scope.row) ? '已退回发起人，不可转办' : '转办'">
          <span>
            <el-button
              class="minBtn"
              :disabled="transferDisabled(scope.row)"
              icon="Switch"
              link
              type="primary"
              @click="openTransferDialog([scope.row])"
            />
          </span>
        </el-tooltip>
      </template>
    </ProTable>

    <PendingTaskTransferDialog ref="transferDialogRef" @success="proTableRef?.getTableList()" />
  </div>
</template>

<script lang="tsx" setup>
import { markRaw, onMounted, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import SelectUser from "@/components/SelectUser/index.vue";
import { flowApi } from "@/api/modules/system/flow";
import { bizModuleApi } from "@/api/modules/system/bizModule";
import { FLOW_STATE_MAP as STATE_MAP, FLOW_STATE_OPTIONS, flowInstanceDisplayName } from "@/utils/flowState";
import { buildFlowBusinessTree, pickBusinessIds, type FlowBusinessTreeNode } from "@/utils/flowBusinessTree";
import PendingTaskTransferDialog from "./pendingTaskTransferDialog.vue";

defineOptions({ name: "FlowPendingTask" });

/** 任务类型选项（值域与后端 FlowConst.KIND_* 一致） */
const TASK_KIND_OPTIONS = [
  { label: "普通", value: "NORMAL" },
  { label: "加签", value: "ADD_SIGN" },
  { label: "转办", value: "TRANSFER" }
];

const columns = reactive<ColumnProps[]>([
  { type: "selection", width: 55 },
  {
    prop: "assigneeName",
    label: "办理人",
    width: 110,
    search: { render: markRaw(SelectUser), key: "assigneeId", props: { limit: 1, placeholder: "全部办理人" } }
  },
  {
    prop: "instanceTitle",
    label: "流程标题",
    minWidth: 200,
    showOverflowTooltip: true,
    search: { el: "input", key: "keyword", props: { placeholder: "标题/节点名称" } },
    // 模型缺失实例无法加载业务表单，仅展示纯文本；其余点击标题打开业务表单
    render: scope =>
      scope.row.modelMissing ? (
        <span>{scope.row.instanceTitle}</span>
      ) : (
        <span class="pending-task-title-link" onClick={() => openFlowForm(scope.row)}>
          {scope.row.instanceTitle}
        </span>
      )
  },
  {
    // 业务：提交的筛选条件；下拉为「模块→业务」两级树，可跨模块多选，勾模块即勾其下全部业务
    prop: "businessName",
    label: "业务",
    minWidth: 150,
    showOverflowTooltip: true,
    isFilterEnum: false,
    enum: [],
    search: {
      el: "tree-select",
      key: "businessIds",
      props: {
        placeholder: "全部业务",
        multiple: true,
        showCheckbox: true,
        checkStrictly: false,
        collapseTags: true,
        collapseTagsTooltip: true,
        maxCollapseTags: 1,
        filterable: true,
        clearable: true,
        popperClass: "flow-biz-tree-popper"
      }
    }
  },
  {
    prop: "workflowName",
    label: "工作流名称",
    minWidth: 150,
    showOverflowTooltip: true,
    render: scope => <span>{flowInstanceDisplayName(scope.row.businessName, scope.row.workflowName)}</span>
  },
  { prop: "initiatorName", label: "发起人", width: 100 },
  {
    prop: "instanceState",
    label: "实例状态",
    width: 120,
    // 待办仅挂在存活实例上（进行中/已退回待重提交），筛选项与后端默认口径一致
    search: {
      el: "select",
      key: "instanceStates",
      props: { placeholder: "请选择状态", multiple: true, collapseTags: true, collapseTagsTooltip: true }
    },
    enum: FLOW_STATE_OPTIONS.filter(opt => opt.value === "RUNNING" || opt.value === "REJECTED"),
    render: scope => {
      const info = STATE_MAP[scope.row.instanceState];
      return info ? <el-tag type={info.type}>{info.label}</el-tag> : scope.row.instanceState;
    }
  },
  { prop: "nodeName", label: "任务节点", minWidth: 150, showOverflowTooltip: true },
  {
    prop: "taskKind",
    label: "任务类型",
    width: 110,
    search: { el: "select", props: { placeholder: "任务类型", clearable: true } },
    enum: TASK_KIND_OPTIONS,
    render: scope => TASK_KIND_OPTIONS.find(opt => opt.value === scope.row.taskKind)?.label ?? scope.row.taskKind
  },
  {
    prop: "createTime",
    label: "接收时间",
    width: 170,
    search: {
      el: "date-picker",
      key: "receiveDateRange",
      span: 2,
      props: { type: "daterange", valueFormat: "YYYY-MM-DD", unlinkPanels: true }
    }
  },
  { prop: "dueTime", label: "超时截止", width: 170 },
  { prop: "operation", label: "操作", width: 80, fixed: "right" }
]);

const proTableRef = ref<ProTableInstance>();
const transferDialogRef = ref<InstanceType<typeof PendingTaskTransferDialog>>();
const router = useRouter();

/** 按 prop 定位列（列数组可能调整，避免硬编码下标）；断言 any 切断 reactive 深推断（防 TS2589） */
const findColumn = (prop: string): ColumnProps | undefined =>
  (columns as any[]).find((col: any) => col.prop === prop);

/** 业务树（模块→业务）：筛选器选项与「勾模块展开为其下业务」共用 */
const businessTree = ref<FlowBusinessTreeNode[]>([]);

/** 空值归一：useTable 只过滤 null/undefined/""，空数组与选择器清空后的空串会透传给后端 */
const requestApi = (params: ReqFlowAdminTaskPageParams) => {
  const query: ReqFlowAdminTaskPageParams = { ...params };
  if (query.assigneeId === "") delete query.assigneeId;
  if (query.keyword === "") delete query.keyword;
  if (query.taskKind === "") delete query.taskKind;
  if (query.businessIds) {
    const businessIds = pickBusinessIds(query.businessIds, businessTree.value);
    if (businessIds.length) query.businessIds = businessIds;
    else delete query.businessIds;
  }
  if (query.instanceStates && query.instanceStates.length === 0) delete query.instanceStates;
  if (query.receiveDateRange && query.receiveDateRange.length === 0) delete query.receiveDateRange;
  if (query.startDateRange && query.startDateRange.length === 0) delete query.startDateRange;
  return flowApi().adminTaskPage(query);
};

/** 仅进行中实例的待办可转办；退回发起人（REJECTED）的待办需发起人重提交 */
const transferDisabled = (row: Record<string, any>) => row.instanceState !== "RUNNING";

/** 搜索/重置后清空选择，防止跨筛选残留的勾选被误批量转办 */
const handleSearchReset = () => proTableRef.value?.clearSelection();

const openTransferDialog = (rows: Record<string, any>[]) => {
  if (!rows || rows.length === 0) return;
  transferDialogRef.value?.acceptParams({ rows });
};

/** 点击标题打开业务表单：统一按实例打开，审批还是查看由服务端判定（新标签打开，与流程中心一致） */
function openFlowForm(row: Record<string, any>) {
  const instanceId = String(row.instanceId ?? "");
  window.open(router.resolve({ path: "/bizForm", query: { instanceId } }).href, "_blank");
}

onMounted(async () => {
  const [moduleRes, businessRes] = await Promise.all([bizModuleApi().getModuleList(), bizModuleApi().getBusinessList({})]);
  const tree = buildFlowBusinessTree(moduleRes.data ?? [], businessRes.data ?? []);
  businessTree.value = tree;
  const businessColumn = findColumn("businessName");
  if (!businessColumn) return;
  businessColumn.enum = tree;
  proTableRef.value?.enumMap.set("businessName", tree);
});
</script>

<style scoped lang="scss">
/* 业务树下拉弹层：树有缩进与勾选框，默认弹层档位（约 264px）偏窄（popper 挂在 body，不能 scoped） */
:global(.flow-biz-tree-popper) {
  min-width: 300px;
}

.pending-task {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  height: 100%;
}

/* 流程标题保持原文字颜色，悬停显示下划线提示可点击；JSX 渲染的元素用 :global 确保命中 */
:global(.pending-task-title-link) {
  cursor: pointer;
}

:global(.pending-task-title-link:hover) {
  text-decoration: underline;
}
</style>
