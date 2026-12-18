<template>
  <div v-auth="PERMS.BIZ_QUERY_PLAN_VIEW" class="main-box query-plan-wrapper">
    <!-- 固定只读说明：这两个读场景不单独配置查询方案，详细说明走弹窗 -->
    <div class="plan-tips">
      <Icon class="plan-tips-icon" icon="ep:info-filled" width="16" />
      <span class="plan-tips-text">表单详情与流程条件由平台内置处理，无需配置查询方案。</span>
      <el-link class="plan-tips-link" type="primary" :underline="false" @click="openBuiltinTip('DETAIL')">
        表单详情说明
      </el-link>
      <el-link class="plan-tips-link" type="primary" :underline="false" @click="openBuiltinTip('CONDITION')">
        流程条件说明
      </el-link>
    </div>

    <div class="plan-body">
      <!-- 左侧：读场景导航（方案统一在右侧表格管理，这里只给场景与方案数量） -->
      <div class="card scene-nav">
        <div class="scene-title">
          <span>读取场景</span>
          <el-tooltip :enterable="false" content="执行示意图" effect="dark" placement="top">
            <el-button class="scene-flow-btn" link @click="flowDiagramVisible = true">
              <Icon icon="ep:share" width="15" />
            </el-button>
          </el-tooltip>
        </div>
        <div v-for="scene in sceneOptions" :key="scene.value" class="scene-group">
          <div class="scene-item" :class="{ active: scene.value === activeScene }" @click="onSelectScene(scene.value)">
            <span class="scene-label">{{ scene.label }}</span>
            <span class="scene-code">{{ scene.value }}</span>
            <el-tag size="small" type="info">{{ sceneCounts[scene.value] ?? 0 }}</el-tag>
            <Icon
              class="scene-help-icon"
              icon="ep:question-filled"
              width="13"
              @click.stop="openBuiltinTip(scene.value)"
            />
          </div>
        </div>
      </div>

      <!-- 右侧：当前场景的方案清单 -->
      <div class="table-box">
        <ProTable
          ref="proTableRef"
          :columns="columns"
          :init-param="planInitParam"
          :request-api="getPlanPageRequest"
          :show-search="false"
          :tool-button="['refresh']"
        >
          <template #tableHeader>
            <span class="scene-heading">{{ currentScene?.label }}方案</span>
            <el-button
              v-auth="PERMS.BIZ_QUERY_PLAN_EDIT"
              circle
              plain
              type="primary"
              @click="openPlanDialog('add')"
            >
              <Icon icon="ep:plus" width="20" />
            </el-button>
          </template>
          <template #empty>
            <img alt="notData" src="@/assets/images/notData.png" />
            <div>{{ modelId ? "该场景下暂无查询方案" : "请先在「数据模型」中选择一个数据模型" }}</div>
          </template>
        </ProTable>
      </div>
    </div>

    <QueryPlanDialog ref="queryPlanDialogRef" :business-id="businessId" :model-id="modelId" @on-data-change="reload" />

    <el-dialog v-model="builtinTipVisible" append-to-body :title="builtinTip.title" width="min(680px, 92vw)">
      <ul class="builtin-tip-list">
        <li v-for="(line, idx) in builtinTip.lines" :key="idx">{{ line }}</li>
      </ul>
      <template #footer>
        <el-button type="primary" @click="builtinTipVisible = false">知道了</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="flowDiagramVisible"
      align-center
      append-to-body
      class="flow-diagram-dialog"
      draggable
      title="执行示意图"
      width="min(1268px, 94vw)"
    >
      <div class="flow-diagram-body">
        <div class="flow-diagram-canvas" v-html="queryPlanFlowSvg"></div>
      </div>
    </el-dialog>
  </div>
</template>

<script lang="tsx" setup>
import { computed, reactive, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { bizQueryPlanApi } from "@/api/modules/system/bizQueryPlan";
import { hasPerms, PERMS } from "@/utils/perms";
import queryPlanFlowSvg from "@/assets/images/query-plan-flow.svg?raw";
import QueryPlanDialog from "./queryPlanDialog.vue";

defineOptions({ name: "BizQueryPlanList" });

const props = defineProps<{
  modelId: string;
  /** 设计页当前业务ID：脚本/钩子下拉按业务过滤 */
  businessId?: string;
}>();

const proTableRef = ref<ProTableInstance>();
const queryPlanDialogRef = ref<InstanceType<typeof QueryPlanDialog>>();

/** 读场景说明：顶部两个内置场景与左侧四个可配置场景共用同一个说明弹窗 */
const SCENE_TIPS = {
  DETAIL: {
    title: "表单详情",
    lines: [
      "作用：详情页、编辑页等场景按记录的唯一标识读取单行数据，供表单回显。",
      "处理方式：由平台内置的读取流程直接按 id 取数，自动应用租户隔离、逻辑删除过滤等平台规则，并按表单配置完成后台回填处理。",
      "为什么没有查询方案：入参只有一条记录的 id，不涉及分页、筛选、排序或跨模型取数，因此不提供方案配置。",
      "若详情中需要展示其他模型的派生数据，可使用引用字段，或配置「计算」类型的查询脚本。"
    ]
  },
  CONDITION: {
    title: "流程条件",
    lines: [
      "作用：流程节点上的条件分支按条件表达式判断业务数据，决定流程走向。",
      "处理方式：由流程引擎按节点配置的条件表达式直接过滤数据，不经过查询方案，也不占用方案的分页与排序配置。",
      "为什么没有查询方案：条件判断只关心表达式结果，不需要可配置的取数通道。",
      "条件表达式的语法与可用字段见工作流节点中「条件分支」的配置说明。"
    ]
  },
  LIST: {
    title: "列表",
    lines: [
      "作用：业务列表页的取数通道，列表的分页、筛选、排序都走这里。",
      "取数方式：模型直查（平台按字段配置直接查库）、查询脚本（自定义取数逻辑）、钩子加工（在平台取数前后加工条件或结果）。",
      "能力声明：可声明过滤、排序、精确总数；取数方式必须能支撑方案上声明的全部能力。",
      "同一模型可以配置多个列表方案，列表页按方案名称选择使用哪一个。"
    ]
  },
  EXPORT: {
    title: "导出",
    lines: [
      "作用：业务列表导出按钮的取数通道。导出不分页，平台一次取全量并按行数上限拦截，超过上限直接报错、不截断。",
      "取数方式：模型直查（平台按游标流式读库，边读边写文件）、查询脚本（脚本不分页、一次返回最终数据行）、钩子加工（在流式处理过程中逐批加工结果）。",
      "导出设置：导出列与导出行数上限只在本场景配置；导出列的留空表示导出模型全部可导出字段。导出方案本身即代表导出用途，无需另外声明导出能力。",
      "快照说明：导出读到的是本次查询开始执行时刻的一致视图，导出过程中其他会话的新增、修改、删除不会混入结果，也不会出现重复行或漏行。",
      "同一模型可以配置多个导出方案，业务列表组件的属性面板可绑定一个或多个；绑定多个时由用户点击导出后选择用哪一个，未绑定则列表不显示导出按钮。"
    ]
  },
  BY_IDS: {
    title: "按标识",
    lines: [
      "作用：按一组记录主键批量取回数据行，用于引用字段回填、按选中行导出等「一次性拿指定若干行」的场景。",
      "入参：记录主键集合，不分页、不筛选、不排序。",
      "说明：返回行数由传入的主键决定；主键不存在或已删除的记录会被跳过，脚本方式也可自行决定跳过。"
    ]
  },
  LOOKUP: {
    title: "选择器",
    lines: [
      "作用：表单选项组件的数据源，PC 与移动端同口径，可用于选择框、单选框、复选框、级联选择器、树形选择器、穿梭框。",
      "数据格式：平面（单值列表）或层级（带父子关系）。组件只能选用格式匹配的方案：选择框、单选框、复选框、穿梭框用平面，级联选择器、树形选择器用层级。",
      "加载方式：关键字分页（用户输入后按关键字分页取数，可继续加载下一页）、一次全量（一次取回全部选项，组件本地过滤）、按父节点逐级（展开某节点时按它取下一层）。平面只支持关键字分页或一次全量；层级只支持一次全量或按父节点逐级。",
      "关键字规则：关键字分页必须声明关键字搜索能力，未输入关键字时平台直接返回空集；一次全量可声明，仅表示允许组件按关键字本地过滤；逐级声明后支持跨层搜索，命中结果会自动补齐祖先链（上溯有层数上限，超出部分按根节点展示）。",
      "字段映射：显示字段决定选项文本，值字段决定提交值（留空取主键），层级方案还必须指定父级字段。",
      "取数方式与上限：模型直查或查询脚本。关键字分页每页行数由平台限制；一次全量另有行数上限，超过上限直接报错，不截断也不降级为分页，需缩小数据范围或改用关键字分页方案；逐级加载每次只取一层。",
      "方案的格式、加载方式与字段映射随取数响应下发给组件，调整方案后引用页面无需重新配置。"
    ]
  },
  AGGREGATE: {
    title: "聚合",
    lines: [
      "作用：返回统计指标（如行数、求和）的取数通道，结果不分页，也不返回明细行。",
      "取数方式：只支持查询脚本方式，模型直查不支持聚合。",
      "说明：方案本身不展示结果，由调用方按方案 ID 请求聚合接口取指标；脚本返回的分组与指标列即调用方拿到的结果结构。"
    ]
  }
} as const;
type SceneTipKey = keyof typeof SCENE_TIPS;

const builtinTipVisible = ref(false);
const builtinTipKey = ref<SceneTipKey>("DETAIL");
const builtinTip = computed(() => SCENE_TIPS[builtinTipKey.value]);
const openBuiltinTip = (key: SceneTipKey) => {
  builtinTipKey.value = key;
  builtinTipVisible.value = true;
};

// 执行示意图：整张流程图，各读场景共用
const flowDiagramVisible = ref(false);

// 读场景（左侧分组顺序）
const sceneOptions: { value: BizQueryPlanScene; label: string }[] = [
  { value: "LIST", label: "列表" },
  { value: "EXPORT", label: "导出" },
  { value: "BY_IDS", label: "按标识" },
  { value: "LOOKUP", label: "选择器" },
  { value: "AGGREGATE", label: "聚合" }
];
const activeScene = ref<BizQueryPlanScene>("LIST");
const currentScene = ref(sceneOptions[0]);
// 左侧场景行的方案数量（只统计，不渲染方案项）
const sceneCounts = ref<Partial<Record<BizQueryPlanScene, number>>>({});

// 表格查询参数（模型/场景变化时 ProTable 自动重新请求）
const planInitParam = reactive<{ modelId: string; scene: BizQueryPlanScene }>({ modelId: "", scene: "LIST" });

// 查询方式/分页策略的展示文案
const modeLabelMap: Record<BizQueryPlanMode, string> = {
  MODEL: "模型直查",
  SCRIPT: "查询脚本",
  HOOK: "钩子加工"
};

const columns = reactive<ColumnProps<BizQueryPlanListDTO>[]>([
  { prop: "name", label: "方案名称", minWidth: 180, align: "left", showOverflowTooltip: true },
  {
    prop: "mode",
    label: "查询方式",
    width: 110,
    render: scope => <el-tag type={scope.row.mode === "MODEL" ? "success" : "warning"}>{modeLabelMap[scope.row.mode] ?? scope.row.mode}</el-tag>
  },
  {
    prop: "pagingMode",
    label: "分页策略",
    width: 150,
    // 钩子方式、聚合与导出场景不分页，避免展示误导性的默认值
    render: scope =>
      scope.row.mode === "HOOK" || scope.row.scene === "AGGREGATE" || scope.row.scene === "EXPORT"
        ? "—"
        : scope.row.pagingMode === "MEMORY"
          ? `内存分页（${scope.row.maxRows ?? "-"}）`
          : "服务端分页"
  },
  { prop: "sort", label: "排序号", width: 90 },
  { prop: "updateTime", label: "修改时间", width: 170 },
  {
    prop: "enabled",
    label: "启用",
    width: 80,
    render: scope => (
      <el-switch
        model-value={scope.row.enabled}
        active-value={true}
        inactive-value={false}
        onChange={(val: boolean) => changeEnabled(scope.row, val)}
      />
    )
  },
  { prop: "operation", label: "操作", width: 110, fixed: "right", render: scope => (
    <>
      {hasPerms(PERMS.BIZ_QUERY_PLAN_EDIT) && (
        <el-tooltip enterable={false} content="编辑" effect="dark" placement="top">
          <el-button class="minBtn" icon="Edit" link type="primary" onClick={() => openPlanDialog("update", scope.row)} />
        </el-tooltip>
      )}
      {hasPerms(PERMS.BIZ_QUERY_PLAN_EDIT) && (
        <el-popconfirm
          title={`确定删除方案[${scope.row.name}]？`}
          width={220}
          hide-after={0}
          onConfirm={() => deletePlan(scope.row)}
        >
          {{
            reference: () => (
              <span class="ml12 minBtn">
                <el-button loading={deletingId.value === scope.row.id} icon="Delete" link type="danger" />
              </span>
            )
          }}
        </el-popconfirm>
      )}
    </>
  ) }
]);

// 表格请求：未选中模型时不请求后端（后端 modelId 为 Long，空字符串会绑定报错）
const getPlanPageRequest = (params: ReqBizQueryPlanParams) => {
  if (!params.modelId) {
    return Promise.resolve({ code: 200, msg: "success", title: undefined, data: { data: [], total: 0 } });
  }
  return bizQueryPlanApi().getPageList(params);
};

// 加载左侧各场景的方案数量
const loadSceneCounts = () => {
  if (!props.modelId) {
    sceneCounts.value = {};
    return;
  }
  bizQueryPlanApi()
    .getModelPlans({ modelId: props.modelId })
    .then(res => {
      const counts: Partial<Record<BizQueryPlanScene, number>> = {};
      (res.data ?? []).forEach(plan => {
        counts[plan.scene] = (counts[plan.scene] ?? 0) + 1;
      });
      sceneCounts.value = counts;
    });
};

const reload = () => {
  proTableRef.value?.getTableList();
  loadSceneCounts();
};

// 切换读场景（右侧表格按场景重新查询）
const onSelectScene = (scene: BizQueryPlanScene) => {
  activeScene.value = scene;
  currentScene.value = sceneOptions.find(item => item.value === scene) ?? sceneOptions[0];
  planInitParam.scene = scene;
};

const openPlanDialog = (mode: OpenDialogTypeWithoutView, row?: BizQueryPlanListDTO) => {
  // 无编辑权限或未选中模型时不打开
  if (!props.modelId || !hasPerms(PERMS.BIZ_QUERY_PLAN_EDIT)) return;
  queryPlanDialogRef.value?.acceptParams(mode, activeScene.value, row);
};

// 启用/停用（界面用 model-value 绑定，成功后手动更新行数据）
const changeEnabled = (row: BizQueryPlanListDTO, enabled: boolean) => {
  bizQueryPlanApi()
    .updateEnabled({ id: row.id, enabled })
    .then(() => {
      row.enabled = enabled;
      ElMessage.success(enabled ? "已启用" : "已停用");
      loadSceneCounts();
    });
};

// 删除方案
const deletingId = ref("");
const deletePlan = (row: BizQueryPlanListDTO) => {
  deletingId.value = row.id;
  bizQueryPlanApi()
    .delete({ id: row.id })
    .then(() => {
      deletingId.value = "";
      ElMessage.success("删除成功");
      reload();
    })
    .catch(() => (deletingId.value = ""));
};

// 当前选中模型变化：同步表格参数并刷新左侧方案数量
watch(
  () => props.modelId,
  modelId => {
    planInitParam.modelId = modelId;
    loadSceneCounts();
  },
  { immediate: true }
);
</script>

<style lang="scss" scoped>
.query-plan-wrapper {
  flex-direction: column;
  gap: var(--element-spacing);

  .plan-tips {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    padding: 5px 12px;
    font-size: 13px;
    color: var(--el-text-color-regular);
    background-color: #FFFFFF;
    border-radius: 4px;

    .plan-tips-icon {
      flex: none;
      color: var(--el-color-primary);
    }

    .plan-tips-text {
      margin-right: 4px;
    }

    .plan-tips-link + .plan-tips-link {
      position: relative;
      padding-left: 9px;

      &::before {
        position: absolute;
        top: 50%;
        left: 0;
        width: 1px;
        height: 11px;
        content: "";
        background-color: var(--el-border-color);
        transform: translateY(-50%);
      }
    }
  }

  .plan-body {
    display: flex;
    flex: 1;
    gap: var(--element-spacing);
    min-height: 0;
  }

  .scene-nav {
    flex: none;
    width: 200px;
    padding: 8px 0;
    overflow-y: auto;

    .scene-title {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 4px 8px 8px 14px;
      font-size: 13px;
      color: var(--el-text-color-secondary);

      .scene-flow-btn {
        height: auto;
        padding: 2px;
        color: var(--el-text-color-placeholder);

        &:hover {
          color: var(--el-color-primary);
        }
      }
    }

    .scene-group + .scene-group {
      margin-top: 4px;
    }

    .scene-item {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 14px;
      cursor: pointer;
      border-left: 3px solid transparent;

      &:hover {
        background-color: var(--el-fill-color-light);
      }

      &.active {
        color: var(--el-color-primary);
        background-color: var(--el-color-primary-light-9);
        border-left-color: var(--el-color-primary);
      }

      .scene-label {
        font-size: 14px;
      }

      .scene-code {
        flex: 1;
        font-size: 12px;
        color: var(--el-text-color-secondary);
      }

      .scene-help-icon {
        flex: none;
        color: var(--el-text-color-placeholder);
        cursor: help;

        &:hover {
          color: var(--el-color-primary);
        }
      }
    }
  }

  .scene-heading {
    display: inline-block;
    margin-right: 12px;
    font-size: 16px;
    font-weight: bold;
    line-height: 32px;
    color: var(--el-color-info-dark-2);
    letter-spacing: 0.5px;
  }

  .add-plan-wrap {
    display: inline-block;
    vertical-align: middle;
  }
}

// 弹窗 append-to-body 后不在页面容器内，样式放顶层
.builtin-tip-list {
  padding-left: 18px;
  margin: 0;
  font-size: 13px;
  line-height: 1.9;
  color: var(--el-text-color-regular);
}

// 内联 SVG 而非 img，保证图内文字可选中复制；按原始宽 1:1 渲染
.flow-diagram-canvas {
  width: 1240px;
  margin: 0 auto;

  :deep(svg) {
    display: block;
  }
}

.flow-diagram-body {
  max-height: 78vh;
  padding-bottom: 20px;
  overflow: auto;
}

// 去掉主体内边距，避免 1240 宽的图被压窄
:global(.flow-diagram-dialog .el-dialog__body) {
  padding: 0;
}
</style>
