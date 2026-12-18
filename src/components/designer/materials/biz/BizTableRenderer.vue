<template>
  <div class="biz-table-renderer" :class="{ 'is-design': isDesignMode }" :style="style">
    <!-- 未绑定业务的配置提示（仅设计态） -->
    <div v-if="isDesignMode && !businessId" class="biz-table-config-tip">请在属性面板中选择业务</div>
    <!-- 查询方案总数口径提示：脚本方案只给估算/未知总数，单靠分页自带的「共 N 条」会被误读为精确值 -->
    <div v-if="totalModeHint" class="biz-total-mode-hint">{{ totalModeHint }}</div>
    <!-- 关联列表：平台注入的主表记录条件只读展示，不开放编辑 -->
    <div v-if="relationHint && !isDesignMode" class="biz-relation-hint">{{ relationHint }}</div>
    <!-- 查询方案参数：按方案定义自动生成输入控件，值随分页请求下发（脚本按参数名读取） -->
    <div v-if="showPlanParamBar" class="biz-plan-param-bar">
      <div v-for="def in planParamDefs" :key="def.name" class="biz-plan-param-item">
        <span class="biz-plan-param-label" :class="{ 'is-required': def.required }">{{ def.label || def.name }}</span>
        <el-input
          v-if="!def.type || def.type === 'STRING'"
          v-model="planParamValues[def.name]"
          class="biz-plan-param-control"
          clearable
          placeholder="请输入"
          @change="refreshFromPlanParams"
        />
        <el-input-number
          v-else-if="def.type === 'NUMBER'"
          v-model="planParamValues[def.name]"
          class="biz-plan-param-control"
          :controls="false"
          placeholder="请输入"
          @change="refreshFromPlanParams"
        />
        <el-date-picker
          v-else-if="def.type === 'DATE'"
          v-model="planParamValues[def.name]"
          class="biz-plan-param-control"
          type="date"
          value-format="YYYY-MM-DD"
          placeholder="请选择日期"
          @change="refreshFromPlanParams"
        />
        <el-date-picker
          v-else-if="def.type === 'DATETIME'"
          v-model="planParamValues[def.name]"
          class="biz-plan-param-control"
          type="datetime"
          value-format="YYYY-MM-DD HH:mm:ss"
          placeholder="请选择时间"
          @change="refreshFromPlanParams"
        />
        <el-select
          v-else-if="def.type === 'BOOLEAN'"
          v-model="planParamValues[def.name]"
          class="biz-plan-param-control"
          clearable
          placeholder="请选择"
          @change="refreshFromPlanParams"
        >
          <el-option label="是" value="true" />
          <el-option label="否" value="false" />
        </el-select>
        <el-select
          v-else-if="def.type === 'DICT'"
          v-model="planParamValues[def.name]"
          class="biz-plan-param-control"
          clearable
          filterable
          placeholder="请选择"
          @change="refreshFromPlanParams"
        >
          <el-option v-for="item in dictOptions(def.dictCode)" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
        <el-input
          v-else
          v-model="planParamValues[def.name]"
          class="biz-plan-param-control"
          clearable
          placeholder="请输入"
          @change="refreshFromPlanParams"
        />
      </div>
      <el-button type="primary" plain @click="refreshFromPlanParams">查询</el-button>
    </div>
    <!-- 统一用 ProTable 渲染：设计态/未绑业务用静态示例数据，预览/运行态走 /bizData 接口 -->
    <ProTable
      v-if="fieldsLoaded"
      ref="proTableRef"
      :key="columnsVersion"
      :columns="tableColumns"
      :data="staticTableData"
      :request-api="tableRequestApi"
      :page-size="pageSize"
      :show-search="showPlanSearch"
      :simple-search="simpleSearchActive"
      :search-disabled="isDesignMode"
      :highlight-current-row="selectionMode === 'single'"
      border
      stripe
      row-key="id"
      :tool-button="['refresh', 'setting']"
      @selection-change="onSelectionChange"
      @current-change="onCurrentChange"
      @row-click="onRowClick"
      @select="onSelect"
      @select-all="onSelectAll"
      @sort-change="onSortChange"
      @search="onSearch"
      @reset="onReset"
      @row-dblclick="onRowDblClick"
    >
      <template v-if="showToolbar" #tableHeader>
        <!-- 设计态：可拖拽工具栏插槽 -->
        <div v-if="isDesignMode" class="toolbar-zone" :class="{ 'is-empty': !headerChildren.length }">
          <draggable
            :model-value="headerChildren"
            :group="{ name: 'designer', put: true }"
            :animation="200"
            item-key="id"
            class="toolbar-zone-draggable"
            data-container-type="tableHeader"
            ghost-class="ghost-item"
            :move="handleDragMove"
            @end="handleDragEnd"
            @update:model-value="onHeaderChildrenUpdate"
          >
            <template #item="{ element }">
              <span
                class="toolbar-child-item"
                :class="{ 'is-selected': designerContext?.selectedComponentId === element.id }"
                @click.stop="designerContext?.selectComponent(element.id)"
              >
                <span
                  v-if="designerContext?.selectedComponentId === element.id"
                  class="toolbar-child-toolbar"
                  @mousedown.stop
                  @click.stop
                >
                  <span class="toolbar-label">{{ getComponentDisplayName(element) }}</span>
                  <span class="toolbar-actions">
                    <el-icon title="复制" @click.stop="designerContext?.copyComponent(element.id)"><CopyDocument /></el-icon>
                    <el-icon title="删除" @click.stop="removeHeaderChild(element.id)"><Delete /></el-icon>
                  </span>
                </span>
                <span class="toolbar-child-content">
                  <ComponentRenderer :schema="element" mode="design" />
                </span>
              </span>
            </template>
          </draggable>
          <span v-if="!headerChildren.length" class="toolbar-empty-hint">拖拽按钮等组件到此处</span>
        </div>
        <!-- 预览/运行态：渲染插槽内组件（新增/导出等按钮均由插槽承载）；
             需外层容器补间距：ProTable 头部为浮动容器，各组件自成根节点，el-button 相邻间距规则不生效 -->
        <div v-else-if="headerChildren.length" class="toolbar-zone-preview">
          <ComponentRenderer v-for="child in headerChildren" :key="child.id" :schema="child" :mode="mode" />
        </div>
      </template>
    </ProTable>
    <!-- 导出设置弹窗：确认本次导出方案/字段/条件后才发起请求，改动不回写方案与列表 -->
    <ExportSettingsDialog
      v-if="fieldsLoaded"
      v-model="exportDialogVisible"
      :plans="exportPlanOptions"
      :max-rows="exportPlatformLimit"
      :model-fields="modelFields"
      :ref-attr-fields="refAttrFields"
      :default-columns="exportDefaultColumns"
      :default-filters="exportDefaultFilters"
      :loading="exporting"
      :submit-token="exportSubmitToken"
      @confirm="onExportConfirm"
    />
    <!-- 批量打印入口：组件自带触发按钮不可见，这里通过 ref 主动调用其 open(dataIds)；
         宿主不占布局、不可见，打印对话框本身 append-to-body 不受影响 -->
    <div v-if="printDialogMounted" class="biz-print-entry-host" aria-hidden="true">
      <PrintEntryDialog
        ref="printEntryRef"
        :business-id="printBusinessId"
        :workflow-id="printWorkflowId || undefined"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  ref,
  computed,
  watch,
  reactive,
  toRaw,
  h,
  resolveComponent,
  markRaw,
  nextTick,
  inject,
  provide,
  defineAsyncComponent
} from "vue";
import { routerKey, type Router } from "vue-router";
import { View, CopyDocument, Delete } from "@element-plus/icons-vue";
import { ElButton, ElMessage, ElTag } from "element-plus";
import draggable from "vuedraggable-es";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps, SearchType } from "@/components/ProTable/interface";
import SelectUser from "@/components/SelectUser/index.vue";
import SelectDept from "@/components/SelectDept/index.vue";
import SelectRole from "@/components/SelectRole/index.vue";
import SelectPost from "@/components/SelectPost/index.vue";
import { bizDataApi } from "@/api/modules/system/bizData";
import { dyDictApi } from "@/api/modules/system/dict";
import { dictLabel, dictOptions, loadDictItems } from "@/components/ConditionGroupEditor/dictOptions";
import { REF_ATTR_SEPARATOR } from "@/components/WorkflowEditor/types";
import { bizDataPerm, hasPerms } from "@/utils/perms";
import { FLOW_STATE_MAP, FLOW_STATE_OPTIONS, isFlowAliveState } from "@/utils/flowState";
import { useReturnRefresh } from "@/hooks/useReturnRefresh";
import { getComponentDisplayName } from "../../components";
import { handleDragMove, handleDragEnd } from "../../components/dragRules";
import { DESIGNER_INJECTION_KEY } from "../../hooks/useDesigner";
import { CONTAINER_COMPONENT_ID_KEY } from "../../hooks/useContainerContext";
import type { ComponentSchema } from "../../types";
import { upsertInjectedFilters } from "./bizTableFilters";
import { describeTotal, normalizeCapabilities, planAllows, resolveEffectiveCapabilities, resolvePageTotal } from "./bizQueryPlan";
import BizColumnCell from "./BizColumnCell.vue";
import { normalizeCellSchema, resolveCellModelValue, resolveCellSchema, type CellSchemaRenderOptions } from "./bizColumnRender";

const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));
// 导出设置弹窗只在点击导出时使用，按需加载避免进入列表首屏 chunk
const ExportSettingsDialog = defineAsyncComponent(() => import("./ExportSettingsDialog.vue"));
// 批量打印入口属于业务页面，通用渲染器不静态依赖；loader 单独抽出以便打印前预加载
const loadPrintEntryDialog = () => import("@/views/system/BizModule/printTemplate/PrintEntryDialog.vue");
const PrintEntryDialog = defineAsyncComponent(loadPrintEntryDialog);

defineOptions({ name: "BizTableRenderer" });

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  style?: Record<string, any>;
  eventHandlers?: Record<string, (...args: any[]) => void>;
}>();

const emit = defineEmits(["update:modelValue"]);

// inject 设计器上下文（设计模式下用于选中/复制插槽内子组件）
const designerContext = inject(DESIGNER_INJECTION_KEY, null);

// provide 自身组件 ID：工具栏插槽内的子组件在事件代码中用 containerComponentId 引用本列表
provide(CONTAINER_COMPONENT_ID_KEY, computed(() => props.schema.id));

// ============================================================
// 工具栏插槽（tableHeader）子组件
// ============================================================
const headerChildren = computed<ComponentSchema[]>(() => props.schema.headerChildren ?? []);

function onHeaderChildrenUpdate(children: ComponentSchema[]) {
  props.schema.headerChildren = children;
  designerContext?.pushHistory("更新工具栏组件");
}

function removeHeaderChild(id: string) {
  const children = props.schema.headerChildren ?? [];
  props.schema.headerChildren = children.filter(c => c.id !== id);
  designerContext?.pushHistory("移除工具栏组件");
  if (designerContext?.selectedComponentId === id) {
    designerContext.selectComponent(props.schema.id);
  }
}

const p = computed(() => props.schema.props || {});

const businessId = computed(() => String(p.value.businessId || ""));
// 旧 schema 显式绑定的模型 ID（向后兼容；新组件只绑业务，模型 ID 由 getStartForm 元数据返回）
const schemaModelId = computed(() => String(p.value.modelId || ""));
const workflowId = computed(() => String(p.value.workflowId || ""));
// 编辑工作流（openEditForm 对已选数据发起编辑流程时用）
const editWorkflowId = computed(() => String(p.value.editWorkflowId || ""));
// 删除工作流（openDeleteFlow 对已选数据发起删除流程时用，审批通过后删除数据）
const deleteWorkflowId = computed(() => String(p.value.deleteWorkflowId || ""));
// 新增页标题模板：支持 {businessName} 等变量，由 /bizForm 页解析
const createFormTitle = computed(() => String(p.value.createFormTitle || ""));
const pageSize = computed(() => Number(p.value.pageSize) || 20);
const showToolbar = computed(() => p.value.showToolbar !== false);
const selectionMode = computed(() => p.value.selectionMode || "none");
// 查询方案ID：留空时请求体、列渲染与交互均保持接入方案前的行为
const queryPlanId = computed(() => String(p.value.queryPlanId || ""));
/** 绑定的导出方案ID（属性面板可多选；旧配置的单值归一为数组），未绑定则不显示导出按钮 */
const exportPlanIds = computed<string[]>(() => {
  const raw = p.value.exportPlanIds;
  if (Array.isArray(raw)) return raw.map(id => String(id)).filter(Boolean);
  return raw ? [String(raw)] : [];
});
// 业务组件配置的详情视图（{code, version}）：打开详情、或未配工作流时新增，随 query 传给 /bizForm
const detailView = computed(() => (p.value.detailView ?? null) as { code?: string; version?: number } | null);

const hasPermStart = computed(() => hasPerms(bizDataPerm(businessId.value, "start")));

// vue-router 实例：新页签打开 /bizForm 时用于解析带 hash 路由的完整地址
// 使用 inject(routerKey, null) 而非 useRouter()：无 router 上下文时不触发 injection 警告
const router = inject(routerKey, null) as Router | null;

// ============================================================
// 渲染模式判定
// ============================================================
const isDesignMode = computed(() => props.mode === "design");
// 静态渲染模式（不发起数据请求）：设计态（用示例数据展示布局），或未绑定业务（骨架）
const isStaticMode = computed(() => isDesignMode.value || !businessId.value);

// ============================================================
// 主表模型字段（运行态唯一元数据来源：/bizData/getStartForm，bizDesign 接口为 SuperAdmin 门禁）
// ============================================================
const modelFields = ref<BizDataModelField[]>([]);
// 引用属性字段（getStartForm 随元数据返回的合成键条目）：fieldLabel 显示名回退用，列渲染直接取行内合成键
const refAttrFields = ref<BizDataModelField[]>([]);
// 业务启停状态（getStartForm 随元数据返回）：停用时置灰新增按钮
const businessEnabled = ref(true);
// 运行时模型 ID（getStartForm 元数据返回）：新 schema 只绑业务，模型由业务主模型解析
const runtimeModelId = ref("");
// 生效模型 ID：旧 schema 显式绑定值优先，否则用元数据返回的业务主模型
const effectiveModelId = computed(() => schemaModelId.value || runtimeModelId.value);
// 元数据就绪才挂载 ProTable：首挂载即拿到最终列配置，避免 columns 变化触发 :key 重建导致 page 请求发两次
const fieldsLoaded = ref(false);

watch(
  () => businessId.value,
  async biz => {
    modelFields.value = [];
    refAttrFields.value = [];
    businessEnabled.value = true;
    runtimeModelId.value = "";
    fieldsLoaded.value = false;
    if (!biz) {
      // 未绑定业务：无需元数据，直接就绪以渲染骨架
      fieldsLoaded.value = true;
      return;
    }
    try {
      const { data } = await bizDataApi().getStartForm({ businessId: biz });
      modelFields.value = data?.fields ?? [];
      refAttrFields.value = data?.refAttrFields ?? [];
      businessEnabled.value = data?.businessEnable !== false;
      runtimeModelId.value = String(data?.modelId || "");
    } finally {
      fieldsLoaded.value = true;
    }
  },
  { immediate: true }
);

// ============================================================
// 查询方案能力与总数语义（仅配置了方案且响应携带声明时生效）
// ============================================================
/** 方案能力声明（null=未声明，不限制任何能力） */
const planCapabilities = ref<BizQueryCapability[] | null>(null);
/** 能力声明的签名：内容等价时不替换数组引用，避免触发列重算后 ProTable 重建重复取数 */
let planCapabilitiesKey = "";
/** 总数语义与后端总数（用于分页口径提示，不参与列配置） */
const planTotalMode = ref<BizQueryTotalMode>("EXACT");
const planTotal = ref(0);

/** 生效能力集：未配置方案时恒为 null（等价接入方案前的不限制行为） */
const effectivePlanCapabilities = computed(() => resolveEffectiveCapabilities(queryPlanId.value, planCapabilities.value));

/**
 * 能力判定入口（列配置与模板共用）
 *
 * @param capability 能力键
 * @returns 是否允许该能力对应的交互
 */
function planSupports(capability: BizQueryCapability): boolean {
  return planAllows(effectivePlanCapabilities.value, capability);
}

/** 筛选区显隐：方案未声明 filter 时整个查询参数栏不渲染 */
const showPlanSearch = computed(() => planSupports("filter"));

/** 简约查询：设计态同样按配置渲染（列头筛选仅视觉展示、不可点开），运行时按配置 */
const simpleSearchActive = computed(() => p.value.simpleSearch !== false);

/** 总数口径提示：EXACT 不提示（分页自带「共 N 条」即精确值），估算/未知时说明语义 */
const totalModeHint = computed(() => {
  if (!queryPlanId.value) return "";
  return describeTotal(planTotalMode.value, planTotal.value);
});

/**
 * 记录方案能力声明：内容等价时不替换数组引用（避免触发列重算后 ProTable 重建重复取数）
 *
 * @param raw 能力声明原始值（分页响应或方案运行视图）
 */
function applyPlanCapabilities(raw: unknown) {
  const capabilities = normalizeCapabilities(raw);
  const key = capabilities ? capabilities.join(",") : "";
  if (key === planCapabilitiesKey) return;
  planCapabilitiesKey = key;
  planCapabilities.value = capabilities;
}

/**
 * 记录方案分页元信息（能力声明 + 总数语义）
 *
 * @param result 分页响应体
 */
function applyPlanPageMeta(result: BizDataPageResult | undefined) {
  if (!queryPlanId.value) return;
  planTotalMode.value = result?.totalMode ?? "EXACT";
  planTotal.value = Number(result?.total) || 0;
  applyPlanCapabilities(result?.capabilities);
}

// ============================================================
// 查询方案参数（按方案定义自动生成查询区控件）
// ============================================================
/** 方案参数定义（仅运行态且方案声明了参数时非空） */
const planParamDefs = ref<BizQueryParamDef[]>([]);
/** 参数当前值（键为参数名，初值取方案默认值） */
const planParamValues = reactive<Record<string, any>>({});
/** 参数定义签名：方案未变时不替换数组引用，避免无谓重渲染 */
let planParamKey = "";

/** 参数查询区显隐：设计态不渲染，仅方案声明了参数时显示 */
const showPlanParamBar = computed(() => !isDesignMode.value && planParamDefs.value.length > 0);

/** 方案运行视图请求缓存：参数渲染与入口能力判定共用同一次请求（工具栏按钮挂载早于首屏分页响应） */
let planViewRequest: Promise<BizQueryPlanRuntimeView | null> | null = null;
let planViewRequestKey = "";

/**
 * 读取方案运行视图（同一模型+方案内复用请求；失败时清空缓存以便重试）。
 * 走业务数据运行态接口：只回传能力声明与参数定义，业务用户无需方案管理权限。
 *
 * @param modelId 主模型ID（接口按模型校验方案归属）
 * @param planId  方案ID
 * @returns 运行视图；模型未就绪或请求返回时方案已切换则为 null
 */
function loadPlanView(modelId: string, planId: string): Promise<BizQueryPlanRuntimeView | null> {
  if (!modelId || !planId) return Promise.resolve(null);
  const key = `${modelId}:${planId}`;
  if (planViewRequest && planViewRequestKey === key) return planViewRequest;
  planViewRequestKey = key;
  const request = bizDataApi()
    .listPlanView({ modelId, planId })
    .then(({ data }) => (String(data?.id ?? "") === planId ? (data ?? null) : null));
  planViewRequest = request;
  request.catch(() => {
    if (planViewRequest === request) {
      planViewRequest = null;
      planViewRequestKey = "";
    }
  });
  return request;
}

watch(
  () => [queryPlanId.value, isDesignMode.value, effectiveModelId.value] as const,
  async ([planId, design, modelId]) => {
    planParamDefs.value = [];
    planParamKey = "";
    planCapabilities.value = null;
    planCapabilitiesKey = "";
    Object.keys(planParamValues).forEach(key => delete planParamValues[key]);
    if (!planId || design || !modelId) return;
    let data: BizQueryPlanRuntimeView | null = null;
    try {
      data = await loadPlanView(modelId, planId);
    } catch {
      // 请求失败已由全局拦截器提示，保持不限制能力的既有表现
      return;
    }
    if (!data) return;
    //MODEL 方式的分页响应不带能力声明，这里用方案运行视图补齐，保证首屏即可按能力收窄入口
    applyPlanCapabilities(data.capabilities);
    const defs = (data?.params ?? []).filter(def => !!def?.name);
    const key = JSON.stringify(defs);
    if (key === planParamKey) return;
    planParamKey = key;
    planParamDefs.value = defs;
    defs.forEach(def => {
      planParamValues[def.name] =
        def.type === "NUMBER" && def.defaultValue ? Number(def.defaultValue) : def.defaultValue ?? "";
    });
  },
  { immediate: true }
);

/**
 * 收集方案参数值（空值不下发，由后端按默认值处理）
 *
 * @returns 参数表；无参数或无有效值时返回 undefined
 */
function collectPlanParams(): Record<string, any> | undefined {
  const result: Record<string, any> = {};
  for (const def of planParamDefs.value) {
    const value = planParamValues[def.name];
    if (value === undefined || value === null || value === "") continue;
    result[def.name] = def.type === "NUMBER" ? Number(value) : value;
  }
  return Object.keys(result).length ? result : undefined;
}

/**
 * 必填参数缺失项（用于查询前拦截并提示）
 *
 * @returns 缺失参数的展示标签
 */
function missingRequiredParams(): string[] {
  return planParamDefs.value
    .filter(def => def.required)
    .filter(def => {
      const value = planParamValues[def.name];
      return value === undefined || value === null || value === "";
    })
    .map(def => def.label || def.name);
}

/** 方案参数变更后从第 1 页重新查询 */
function refreshFromPlanParams() {
  if (isStaticMode.value) return;
  const missing = missingRequiredParams();
  if (missing.length) {
    ElMessage.warning(`请填写查询参数：${missing.join("、")}`);
    return;
  }
  proTableRef.value?.search();
}

// ============================================================
// 列配置（内置字段 + 模型字段 + 自定义渲染函数）
// ============================================================

/** 内置字段元数据：所有业务表固有列 + 流程伪字段（page 接口回填），可作为列表列展示 */
const BUILTIN_FIELD_META: Record<string, { label: string; datetime?: boolean }> = {
  id: { label: "记录ID" },
  create_time: { label: "创建时间", datetime: true },
  createByName: { label: "创建人" },
  update_time: { label: "更新时间", datetime: true },
  updateByName: { label: "更新人" },
  flowState: { label: "流程状态" },
  flowCurrentNodeNames: { label: "当前节点" }
};

/** 字段显示名：内置字段取中文名，模型字段取字段名，引用属性取「主字段名/引用字段名」，其余原样返回 */
function fieldLabel(fieldKey: string): string {
  const builtin = BUILTIN_FIELD_META[fieldKey];
  if (builtin) return builtin.label;
  const mf = modelFields.value.find(f => f.fieldKey === fieldKey);
  if (mf) return mf.name;
  const refAttr = refAttrFields.value.find(f => f.fieldKey === fieldKey);
  return refAttr?.name ?? fieldKey;
}

function buildSearchConfig(f: BizDataModelField): ColumnProps["search"] {
  switch (f.type) {
    case "TEXT":
    case "CODE":
    case "BILL_NO":
      return { el: "input", props: { placeholder: `请输入${f.name}` } };
    case "INTEGER":
    case "DECIMAL":
      return { el: "input-number" };
    case "DATE":
      return { el: "date-picker", props: { type: "daterange", valueFormat: "YYYY-MM-DD", startPlaceholder: "开始日期", endPlaceholder: "结束日期" } };
    case "DATETIME":
      return { el: "date-picker", props: { type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss", startPlaceholder: "开始时间", endPlaceholder: "结束时间" } };
    default:
      return undefined;
  }
}

/** 按字段 key 构造搜索配置：流程伪字段/内置时间字段/模型字段按类型映射；引用属性合成键不产生查询项（不在后端查询白名单） */
function buildSearchForField(fieldKey: string): ColumnProps["search"] {
  if (fieldKey.includes(REF_ATTR_SEPARATOR)) {
    return undefined;
  }
  if (fieldKey === "flowState") {
    return { el: "select", props: { placeholder: "请选择流程状态" } };
  }
  if (fieldKey === "flowCurrentNodeNames") {
    return { el: "input", props: { placeholder: "请输入当前节点" } };
  }
  if (BUILTIN_FIELD_META[fieldKey]?.datetime) {
    return {
      el: "date-picker",
      props: { type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss", startPlaceholder: "开始时间", endPlaceholder: "结束时间" }
    };
  }
  const mf = modelFields.value.find(f => f.fieldKey === fieldKey);
  return mf ? buildSearchConfig(mf) : undefined;
}

/** 默认列可见字段类型（对象/长文本不进列表列） */
const LIST_VISIBLE_TYPES = new Set(["TEXT", "CODE", "BILL_NO", "INTEGER", "DECIMAL", "DATE", "TIME", "DATETIME", "BOOLEAN", "ID", "ARRAY_1000"]);

/** 单元格内设计器组件的事件上下文行数据：静态模式用示例行，运行态取 ProTable 当前页数据 */
function currentPageRows(): Record<string, any>[] {
  return isStaticMode.value ? staticTableData.value ?? [] : tableData();
}

/**
 * 列渲染函数包装：编译用户代码（签名 (h, row, resolveComponent, renderSchema)），
 * renderSchema 将设计器组件 schema 渲染到当前单元格（默认注入当前行，options.modelValue 可覆盖）；
 * 编译或执行失败时回退显示字段原始值并 console.warn
 */
function buildColumnRender(renderCode: string, fieldKey: string): ColumnProps["render"] {
  let fn: ((h: any, row: any, resolveComponent: any, renderSchema: any) => any) | null = null;
  try {
    fn = new Function("h", "row", "resolveComponent", "renderSchema", renderCode) as any;
  } catch (err) {
    console.warn("业务列表列渲染函数编译失败:", err);
    return undefined;
  }
  return ({ row, $index }) => {
    try {
      let callIndex = 0;
      const renderSchema = (schema: ComponentSchema, options?: CellSchemaRenderOptions) => {
        const normalized = normalizeCellSchema(schema, props.schema.id, fieldKey, callIndex++);
        return h(BizColumnCell, {
          schema: normalized,
          mode: props.mode,
          modelValue: resolveCellModelValue(normalized, row, options),
          rows: currentPageRows(),
          row,
          rowIndex: $index,
          field: fieldKey,
          containerId: props.schema.id,
          modelId: effectiveModelId.value
        });
      };
      const result = fn!(h, row, resolveComponent, renderSchema);
      return result ?? (row?.[fieldKey] == null ? "" : String(row[fieldKey]));
    } catch (err) {
      console.warn("业务列表列渲染函数执行失败:", err);
      return row?.[fieldKey] == null ? "" : String(row[fieldKey]);
    }
  };
}

/**
 * 列展示组件渲染：按列字段注入行值，单元格上下文与渲染函数内 renderSchema 一致。
 * 实例 ID 前缀含列下标，避免两列同字段时 ComponentRenderer 复合键冲突。
 */
function buildCellComponentRender(cell: BizColumnCellSchema, fieldKey: string, columnIndex: number): ColumnProps["render"] {
  return ({ row, $index }) => {
    const schema = resolveCellSchema(cell, fieldKey);
    if (!schema) return row?.[fieldKey] == null ? "" : String(row[fieldKey]);
    const normalized = normalizeCellSchema(schema, `${props.schema.id}__col${columnIndex}`, fieldKey, 0);
    return h(BizColumnCell, {
      schema: normalized,
      mode: props.mode,
      modelValue: resolveCellModelValue(normalized, row),
      rows: currentPageRows(),
      row,
      rowIndex: $index,
      field: fieldKey,
      containerId: props.schema.id,
      modelId: effectiveModelId.value
    });
  };
}

/** 流程状态列默认渲染：el-tag 展示中文标签（配置了自定义渲染函数时优先） */
const renderFlowState: ColumnProps["render"] = ({ row }) => {
  const info = FLOW_STATE_MAP[row.flowState];
  return info ? h(ElTag, { type: info.type, size: "small" }, () => info.label) : row.flowState ?? "";
};

/** 列字段关联的字典ID：运行时按字段名回查模型字段（仅 CODE 类型翻译） */
function listFieldDictId(fieldKey: string): string {
  const mf = modelFields.value.find(f => f.fieldKey === fieldKey);
  return mf?.type === "CODE" ? mf.dictId ?? "" : "";
}

// 已触发字典预载的 dictId（避免列重算期间重复注册完成回调）
const columnDictLoaded = new Set<string>();

/** 触发列字典预载：加载完成后强制 ProTable 重建以刷新单元格文案；设计态不加载 */
function ensureColumnDict(dictId: string) {
  if (isDesignMode.value || columnDictLoaded.has(dictId)) return;
  columnDictLoaded.add(dictId);
  loadDictItems(dictId)?.finally(() =>
    nextTick(() => {
      columnsVersion.value++;
    })
  );
}

/** 字典字段列渲染：CODE 字段按 dictId 翻译为字典项名称（未命中回退原值）；非字典字段返回 undefined */
function buildDictRender(fieldKey: string): ColumnProps["render"] | undefined {
  if (isDesignMode.value) return undefined;
  const dictId = listFieldDictId(fieldKey);
  if (!dictId) return undefined;
  ensureColumnDict(dictId);
  return ({ row }) => dictLabel(dictId, row?.[fieldKey]) ?? (row?.[fieldKey] == null ? "" : String(row?.[fieldKey]));
}

/**
 * 单个列配置 → ProTable 列定义（withSearch=false 时显示列不生成查询项，由查询字段配置接管）。
 * 渲染优先级：渲染函数 render > 展示组件 cell > 流程状态/字典默认渲染
 */
function buildConfigColumn(c: BizColumnConfig, withSearch = true, columnIndex = 0): ColumnProps {
  const col: ColumnProps = {
    prop: c.field,
    label: c.label || fieldLabel(c.field)
  };
  if (withSearch) col.search = buildSearchForField(c.field);
  if (c.width) col.width = Number(c.width) || undefined;
  if (c.render && c.render.trim()) col.render = buildColumnRender(c.render, c.field);
  else if (c.cell?.type) col.render = buildCellComponentRender(c.cell, c.field, columnIndex);
  else if (c.field === "flowState") col.render = renderFlowState;
  else {
    const dictRender = buildDictRender(c.field);
    if (dictRender) col.render = dictRender;
  }
  return col;
}

// ============================================================
// 查询字段配置（searchFields 存在时接管查询参数栏：伪列只进查询栏，不进表格与列设置弹窗）
// ============================================================
const searchFields = computed(() => (p.value.searchFields ?? []) as BizSearchFieldConfig[]);

/** 显式指定控件类型时的查询控件构造（日期按字段类型分区间形态；人员类注入全局选择器，值统一 string[]） */
function searchControlByEl(el: string, label: string, sf?: BizSearchFieldConfig): ColumnProps["search"] {
  switch (el) {
    case "input":
      return { el: "input", props: { placeholder: `请输入${label}` } };
    case "input-number":
      return { el: "input-number" };
    case "select":
      return { el: "select", props: { placeholder: `请选择${label}` } };
    case "date-picker": {
      const mf = sf ? modelFields.value.find(f => f.fieldKey === sf.field) : undefined;
      const isDatetime = sf?.fieldType ? sf.fieldType === "DATETIME" : mf?.type === "DATETIME";
      return isDatetime
        ? { el: "date-picker", props: { type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss", startPlaceholder: "开始时间", endPlaceholder: "结束时间" } }
        : { el: "date-picker", props: { type: "daterange", valueFormat: "YYYY-MM-DD", startPlaceholder: "开始日期", endPlaceholder: "结束日期" } };
    }
    case "user":
      return { el: "input", render: markRaw(SelectUser), props: { limit: 20, placeholder: `请选择${label}` } };
    case "dept":
      return { el: "input", render: markRaw(SelectDept), props: { multiple: true, multipleLimit: 20, placeholder: `请选择${label}` } };
    case "role":
      return { el: "input", render: markRaw(SelectRole), props: { limit: 20, placeholder: `请选择${label}` } };
    case "post":
      return { el: "input", render: markRaw(SelectPost), props: { multiple: true, multipleLimit: 20, placeholder: `请选择${label}` } };
    case "ip":
      return { el: "input", props: { placeholder: `请输入${label}，如 192.168.1.1` } };
    default:
      return { el: el as SearchType };
  }
}

/** 人员类查询控件（多选选择器，值形态 string[]） */
function isPersonSearchControl(el?: string): boolean {
  return el === "user" || el === "dept" || el === "role" || el === "post";
}

/** 解析查询字段控件：显式 el 优先，否则按字段自动推导（无推导结果时退化为输入框） */
function resolveSearchControl(sf: BizSearchFieldConfig, label: string): ColumnProps["search"] {
  if (sf.el) return searchControlByEl(sf.el, label, sf);
  return buildSearchForField(sf.field) ?? { el: "input", props: { placeholder: `请输入${label}` } };
}

/** 查询字段关联的字典ID：快照优先，缺省（历史数据）时按字段名回查模型字段 */
function searchFieldDictId(sf: BizSearchFieldConfig): string {
  if (sf.dictId) return sf.dictId;
  const mf = modelFields.value.find(f => f.fieldKey === sf.field);
  return mf?.dictId ?? "";
}

// 查询下拉选项缓存（key: dict:{dictId} / distinct:{modelId}:{field}）；异步加载完成后递增 columnsVersion 触发列重算
const searchOptionsCache = reactive<Record<string, Array<{ label: string; value: any }>>>({});
const searchOptionsPending = new Set<string>();

/** 缓存取数：命中直接返回；未命中发起一次异步加载（防重入），加载完成前返回 undefined（下拉暂无选项） */
function cachedSearchOptions(key: string, loader: () => Promise<Array<{ label: string; value: any }>>): Array<{ label: string; value: any }> | undefined {
  // 设计态不加载动态选项：避免画布编辑时发起字典/业务数据请求
  if (isDesignMode.value) return undefined;
  if (searchOptionsCache[key]) return searchOptionsCache[key];
  if (!searchOptionsPending.has(key)) {
    searchOptionsPending.add(key);
    loader()
      .then(options => {
        searchOptionsCache[key] = options;
      })
      .catch(() => {
        // 失败缓存空数组避免每次列重算都重发请求
        searchOptionsCache[key] = [];
      })
      .finally(() => {
        searchOptionsPending.delete(key);
        nextTick(() => {
          columnsVersion.value++;
        });
      });
  }
  return undefined;
}

/** 查询下拉选项：按 optionsMode 三分支（static 手写/内置选项、dict 字典项、distinct 库内去重值） */
function resolveSearchOptions(sf: BizSearchFieldConfig): Array<{ label: string; value: any }> | undefined {
  if (sf.optionsMode === "dict") {
    const dictId = searchFieldDictId(sf);
    if (!dictId) return undefined;
    return cachedSearchOptions(`dict:${dictId}`, async () => {
      const { data } = await dyDictApi().getItemListById(dictId);
      return (data ?? []).filter(d => d.enable !== false).map(d => ({ label: d.name, value: d.value }));
    });
  }
  if (sf.optionsMode === "distinct") {
    if (!effectiveModelId.value || !sf.field) return undefined;
    const key = `distinct:${effectiveModelId.value}:${sf.field}`;
    return cachedSearchOptions(key, async () => {
      const { data } = await bizDataApi().searchOptions({ modelId: effectiveModelId.value, field: sf.field });
      return (data ?? []).map((v: string) => ({ label: v, value: v }));
    });
  }
  if (sf.options) {
    return sf.options
      .split(/[,，]/)
      .map(s => s.trim())
      .filter(Boolean)
      .map(s => ({ label: s, value: s }));
  }
  if (sf.field === "flowState") return FLOW_STATE_OPTIONS;
  const mf = modelFields.value.find(f => f.fieldKey === sf.field);
  if (mf?.type === "BOOLEAN") return [{ label: "是", value: true }, { label: "否", value: false }];
  return undefined;
}

/** 查询字段 → ProTable 伪列（isShow/isSetting 关闭，仅 search 生效） */
function buildSearchPseudoColumn(sf: BizSearchFieldConfig): ColumnProps | null {
  if (!sf.field) return null;
  const label = sf.label || fieldLabel(sf.field);
  const search = resolveSearchControl(sf, label);
  const col: ColumnProps = {
    prop: sf.field,
    label,
    isShow: false,
    isSetting: false,
    search
  };
  if (search?.el === "select") {
    const options = resolveSearchOptions(sf);
    if (options) col.enum = options;
  }
  return col;
}

/** 未绑定业务时的骨架列（设计/预览态展示表格骨架用） */
function buildSkeletonColumns(): ColumnProps[] {
  const cols: ColumnProps[] = [
    { prop: "billNo", label: "单据号", width: 140 },
    { prop: "field1", label: "字段1", minWidth: 120 },
    { prop: "field2", label: "字段2", minWidth: 120 },
    { prop: "createTime", label: "创建时间", width: 160 }
  ];
  cols.push({
    prop: "operation",
    label: "操作",
    fixed: "right",
    width: 62,
    render: ({ row }) => buildOperationRender(row)
  });
  if (selectionMode.value === "multiple") {
    cols.unshift({ type: "selection", width: 55, align: "center", isSetting: false });
  } else if (selectionMode.value === "single") {
    cols.unshift({ type: "radio", width: 55, align: "center", isSetting: false });
  }
  return cols;
}

const tableColumns = computed<ColumnProps[]>(() => {
  if (!businessId.value) return buildSkeletonColumns();
  // 配置了查询字段时，查询参数栏由伪列接管，显示列不再生成查询项
  const useSearchFields = searchFields.value.length > 0;
  const overrides = (p.value.columns ?? []) as BizColumnConfig[];
  let cols: ColumnProps[];
  if (overrides.length) {
    cols = overrides.filter(c => c.field).map((c, i) => buildConfigColumn(c, !useSearchFields, i));
  } else {
    cols = modelFields.value
      .filter(f => !f.builtIn && LIST_VISIBLE_TYPES.has(f.type))
      .map(f => {
        const col: ColumnProps = { prop: f.fieldKey, label: f.name };
        if (!useSearchFields) col.search = buildSearchConfig(f);
        const dictRender = buildDictRender(f.fieldKey);
        if (dictRender) col.render = dictRender;
        return col;
      });
  }
  if (useSearchFields) {
    cols.push(...searchFields.value.map(buildSearchPseudoColumn).filter((c): c is ColumnProps => !!c));
  }
  // 行操作列：详情（图标按钮）
  cols.push({
    prop: "operation",
    label: "操作",
    fixed: "right",
    width: 62,
    render: ({ row }) => buildOperationRender(row)
  });
  // 选择列：多选为复选框列、单选为单选列，插入首列供自定义按钮事件读取选中行，不进列设置弹窗
  if (selectionMode.value === "multiple") {
    cols.unshift({ type: "selection", width: 55, align: "center", isSetting: false });
  } else if (selectionMode.value === "single") {
    cols.unshift({ type: "radio", width: 55, align: "center", isSetting: false });
  }
  // 方案未声明 sort：锁死列头排序与列设置里的排序开关，避免给出后端不支持的排序入口
  if (!planSupports("sort")) {
    cols.forEach(col => {
      col.sortable = false;
      col.changeSortable = false;
    });
  }
  return cols;
});

// 列变化时递增版本号，强制 ProTable 重新挂载以更新内部 tableColumns
const columnsVersion = ref(0);
watch(tableColumns, () => {
  columnsVersion.value++;
});

function buildOperationRender(row: Record<string, any>) {
  return h(
    "div",
    { class: "biz-table-row-actions" },
    [h(ElButton, { link: true, icon: View, title: "详情", "aria-label": "详情", onClick: () => openBizForm("detail", row) })]
  );
}

// ============================================================
// 静态示例数据（设计态/未绑业务渲染用，不发起接口请求）
// ============================================================
/** 静态模式表格数据：设计态/未绑业务用示例行展示布局；动态模式交 requestApi */
const staticTableData = computed<Record<string, any>[] | undefined>(() => (isStaticMode.value ? designRows.value : undefined));

/** 请求函数：仅动态模式传入（静态模式下 ProTable 走 data prop，不发起请求） */
const tableRequestApi = computed(() => (isStaticMode.value || !effectiveModelId.value ? undefined : requestApi));

/** 示例行：按最终列定义生成 2 行可读假数据 */
const designRows = computed<Record<string, any>[]>(() => {
  const rows: Record<string, any>[] = [];
  for (let index = 1; index <= 2; index++) {
    const row: Record<string, any> = { id: `design-${index}` };
    tableColumns.value.forEach(col => {
      const prop = typeof col.prop === "string" ? col.prop : "";
      if (!prop || col.type) return;
      row[prop] = sampleCellValue(prop, index);
    });
    rows.push(row);
  }
  return rows;
});

/** 示例单元格值：按字段类型给出可读示例（日期/数值/布尔/流程状态特判，其余文本） */
function sampleCellValue(fieldKey: string, index: number): any {
  if (BUILTIN_FIELD_META[fieldKey]?.datetime) return index === 1 ? "2026-01-01 09:30:00" : "2026-01-02 14:20:00";
  if (fieldKey === "flowState") return "RUNNING";
  const mf = modelFields.value.find(f => f.fieldKey === fieldKey);
  switch (mf?.type) {
    case "INTEGER":
    case "ID":
      return index === 1 ? 100 : 200;
    case "DECIMAL":
      return index === 1 ? 99.5 : 188.8;
    case "DATE":
      return index === 1 ? "2026-01-01" : "2026-01-02";
    case "DATETIME":
      return index === 1 ? "2026-01-01 09:30:00" : "2026-01-02 14:20:00";
    case "TIME":
      return index === 1 ? "09:30:00" : "14:20:00";
    case "BOOLEAN":
      return index === 1;
    default:
      return "示例数据";
  }
}

// ============================================================
// 数据查询（search 参数 → 模型白名单 filters + 内置时间字段区间过滤）
// ============================================================
/** 外部控件经导出函数 setQueryParams 注入的平台条件（独立下发：脚本方案由后端逐行校验，不可绕过） */
const injectedFilters = ref<BizDataFilter[]>([]);
/** 最近一次分页请求的查询参数（导出复用同一套筛选条件，保证导出与当前列表口径一致） */
let lastRequestParams: Record<string, any> = {};

// ============================================================
// 关联列表：主表记录 ID 由平台注入（R8）
// ============================================================
/** 表单上下文（PageRenderer 提供）：关联列表据此取当前表单记录ID */
const formData = inject<Record<string, any> | undefined>("designerFormData", undefined);
/** 关联主表字段（本列表指向主表记录的字段键；空表示不做关联注入） */
const relationField = computed(() => String(p.value.relationField || ""));

/** 当前表单记录ID（新增态没有 ID，此时不注入） */
const relationRecordId = computed(() => {
  if (!relationField.value || !formData) return "";
  const raw = formData.id;
  return raw === undefined || raw === null || raw === "" ? "" : String(raw);
});

/** 平台关联注入条件 */
const relationFilters = computed<BizDataFilter[]>(() =>
  relationField.value && relationRecordId.value
    ? [{ field: relationField.value, op: "eq", value: relationRecordId.value }]
    : []
);

/** 关联条件只读提示（让使用者看到平台注入的固定条件） */
const relationHint = computed(() =>
  relationFilters.value.length ? `关联条件：${fieldLabel(relationField.value)} = 当前记录` : ""
);

/**
 * 最终下发的平台注入条件：关联条件后写优先，不被 setQueryParams 同名条件覆盖
 *
 * @returns 注入条件数组（可能为空）
 */
function platformInjectedFilters(): BizDataFilter[] {
  return relationFilters.value.length
    ? upsertInjectedFilters(injectedFilters.value, relationFilters.value)
    : injectedFilters.value;
}

// 表单记录切换（详情/流程数据异步到达）后按新记录重新查询
watch(relationRecordId, () => {
  if (isStaticMode.value || !relationRecordId.value) return;
  proTableRef.value?.search();
});

/** 查询字段默认 op：显式配置优先，否则按控件类型映射（input→like、日期→between、人员类按字段分流、其余→eq） */
function resolveSearchFilterOp(sf: BizSearchFieldConfig): BizDataFilterOp {
  if (sf.op) return sf.op;
  if (sf.el) {
    if (sf.el === "input") return "like";
    if (sf.el === "date-picker") return "between";
    // 人员/部门/角色/岗位控件：ID 主键列走 in、JSON 数组列（数组(1000)）走 jset、逗号串/单值文本列走 fset
    if (isPersonSearchControl(sf.el)) {
      const mf = modelFields.value.find(f => f.fieldKey === sf.field);
      if (mf?.type === "ID") return "in";
      if (mf?.type === "ARRAY_1000") return "jset";
      return "fset";
    }
    return "eq";
  }
  // 未指定控件时按字段类型推导（与查询控件自动推导保持一致）
  if (sf.field === "flowCurrentNodeNames") return "like";
  const mf = modelFields.value.find(f => f.fieldKey === sf.field);
  if (mf) {
    switch (mf.type) {
      case "TEXT":
      case "CODE":
      case "BILL_NO":
        return "like";
      case "DATE":
      case "DATETIME":
        return "between";
      default:
        return "eq";
    }
  }
  return "eq";
}

/** 查询字段取值转换：人员类控件统一转数组；其余原样下发，由后端按字段类型转换（雪花 ID 超出 Number 精度，禁止前端强转） */
function resolveSearchFilterValue(sf: BizSearchFieldConfig, raw: any): any {
  if (isPersonSearchControl(sf.el)) {
    return Array.isArray(raw) ? raw : [raw];
  }
  const mf = modelFields.value.find(f => f.fieldKey === sf.field);
  if (mf?.type === "BOOLEAN") {
    return raw === true || raw === "true";
  }
  return raw;
}

function buildFilters(params: Record<string, any>): BizDataFilter[] {
  const filters: BizDataFilter[] = [];
  // 配置了查询字段时：查询参数栏由 searchFields 接管，参数 key 与配置字段一一对应
  if (searchFields.value.length) {
    for (const sf of searchFields.value) {
      if (!sf.field) continue;
      const raw = params[sf.field];
      if (raw === undefined || raw === null || raw === "" || (Array.isArray(raw) && raw.length === 0)) continue;
      const op = resolveSearchFilterOp(sf);
      if (op === "between") {
        if (Array.isArray(raw) && raw.length >= 2) {
          filters.push({ field: sf.field, op, value: raw[0], value2: raw[1] });
        }
        continue;
      }
      filters.push({ field: sf.field, op, value: resolveSearchFilterValue(sf, raw) });
    }
    return filters;
  }
  // 未配置查询字段：从显示列的查询控件推导（现状逻辑）
  // 内置时间字段：区间过滤（后端允许内置列参与筛选）
  for (const key of ["create_time", "update_time"]) {
    const raw = params[key];
    if (Array.isArray(raw) && raw.length >= 2) {
      filters.push({ field: key, op: "between", value: raw[0], value2: raw[1] });
    }
  }
  for (const f of modelFields.value) {
    const raw = params[f.fieldKey];
    if (raw === undefined || raw === null || raw === "" || (Array.isArray(raw) && raw.length === 0)) continue;
    switch (f.type) {
      case "TEXT":
      case "CODE":
      case "BILL_NO":
        filters.push({ field: f.fieldKey, op: "like", value: raw });
        break;
      case "INTEGER":
      case "DECIMAL":
      case "ID":
        filters.push({ field: f.fieldKey, op: "eq", value: raw });
        break;
      case "DATE":
      case "DATETIME":
        if (Array.isArray(raw) && raw.length >= 2) {
          filters.push({ field: f.fieldKey, op: "between", value: raw[0], value2: raw[1] });
        }
        break;
      case "BOOLEAN":
        filters.push({ field: f.fieldKey, op: "eq", value: raw === true || raw === "true" });
        break;
    }
  }
  return filters;
}

/**
 * ProTable 取数：查询字段/内置时间区间 → 模型白名单 filters；配置了查询方案时附带 planId
 *
 * @param params ProTable 透传的分页与查询参数
 * @returns ProTable 约定的分页响应包装（data 为 { data, total, ... }）
 */
async function requestApi(params: any) {
  const planId = queryPlanId.value;
  const pageNum = params?.pageNum ?? 1;
  const currentPageSize = params?.pageSize ?? pageSize.value;
  // 记录本次查询参数：导出按钮复用同一套筛选条件（在 filters 构造前赋值，空条件也覆盖旧值）
  lastRequestParams = params ?? {};
  const requestBody: ReqBizDataPageParams = {
    modelId: effectiveModelId.value,
    pageNum,
    pageSize: currentPageSize,
    filters: buildFilters(params ?? {})
  };
  //平台注入条件独立下发：脚本方案由后端二次校验（不可绕过），模型方案由后端按同字段覆盖合并
  const platformFilters = platformInjectedFilters();
  if (platformFilters.length) requestBody.injectedFilters = platformFilters;
  // 方案模式不预置 id 倒序：后端无排序条件时本就按 id 倒序，预置会让未声明 sort 的查询脚本被能力校验拒绝；
  // 能力声明未知（首个响应前）时同样不预置，声明含 sort 后再按原口径下发
  if (!planId || (planCapabilities.value !== null && planSupports("sort"))) {
    requestBody.orders = [{ field: "id", dir: "desc" }];
  }
  // 只在配置了方案时才拼 planId：留空时请求体与接入方案前逐字段一致
  if (planId) requestBody.planId = planId;
  const planParams = collectPlanParams();
  if (planParams) requestBody.params = planParams;
  // 必填参数缺失时不发起请求（否则脚本只能拿到空值，结果无意义）
  const missingParams = planId ? missingRequiredParams() : [];
  if (missingParams.length) {
    ElMessage.warning(`请填写查询参数：${missingParams.join("、")}`);
    return { data: { data: [], total: 0 } };
  }
  try {
    const { data } = await bizDataApi().page(requestBody);
    if (!planId) return { data };
    applyPlanPageMeta(data);
    // 总数语义可能为估算/未知，分页 total 需换算成可信下界，否则 UNKNOWN 会显示成 0 并卡死翻页
    return {
      data: { ...data, total: resolvePageTotal(data?.totalMode, data?.total, pageNum, currentPageSize, data?.data?.length ?? 0) }
    };
  } catch (error) {
    // 内存分页超限（错误码 610）等业务异常已由全局拦截器统一提示，这里只清空方案元信息并结束本次查询
    planCapabilities.value = null;
    planCapabilitiesKey = "";
    throw error;
  }
}

// ============================================================
// 导出（异步任务）：先弹导出设置，确认后按本次设置发起任务，进度与历史在弹窗内查看
// ============================================================
/** 导出任务提交中标记：防止重复点击发起多个任务 */
const exporting = ref(false);
/** 导出设置弹窗显隐 */
const exportDialogVisible = ref(false);
/** 任务提交成功信号（自增）：弹窗据此立即开始轮询进行中任务 */
const exportSubmitToken = ref(0);
/** 弹窗候选方案摘要（运行态接口返回，已过滤失效方案，保持绑定顺序） */
const exportPlanOptions = ref<BizExportPlanOption[]>([]);
/** 平台导出行数上限（与方案摘要同一次返回，供弹窗展示本次上限） */
const exportPlatformLimit = ref(0);
/** 弹窗默认列与默认条件：取打开弹窗那一刻的列表状态快照 */
const exportDefaultColumns = ref<string[]>([]);
const exportDefaultFilters = ref<BizDataFilter[]>([]);

/** 当前可见列字段（方案未配置导出列时作为弹窗默认勾选；列设置里隐藏的列不参与导出） */
function visibleColumnFields(): string[] {
  return tableColumns.value
    .filter(col => !col.type && !!col.prop && col.prop !== "operation" && col.isShow !== false)
    .map(col => String(col.prop));
}

/**
 * 打开导出设置弹窗
 *
 * 绑定的导出方案摘要与平台上限由运行态接口一次取回（业务数据查询权限，不走管理端方案接口）；
 * 方案在弹窗里由用户选定（只有一个时直接用它），字段与条件初值取列表当前状态。
 */
async function exportData() {
  if (isStaticMode.value || !effectiveModelId.value || exporting.value) return;
  const planIds = exportPlanIds.value;
  if (!planIds.length) {
    ElMessage.warning("未绑定导出方案，请在组件属性中配置");
    return;
  }
  exporting.value = true;
  try {
    const { data } = await bizDataApi().exportPlans({ modelId: effectiveModelId.value, planIds });
    const plans = data?.plans ?? [];
    if (!plans.length) {
      ElMessage.warning("绑定的导出方案已失效，请在组件属性中重新绑定");
      return;
    }
    exportPlanOptions.value = plans;
    exportPlatformLimit.value = Number(data?.maxRows) || 0;
    exportDefaultColumns.value = visibleColumnFields();
    exportDefaultFilters.value = buildFilters(lastRequestParams);
    exportDialogVisible.value = true;
  } finally {
    exporting.value = false;
  }
}

/**
 * 按弹窗设置发起异步导出任务
 *
 * 列与条件以本次设置为准（后端请求列优先于方案导出列），行数上限由后端取「平台上限与方案上限的较小值」；
 * 不下发排序：导出方案独立于列表方案，脚本方案未声明排序能力时会拒绝接收 orders，排序交给后端默认或脚本自身。
 * 提交成功后不关闭弹窗：由弹窗下半区展示进度与记录，关闭弹窗不影响后台任务。
 *
 * @param payload 弹窗确认值（方案、字段、筛选条件）
 */
async function onExportConfirm(payload: { planId: string; columns: string[]; filters: BizDataFilter[] }) {
  if (isStaticMode.value || !effectiveModelId.value || exporting.value) return;
  exporting.value = true;
  try {
    await bizDataApi().exportStart({
      modelId: effectiveModelId.value,
      planId: payload.planId,
      columns: payload.columns.join(","),
      filters: JSON.stringify(payload.filters),
      injectedFilters: JSON.stringify(platformInjectedFilters()),
      params: JSON.stringify(collectPlanParams())
    });
    exportSubmitToken.value += 1;
  } finally {
    exporting.value = false;
  }
}

/**
 * 是否允许导出：绑定了导出方案才允许（未绑定时工具栏导出按钮隐藏）
 */
async function canExport(): Promise<boolean> {
  if (isStaticMode.value || !businessId.value) return false;
  return exportPlanIds.value.length > 0;
}

// ============================================================
// 选中状态与当前页数据（供工具栏插槽内按钮的事件代码经 api.callMethod 读取）
// ============================================================
const proTableRef = ref<InstanceType<typeof ProTable>>();
const selectedRows = ref<Record<string, any>[]>([]);
// 单选模式的当前高亮行（openEditForm 取目标行时回退用；多选模式用勾选行）
const currentRow = ref<Record<string, any> | null>(null);

function onSelectionChange(selection: Record<string, any>[]) {
  selectedRows.value = selection || [];
  props.eventHandlers?.["selection-change"]?.(selection);
}

// ============================================================
// 事件转发（属性面板事件页签配置的事件代码，经 eventHandlers 调用）
// ============================================================
function onCurrentChange(currentRowValue: any, oldCurrentRow: any) {
  currentRow.value = currentRowValue ?? null;
  props.eventHandlers?.["current-change"]?.(currentRowValue, oldCurrentRow);
}

function onRowClick(row: any, column: any, event: MouseEvent) {
  props.eventHandlers?.["row-click"]?.(row, column, event);
}

function onSelect(selection: any[], row: any) {
  props.eventHandlers?.["select"]?.(selection, row);
}

function onSelectAll(selection: any[]) {
  props.eventHandlers?.["select-all"]?.(selection);
}

function onSortChange(payload: { column: any; prop: string | null; order: string | null }) {
  props.eventHandlers?.["sort-change"]?.(payload.column, payload.prop, payload.order);
}

function onSearch() {
  props.eventHandlers?.["search"]?.();
}

function onReset() {
  props.eventHandlers?.["reset"]?.();
}

/** 当前页全部行（ProTable 实例数据） */
function tableData(): Record<string, any>[] {
  return (proTableRef.value?.tableData as Record<string, any>[]) ?? [];
}

/** 选中行在当前页中的索引（按行 id 匹配，不依赖对象引用相等） */
const selectedRowIndexes = computed(() => {
  const data = tableData();
  return selectedRows.value.map(row => data.findIndex(r => r?.id === row?.id)).filter(i => i >= 0);
});

// ============================================================
// 行操作：新页签打开无 layout 流程表单页 /bizForm
// ============================================================
const { markOpened } = useReturnRefresh(() => proTableRef.value?.getTableList(), () => !isStaticMode.value);

function openBizForm(mode: "create" | "flowEdit" | "deleteFlow" | "detail", row?: Record<string, any>) {
  // 详情不带 mode：有流程实例由服务端判定审批/查看，无实例只读展示数据
  const query: Record<string, string> =
    mode === "create"
      ? { mode: "create", businessId: businessId.value, modelId: effectiveModelId.value }
      : mode === "detail"
        ? { businessId: businessId.value, modelId: effectiveModelId.value, id: String(row?.id ?? "") }
        : { mode, businessId: businessId.value, modelId: effectiveModelId.value, id: String(row?.id ?? "") };
  if (mode === "create" && workflowId.value) query.workflowId = workflowId.value;
  if (mode === "create" && createFormTitle.value.trim()) query.createFormTitle = createFormTitle.value;
  if (mode === "flowEdit") query.workflowId = editWorkflowId.value;
  if (mode === "deleteFlow") query.workflowId = deleteWorkflowId.value;
  if (mode === "detail" && detailView.value?.code) {
    query.detailViewCode = detailView.value.code;
    if (detailView.value.version) query.detailViewVersion = String(detailView.value.version);
  }
  const resolved = router?.resolve({ path: "/bizForm", query });
  window.open(resolved ? resolved.href : `/bizForm?${new URLSearchParams(query).toString()}`, "_blank");
  markOpened();
}

/** PC 行双击打开详情（静态模式示例数据无真实行 ID，不响应） */
function onRowDblClick(row: Record<string, any>) {
  if (isStaticMode.value) return;
  openBizForm("detail", row);
}

// ============================================================
// 组件方法（defineExpose 暴露，供 api.callMethod / 预置按钮代码调用）
// ============================================================
/** 打开业务新增表单：业务停用/无发起权限/未配工作流时提示，否则新页签打开 /bizForm */
function openCreateForm() {
  if (!businessEnabled.value) {
    ElMessage.warning("业务已停用，无法新增");
    return;
  }
  // 系统不允许无工作流直接新增：未绑定工作流时不提供新增入口
  if (!workflowId.value) {
    ElMessage.warning("未配置新增工作流，无法新增");
    return;
  }
  if (!hasPermStart.value) {
    ElMessage.warning("暂无新增权限");
    return;
  }
  openBizForm("create");
}

/**
 * 打开流程编辑表单：对选中数据发起编辑流程（提交即落库、走审批）。
 * 目标行：多选勾选恰一条优先，单选模式（行高亮）回退当前行；业务停用/未配编辑工作流/无流程编辑权限时提示
 */
function openEditForm() {
  if (!businessEnabled.value) {
    ElMessage.warning("业务已停用，无法编辑");
    return;
  }
  if (!editWorkflowId.value) {
    ElMessage.warning("未配置编辑工作流");
    return;
  }
  if (!hasPerm("flowEdit")) {
    ElMessage.warning("暂无流程编辑权限");
    return;
  }
  const rows = getSelectedRows();
  if (rows.length > 1) {
    ElMessage.warning("仅支持单条数据编辑");
    return;
  }
  const target = rows[0] ?? currentRow.value;
  if (!target) {
    ElMessage.warning("请先选择一条数据");
    return;
  }
  //在途互斥前置提示：存在活跃实例时不再打开编辑页签（后端仍有同口径强校验）
  if (isFlowAliveState(target.flowState)) {
    ElMessage.warning("该数据正在流程办理中，请通过流程任务处理");
    return;
  }
  openBizForm("flowEdit", target);
}

/**
 * 打开删除流程表单：对选中数据发起删除流程（审批通过后删除业务数据）。
 * 目标行：多选勾选恰一条优先，单选模式（行高亮）回退当前行；业务停用/未配删除工作流/无删除权限时提示
 */
function openDeleteFlow() {
  if (!businessEnabled.value) {
    ElMessage.warning("业务已停用，无法删除");
    return;
  }
  if (!deleteWorkflowId.value) {
    ElMessage.warning("未配置删除工作流");
    return;
  }
  if (!hasPerm("delete")) {
    ElMessage.warning("暂无删除权限");
    return;
  }
  const rows = getSelectedRows();
  if (rows.length > 1) {
    ElMessage.warning("仅支持单条数据删除");
    return;
  }
  const target = rows[0] ?? currentRow.value;
  if (!target) {
    ElMessage.warning("请先选择一条数据");
    return;
  }
  //在途互斥前置提示：存在活跃实例时不再打开删除页签（后端仍有同口径强校验）
  if (isFlowAliveState(target.flowState)) {
    ElMessage.warning("该数据正在流程办理中，请先处理在途流程");
    return;
  }
  openBizForm("deleteFlow", target);
}

/** 查询当前业务动态权限码 biz:data:{businessId}:{type} 是否命中 */
function hasPerm(type: "page" | "get" | "start" | "flowEdit" | "delete"): boolean {
  return hasPerms(bizDataPerm(businessId.value, type));
}

/** 获取多选列已勾选的行数据（返回原始对象副本，避免外部改动响应式数据） */
function getSelectedRows(): Record<string, any>[] {
  return selectedRows.value.map(r => toRaw(r));
}

/** 获取已勾选行在当前页数据中的索引 */
function getSelectedRowIndexes(): number[] {
  return selectedRowIndexes.value;
}

// ============================================================
// 批量打印（工具栏「打印」按钮经 api.callMethod 调用）
// ============================================================
/** 是否挂载打印入口（每次触发重建，保证打印入口按本次数据重新执行模板匹配） */
const printDialogMounted = ref(false);
/** 打印入口组件实例（通过其暴露的 open(dataIds) 主动打开） */
const printEntryRef = ref<{ open: (dataIds?: string[]) => Promise<void> }>();
/** 打印入口的业务 ID */
const printBusinessId = ref("");
/** 本次批量打印的数据主键集合 */
const printDataIds = ref<string[]>([]);
/** 本次批量打印携带的工作流 ID（列表配置了新增工作流时才有） */
const printWorkflowId = ref("");

/**
 * 等待打印入口组件实例就绪
 *
 * 组件为异步加载：loader 已预加载后通常一帧内即可取到实例，这里最多再等若干帧，
 * 避免一次性 nextTick 偶发取不到而误报加载失败。
 *
 * @returns 组件实例；始终未就绪时返回 undefined
 */
async function waitPrintEntryRef() {
  for (let i = 0; i < 10; i++) {
    await nextTick();
    if (printEntryRef.value) return printEntryRef.value;
  }
  return undefined;
}

/**
 * 批量打印已勾选数据
 *
 * 仅多选模式可用：把勾选行的主键交给打印入口，由打印入口按当前业务/工作流匹配模板，
 * 逐条渲染后合并为一份文档（条间分页）。
 *
 * @returns 无返回值；未满足条件时以 ElMessage 提示并返回
 */
async function printSelected() {
  if (selectionMode.value !== "multiple") {
    ElMessage.warning("批量打印需要先将列表选择模式设为多选");
    return;
  }
  const rows = getSelectedRows();
  if (!rows.length) {
    ElMessage.warning("请先选择要打印的数据");
    return;
  }
  // 业务 ID 优先取列表配置，关联列表/子表等场景回退到行数据自带业务 ID
  const bizId = businessId.value || String(rows[0]?.businessId ?? "");
  if (!bizId) {
    ElMessage.warning("未配置所属业务，无法打印");
    return;
  }
  const dataIds = rows.map(row => String(row?.id ?? "")).filter(Boolean);
  if (!dataIds.length) {
    ElMessage.warning("选中数据缺少主键，无法打印");
    return;
  }
  printBusinessId.value = bizId;
  printDataIds.value = dataIds;
  printWorkflowId.value = workflowId.value;
  // 先卸载再挂载：确保打印入口每次都按本次数据重新执行模板匹配与渲染
  printDialogMounted.value = false;
  await nextTick();
  // 异步组件首次加载需要等待；先预加载，保证挂载时即可渲染真实组件
  try {
    await loadPrintEntryDialog();
  } catch {
    ElMessage.error("打印入口加载失败，请重试");
    return;
  }
  printDialogMounted.value = true;
  const instance = await waitPrintEntryRef();
  if (!instance) {
    printDialogMounted.value = false;
    ElMessage.error("打印入口加载失败，请重试");
    return;
  }
  await instance.open(dataIds);
}

/** 获取表格当前页的全部行数据（返回原始对象副本） */
function getRows(): Record<string, any>[] {
  return tableData().map(r => toRaw(r));
}

/** 重新查询当前页数据 */
function refresh() {
  proTableRef.value?.getTableList();
}

/**
 * 设置外部查询条件：按字段合并覆盖注入（同名 field 覆盖、异名累积），注入后每次查询自动携带。
 *
 * 入参为与后端 filters 同构的结构化条件数组；传 null 清空全部已注入条件（传空数组不改动）。
 * 与「查询字段」配置命中同一字段时，注入条件优先（避免同字段双条件 AND 后恒空）。
 *
 * @param filters 结构化条件数组，如 [{ field: "amount", op: "ge", value: 100 }]；传 null 清空
 * @param refresh 是否立即从第 1 页重新查询，默认 true
 */
function setQueryParams(filters?: BizDataFilter[] | null, refresh: boolean = true) {
  injectedFilters.value = filters == null ? [] : upsertInjectedFilters(injectedFilters.value, filters);
  if (refresh && !isStaticMode.value) proTableRef.value?.search();
}

defineExpose({
  openCreateForm,
  openEditForm,
  openDeleteFlow,
  hasPerm,
  getSelectedRows,
  getSelectedRowIndexes,
  getRows,
  refresh,
  setQueryParams,
  exportData,
  canExport,
  printSelected
});
</script>

<style scoped lang="scss">
.biz-table-renderer {
  width: 100%;

  /* 设计态：整体不响应鼠标交互（工具栏插槽区单独放开），避免画布中误触表格 */
  &.is-design {
    pointer-events: none;
  }
}

/* 查询参数栏与表格的间隔（物料无 .table-box 包裹层，element.scss 全局规则不生效） */
.biz-table-renderer :deep(.table-search) {
  margin-bottom: 5px;
}

/* 未绑定业务的配置提示（仅设计态） */
.biz-table-config-tip {
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* 查询方案总数口径提示（估算/未知语义的补充说明，不抢占表格空间） */
.biz-total-mode-hint {
  margin-bottom: 4px;
  font-size: 12px;
  line-height: 18px;
  text-align: right;
  color: var(--el-text-color-secondary);
}

/* 关联列表的平台注入条件提示（只读，不提供编辑入口） */
.biz-relation-hint {
  padding: 4px 12px;
  margin-bottom: 6px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-lighter);
  border-radius: 4px;
}

/* 批量打印入口宿主：只承载 PrintEntryDialog 的触发按钮，不参与布局也不可见 */
.biz-print-entry-host {
  position: absolute;
  width: 0;
  height: 0;
  overflow: hidden;
  pointer-events: none;
  visibility: hidden;
}

/* 查询方案参数区：按方案定义自动生成，横向排布并允许换行 */
.biz-plan-param-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: center;
  padding: 8px 12px;
  margin-bottom: 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  background: var(--el-fill-color-lighter);

  .biz-plan-param-item {
    display: flex;
    gap: 6px;
    align-items: center;
  }

  .biz-plan-param-label {
    font-size: 13px;
    color: var(--el-text-color-regular);
    white-space: nowrap;

    &.is-required::before {
      margin-right: 2px;
      color: var(--el-color-danger);
      content: "*";
    }
  }

  .biz-plan-param-control {
    width: 180px;
  }
}

/* 工具栏插槽可拖拽区域（设计态）：覆盖父级 pointer-events:none，确保拖拽与点选可交互 */
.toolbar-zone {
  pointer-events: auto;
  position: relative;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  width: 100%;
  min-height: 24px;
  padding: 2px 0;
}

.toolbar-zone.is-empty {
  border: 1px dashed #dcdfe6;
  border-radius: 4px;
  padding: 2px 8px;
  min-height: 26px;
  transition:
    border-color 0.2s,
    background-color 0.2s;
}

.toolbar-zone.is-empty:hover {
  border-color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 5%, transparent);
}

.toolbar-zone-draggable {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 24px;
  width: 100%;
}

/* 预览/运行态工具栏：各组件自成根节点，靠容器 gap 提供按钮间距 */
.toolbar-zone-preview {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  max-width: 100%;
}

.toolbar-empty-hint {
  font-size: 12px;
  color: #909399;
  pointer-events: none;
  user-select: none;
}

.toolbar-child-item {
  position: relative;
  display: inline-flex;
  align-items: center;
  padding: 1px 2px;
  border: 1px solid transparent;
  border-radius: 3px;
  cursor: pointer;
  transition:
    border-color 0.2s,
    background 0.2s;
}

.toolbar-child-item,
.toolbar-child-item * {
  cursor: pointer !important;
  pointer-events: auto;
}

.toolbar-child-item:hover {
  border-color: var(--el-color-primary);
}

.toolbar-child-item.is-selected {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.toolbar-child-toolbar {
  position: absolute;
  bottom: -20px;
  left: 0;
  height: 18px;
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--el-color-primary);
  color: white;
  font-size: 11px;
  padding: 0 6px;
  border-radius: 0 0 4px 4px;
  z-index: 10;
  white-space: nowrap;
}

.toolbar-child-toolbar .toolbar-actions .el-icon {
  cursor: pointer !important;
  margin-left: 3px;
  font-size: 14px;
}

.toolbar-child-toolbar .toolbar-actions .el-icon:hover {
  opacity: 0.7;
}

.biz-table-renderer :deep(.biz-table-row-actions) {
  display: inline-flex;
  align-items: center;

  .el-button + .el-button {
    margin-left: 8px;
  }
}
</style>
