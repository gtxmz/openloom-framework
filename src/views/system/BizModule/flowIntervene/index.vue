<template>
  <div class="table-box">
    <el-tabs v-model="activeTab" class="intervene-tabs">
      <el-tab-pane label="实例干预" name="instance">
        <ProTable generic="any" ref="proTableRef" :columns="columns" :request-api="requestApi">
          <!-- 表格操作 -->
          <template #operation="scope">
            <el-button v-if="authStore.superAdmin" class="minBtn" icon="Operation" link type="primary" title="干预" @click="openDrawer(scope.row)" />
          </template>
        </ProTable>

        <!-- 干预抽屉 -->
        <FlowInterveneDrawer ref="drawerRef" @refresh="proTableRef?.getTableList()" />
      </el-tab-pane>

      <!-- 待办管理：超管查看任意人员待办并批量转办（lazy：首次激活才挂载请求） -->
      <el-tab-pane v-if="authStore.superAdmin" label="待办管理" name="pending" lazy>
        <PendingTask />
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script lang="tsx" setup>
import { onMounted, reactive, ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { flowApi } from "@/api/modules/system/flow";
import { bizModuleApi } from "@/api/modules/system/bizModule";
import { useAuthStore } from "@/stores/modules/auth";
import { FLOW_STATE_MAP as STATE_MAP, flowInstanceDisplayName } from "@/utils/flowState";
import { buildFlowBusinessTree, pickBusinessIds, type FlowBusinessTreeNode } from "@/utils/flowBusinessTree";
import FlowInterveneDrawer from "./flowInterveneDrawer.vue";
import PendingTask from "./pendingTask.vue";

defineOptions({ name: "FlowIntervene" });

const authStore = useAuthStore();
/** 页签：实例干预 / 待办管理（仅超管渲染） */
const activeTab = ref("instance");

const columns = reactive<ColumnProps[]>([
  { type: "selection", width: 55 },
  {
    prop: "title",
    label: "流程标题",
    minWidth: 200,
    showOverflowTooltip: true,
    search: { el: "input", key: "keyword", props: { placeholder: "标题/工作流名/发起人" } }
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
    prop: "state",
    label: "状态",
    width: 100,
    search: {
      el: "select",
      props: { placeholder: "请选择状态", multiple: true, collapseTags: true, collapseTagsTooltip: true }
    },
    enum: Object.entries(STATE_MAP).map(([value, v]) => ({ label: v.label, value })),
    render: scope => {
      const info = STATE_MAP[scope.row.state];
      return info ? <el-tag type={info.type}>{info.label}</el-tag> : scope.row.state;
    }
  },
  {
    //模型缺失实例无法打开业务表单，可在干预抽屉中直接强制结束（历史遗留数据清理入口）
    prop: "modelMissing",
    label: "模型状态",
    width: 120,
    search: { el: "select", props: { placeholder: "模型是否正常" } },
    enum: [
      { label: "模型缺失", value: true },
      { label: "正常", value: false }
    ],
    render: scope => (scope.row.modelMissing ? <el-tag type="warning">模型缺失</el-tag> : <span>正常</span>)
  },
  {
    //被管理员强制跳转/强制结束过的实例，用于快速审计干预记录
    prop: "intervened",
    label: "已干预",
    width: 90,
    search: { el: "select", props: { placeholder: "是否干预过" } },
    enum: [
      { label: "已干预", value: true },
      { label: "未干预", value: false }
    ],
    render: scope => (scope.row.intervened ? <el-tag type="danger">已干预</el-tag> : <span>--</span>)
  },
  {
    prop: "currentNodeNames",
    label: "当前节点",
    minWidth: 150,
    showOverflowTooltip: true,
    search: { el: "input", props: { placeholder: "请输入节点名称" } }
  },
  {
    prop: "startTime",
    label: "发起时间",
    width: 170,
    search: {
      el: "date-picker",
      key: "startDateRange",
      span: 2,
      props: { type: "daterange", valueFormat: "YYYY-MM-DD", unlinkPanels: true }
    }
  },
  { prop: "operation", label: "操作", width: 80, fixed: "right" }
]);

const proTableRef = ref<ProTableInstance>();
const drawerRef = ref<InstanceType<typeof FlowInterveneDrawer>>();

/** 按 prop 定位列（列数组可能调整，避免硬编码下标）；断言 any 切断 reactive 深推断（防 TS2589） */
const findColumn = (prop: string): ColumnProps | undefined =>
  (columns as any[]).find((col: any) => col.prop === prop);

/** 业务树（模块→业务）：筛选器选项与「勾模块展开为其下业务」共用 */
const businessTree = ref<FlowBusinessTreeNode[]>([]);

/** 查询参数收敛：勾中的模块展开为业务 id；空值不下发（空数组会被 useTable 原样带上） */
const requestApi = (params: ReqFlowInstancePageParams) => {
  const query: ReqFlowInstancePageParams = { ...params };
  if (query.businessIds) {
    const businessIds = pickBusinessIds(query.businessIds, businessTree.value);
    if (businessIds.length) query.businessIds = businessIds;
    else delete query.businessIds;
  }
  return flowApi().adminInstancePage(query);
};

onMounted(async () => {
  const [moduleRes, businessRes] = await Promise.all([bizModuleApi().getModuleList(), bizModuleApi().getBusinessList({})]);
  const tree = buildFlowBusinessTree(moduleRes.data ?? [], businessRes.data ?? []);
  businessTree.value = tree;
  const businessColumn = findColumn("businessName");
  if (!businessColumn) return;
  businessColumn.enum = tree;
  proTableRef.value?.enumMap.set("businessName", tree);
});

const openDrawer = (row: Record<string, any>) => {
  drawerRef.value?.acceptParams(row);
};
</script>

<style scoped lang="scss">
/* 业务树下拉弹层：树有缩进与勾选框，默认弹层档位（约 264px）偏窄（popper 挂在 body，不能 scoped） */
:global(.flow-biz-tree-popper) {
  min-width: 300px;
}

/* 页签撑满 .table-box，保证两个页签内的 ProTable 高度链不断 */
.intervene-tabs {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  height: 100%;

  :deep(.el-tabs__header) {
    flex: none;
    margin-bottom: 8px;
  }

  :deep(.el-tabs__content) {
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  :deep(.el-tab-pane) {
    height: 100%;
  }
}
</style>
