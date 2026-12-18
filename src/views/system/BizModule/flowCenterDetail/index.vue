<template>
  <div class="flow-center-detail">
    <div class="table-box">
      <ProTable generic="any" ref="proTableRef" :columns="columns" :request-api="requestApi" @reset="handleReset" />
    </div>
  </div>
</template>

<script lang="tsx" setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps, ProTableInstance, SearchProps } from "@/components/ProTable/interface";
import { flowApi } from "@/api/modules/system/flow";
import { bizModuleApi } from "@/api/modules/system/bizModule";
import { FLOW_STATE_MAP as STATE_MAP } from "@/utils/flowState";
import { requestFlowCenterPage, type FlowCenterTabKey } from "@/utils/flowCenterQuery";
import PrintEntryDialog from "../printTemplate/PrintEntryDialog.vue";
import { useTabsStore } from "@/stores/modules/tabs";

defineOptions({ name: "FlowCenterDetail" });

type TabKey = FlowCenterTabKey;

const TAB_TITLES: Record<TabKey, string> = {
  todo: "待办事宜",
  done: "已办事宜",
  cc: "抄送事宜",
  overdue: "超时流程",
  mine: "我的请求"
};

const route = useRoute();
const router = useRouter();
/** 打开时固定的数据源（无页签切换器；URL 由流程中心「查看全部」携带 tab） */
const tabKey = computed<TabKey>(() => {
  const t = String(route.query.tab ?? "");
  return (t in TAB_TITLES ? t : "todo") as TabKey;
});

/** 标签页简短标题（5 个数据源各自成站内标签，需可区分） */
const TAB_LABELS: Record<TabKey, string> = {
  todo: "待办",
  done: "已办",
  cc: "抄送",
  overdue: "超时",
  mine: "我的请求"
};
const tabsStore = useTabsStore();

/** 同步当前标签页标题（等待 Tabs 组件把新 fullPath 先加入列表） */
function syncTabTitle() {
  nextTick(() => tabsStore.setTabsTitle(`事宜详情 · ${TAB_LABELS[tabKey.value]}`));
}

// ============================================================
// 空值与时间取值
// ============================================================

/** 空值显示占位"--"（表格连续空列可读性） */
function orDash(v: any): string {
  return v == null || v === "" ? "--" : String(v);
}

/** 创建日期=流程发起时间（任务/抄送行为 submitTime，我的请求为 startTime） */
function createdOf(row: Record<string, any>): string {
  return orDash(row.submitTime ?? row.startTime);
}

/** 点击标题打开业务表单页：统一按实例打开，审批还是查看由服务端按「我是否还有该实例待办」判定 */
function openFlowForm(row: Record<string, any>) {
  // 我的请求行只有实例 id（row.id 即实例），其余行为任务行（instanceId 必带）
  const instanceId = String(row.instanceId ?? row.id ?? "");
  window.open(router.resolve({ path: "/bizForm", query: { instanceId } }).href, "_blank");
}

/** 接收日期：待办/已办/超时=任务到达时间；抄送=抄送时间；我的请求=发起时间 */
function receiveOf(row: Record<string, any>): string {
  if (tabKey.value === "cc") return orDash(row.ccTime);
  if (tabKey.value === "mine") return orDash(row.startTime);
  return orDash(row.createTime);
}

/** 操作时间：已办=办结时间；抄送=查看时间（未查看恒空）；待办/超时/我的请求无操作时间 */
function operateOf(row: Record<string, any>): string {
  if (tabKey.value === "done") return orDash(row.finishTime);
  if (tabKey.value === "cc") return orDash(row.readTime);
  return "--";
}

// ============================================================
// 数据源：按 tab 分派与参数口径统一收敛在 utils/flowCenterQuery（与移动端流程中心同源）
// ============================================================
async function requestApi(params: any) {
  const {
    pageNum,
    pageSize,
    keyword,
    businessId,
    workflowId,
    state,
    currentNodeNames,
    startDateRange,
    receiveDateRange,
    operateDateRange
  } = params ?? {};
  // 四列筛选：创建日期→实例发起时间；接收日期→任务/抄送到达时间（我的请求为发起时间）；
  // 当前节点→实例冗余节点名；操作时间→任务办结时间（仅已办，其它页签不挂该筛选项）
  const filter = { keyword, businessId, workflowId, state, currentNodeNames, startDateRange, receiveDateRange, operateDateRange };
  return { data: await requestFlowCenterPage(tabKey.value, { pageNum, pageSize }, filter) };
}

/** 日期范围筛选项（valueFormat 与后端 List<LocalDate> 绑定口径一致：yyyy-MM-dd 两元素数组） */
function dateRangeSearch(key: string): SearchProps {
  return { el: "date-picker", key, span: 2, props: { type: "daterange", valueFormat: "YYYY-MM-DD", unlinkPanels: true } };
}

// ============================================================
// 列定义（搜索排序：流程标题→模块→业务→工作流名称→状态；模块/业务/工作流名称列默认隐藏，列设置可打开）
// ============================================================
const columns = reactive<ColumnProps[]>([
  { prop: "initiatorName", label: "创建人", width: 100 },
  {
    prop: "instanceTitle",
    label: "流程标题",
    minWidth: 220,
    showOverflowTooltip: true,
    search: { el: "input", key: "keyword", props: { placeholder: "请输入流程标题" } },
    // 我的请求的数据源字段为 title，统一在此列展示；点击打开对应流程表单（保持原文字颜色）
    render: scope => {
      const title = scope.row.instanceTitle ?? scope.row.title ?? "";
      return (
        <span class="flow-center-title-link" onClick={() => openFlowForm(scope.row)}>
          {title}
        </span>
      );
    }
  },
  {
    prop: "moduleName",
    label: "模块",
    minWidth: 120,
    isShow: false,
    isFilterEnum: false,
    enum: [],
    search: {
      el: "select",
      key: "moduleId",
      props: { placeholder: "请选择模块", clearable: true, filterable: true, onChange: handleModuleChange }
    }
  },
  {
    prop: "businessName",
    label: "业务",
    minWidth: 120,
    isShow: false,
    isFilterEnum: false,
    enum: [],
    search: {
      el: "select",
      key: "businessId",
      props: { placeholder: "请先选择模块", clearable: true, filterable: true, disabled: true, onChange: handleBusinessChange }
    }
  },
  {
    prop: "workflowName",
    label: "工作流名称",
    minWidth: 150,
    isShow: false,
    isFilterEnum: false,
    enum: [],
    search: {
      el: "select",
      key: "workflowId",
      props: { placeholder: "请先选择业务", clearable: true, filterable: true, disabled: true }
    }
  },
  {
    prop: "currentNodeNames",
    label: "当前节点",
    minWidth: 150,
    showOverflowTooltip: true,
    search: { el: "input", key: "currentNodeNames", props: { placeholder: "请输入节点名称" } }
  },
  {
    prop: "startTime",
    label: "创建日期",
    width: 170,
    search: dateRangeSearch("startDateRange"),
    render: scope => <span>{createdOf(scope.row)}</span>
  },
  {
    prop: "receiveTime",
    label: "接收日期",
    width: 170,
    search: dateRangeSearch("receiveDateRange"),
    render: scope => <span>{receiveOf(scope.row)}</span>
  },
  {
    prop: "operateTime",
    label: "操作时间",
    width: 170,
    // 操作时间仅「已办」有值（抄送列表恒为未读、待办/超时/我的请求无操作动作），其它页签不挂筛选项
    search: tabKey.value === "done" ? dateRangeSearch("operateDateRange") : undefined,
    render: scope => <span>{operateOf(scope.row)}</span>
  },
  {
    prop: "state",
    label: "当前状态",
    width: 110,
    search: { el: "select", props: { placeholder: "请选择状态" } },
    enum: Object.entries(STATE_MAP).map(([value, v]) => ({ label: v.label, value })),
    render: scope => {
      const state = scope.row.instanceState ?? scope.row.state;
      const info = STATE_MAP[state];
      return info ? <el-tag type={info.type}>{info.label}</el-tag> : orDash(state);
    }
  },
  {
    prop: "operation",
    label: "操作",
    width: 90,
    fixed: "right",
    // 打印：按当前工作流/节点匹配绑定模板；待办/超时/已办带任务节点，抄送/我的请求仅有实例级信息
    render: scope => {
      const row = scope.row ?? {};
      if (row.businessId == null) return <span>{orDash(undefined)}</span>;
      return (
        <PrintEntryDialog
          iconOnly
          businessId={String(row.businessId)}
          dataId={row.dataId != null ? String(row.dataId) : undefined}
          workflowId={row.workflowId != null ? String(row.workflowId) : undefined}
          nodeId={row.nodeId != null ? String(row.nodeId) : undefined}
        />
      );
    }
  }
]);

const proTableRef = ref<ProTableInstance>();

/** 按 prop 定位列（列数组可能调整，避免硬编码下标）；断言 any 切断 reactive 深推断（防 TS2589） */
const findColumn = (prop: string): ColumnProps | undefined => (columns as any[]).find((col: any) => col.prop === prop);

/** 操作时间筛选仅「已办」可用：切换页签时同步筛选框并清掉隐藏参数（避免其它页签携带无效条件） */
function syncOperateFilter() {
  const operateColumn = findColumn("operateTime");
  if (operateColumn) operateColumn.search = tabKey.value === "done" ? dateRangeSearch("operateDateRange") : undefined;
  if (tabKey.value !== "done" && proTableRef.value) {
    proTableRef.value.searchParam.operateDateRange = undefined;
  }
}

// 业务/工作流选项请求序号：快速连续切换时丢弃乱序返回
let businessLoadSeq = 0;
let workflowLoadSeq = 0;

/** 模块级联：收窄业务下拉选项并清空下游选择（模块本身仅收窄业务、不提交） */
function handleModuleChange(moduleId?: string) {
  proTableRef.value!.searchParam.businessId = undefined;
  proTableRef.value!.searchParam.workflowId = undefined;
  resetWorkflowColumn();
  const businessColumn = findColumn("businessName");
  if (!businessColumn) return;
  businessColumn.enum = [];
  businessColumn.search!.props.disabled = !moduleId;
  if (!moduleId) return;
  const seq = ++businessLoadSeq;
  bizModuleApi()
    .getBusinessList({ moduleId })
    .then(res => {
      if (seq !== businessLoadSeq) return;
      businessColumn.enum = (res.data ?? []).map(b => ({ label: b.name, value: b.id }));
    });
}

/** 业务级联：收窄工作流下拉选项（未选业务时禁用） */
function handleBusinessChange(businessId?: string) {
  proTableRef.value!.searchParam.workflowId = undefined;
  resetWorkflowColumn();
  const workflowColumn = findColumn("workflowName");
  if (!workflowColumn || !businessId) return;
  const seq = ++workflowLoadSeq;
  flowApi()
    .workflowOptions({ businessId })
    .then(res => {
      if (seq !== workflowLoadSeq) return;
      workflowColumn.enum = (res.data ?? []).map(w => ({ label: w.name, value: w.id }));
      workflowColumn.search!.props.disabled = false;
    });
}

function resetWorkflowColumn() {
  const workflowColumn = findColumn("workflowName");
  if (!workflowColumn) return;
  workflowColumn.enum = [];
  workflowColumn.search!.props.disabled = true;
}

/** 重置：ProTable 已清空查询参数，模块/业务/工作流下拉回到初始禁用态 */
const handleReset = () => handleModuleChange();

// ============================================================
// 模块列表加载
// ============================================================
onMounted(() => {
  syncTabTitle();
  bizModuleApi()
    .getModuleList()
    .then(res => {
      const moduleColumn = findColumn("moduleName");
      if (moduleColumn) moduleColumn.enum = (res.data ?? []).map(module => ({ label: module.name, value: module.id }));
    });
});

// 同一路由仅 query 变化时组件实例被复用，ProTable 不会自动重查：切换数据源后回第 1 页重查
watch(tabKey, () => {
  syncTabTitle();
  syncOperateFilter();
  if (proTableRef.value) {
    proTableRef.value.pageable.pageNum = 1;
    proTableRef.value.getTableList();
  }
});
</script>

<style scoped lang="scss">
.flow-center-detail {
  display: flex;
  flex-direction: column;
  height: 100%;
  .table-box {
    flex: 1;
    min-height: 0;
  }
}

/* 流程标题保持原文字颜色，悬停显示下划线提示可点击；JSX 渲染的元素用 :global 确保命中 */
:global(.flow-center-title-link) {
  cursor: pointer;
}

:global(.flow-center-title-link:hover) {
  text-decoration: underline;
}
</style>
