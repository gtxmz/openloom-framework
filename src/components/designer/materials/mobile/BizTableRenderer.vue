<template>
  <div class="biz-table-mobile-renderer" :style="rootStyle">
    <!-- 设计态或配置不全：静态占位卡片 -->
    <div v-if="isPlaceholder" class="biz-mobile-placeholder">
      <div class="placeholder-bar">
        <van-icon name="records-o" size="16" />
        <span class="placeholder-title">{{ schema.label || "业务列表" }}</span>
        <span class="placeholder-tip">{{ placeholderTip }}</span>
      </div>
      <div class="placeholder-card">
        <div class="placeholder-card-title">R20260101-0001</div>
        <div class="placeholder-card-row"><span>字段1</span><span>示例数据</span></div>
        <div class="placeholder-card-row"><span>字段2</span><span>示例数据</span></div>
        <div class="placeholder-card-row"><span>创建时间</span><span>2026-01-01 00:00</span></div>
      </div>
      <div class="placeholder-card is-dim">
        <div class="placeholder-card-title">R20260101-0002</div>
        <div class="placeholder-card-row"><span>字段1</span><span>示例数据</span></div>
      </div>
      <!-- 底部操作条插槽：设计态可拖入组件并点选配置，运行态直接渲染插槽内组件 -->
      <div v-if="mode === 'design' || headerChildren.length" class="placeholder-actions">
        <div v-if="mode === 'design'" class="actions-zone" :class="{ 'is-empty': !headerChildren.length }">
          <draggable
            :model-value="headerChildren"
            :group="{ name: 'designer', put: true }"
            :animation="200"
            item-key="id"
            class="actions-zone-draggable"
            data-container-type="tableHeader"
            ghost-class="ghost-item"
            :move="handleDragMove"
            @end="handleDragEnd"
            @update:model-value="onHeaderChildrenUpdate"
          >
            <template #item="{ element }">
              <span
                class="actions-child-item"
                :class="{ 'is-selected': designerContext?.selectedComponentId === element.id }"
                @click.stop="designerContext?.selectComponent(element.id)"
              >
                <span
                  v-if="designerContext?.selectedComponentId === element.id"
                  class="actions-child-toolbar"
                  @mousedown.stop
                  @click.stop
                >
                  <span class="toolbar-label">{{ getComponentDisplayName(element) }}</span>
                  <span class="toolbar-actions">
                    <!-- 动态组件绑定：静态 el-icon 会在渲染函数顶部执行 resolveComponent，移动端未注册 Element Plus 时触发告警 -->
                    <component
                      :is="'el-icon'"
                      title="复制"
                      @click.stop="designerContext?.copyComponent(element.id)"
                    >
                      <CopyDocument />
                    </component>
                    <component :is="'el-icon'" title="删除" @click.stop="removeHeaderChild(element.id)">
                      <Delete />
                    </component>
                  </span>
                </span>
                <span class="actions-child-content">
                  <ComponentRenderer :schema="element" mode="design" />
                </span>
              </span>
            </template>
          </draggable>
          <span v-if="!headerChildren.length" class="actions-empty-hint">拖拽按钮等组件到此处</span>
        </div>
        <template v-else>
          <ComponentRenderer v-for="child in headerChildren" :key="child.id" :schema="child" :mode="mode" />
        </template>
      </div>
    </div>

    <!-- 运行态：搜索 + 下拉刷新 + 滚动加载卡片列表 -->
    <template v-else>
      <van-search v-if="showKeywordSearch" v-model="keyword" placeholder="输入关键词搜索" shape="round" @update:model-value="onSearch" />
      <!-- 关联列表：平台注入的主表记录条件只读展示 -->
      <div v-if="relationHint" class="biz-mobile-relation-hint">{{ relationHint }}</div>
      <!-- 查询方案参数：按方案定义自动生成输入项，失焦/选择后从第 1 页重新加载 -->
      <div v-if="showPlanParamBar" class="biz-mobile-plan-params">
        <van-field
          v-for="def in planParamDefs"
          :key="def.name"
          v-model="planParamValues[def.name]"
          :label="def.label || def.name"
          :required="!!def.required"
          :type="paramInputType(def)"
          :readonly="paramNeedsPicker(def)"
          :is-link="paramNeedsPicker(def)"
          label-width="88px"
          @click="openParamPicker(def)"
          @blur="refreshFromPlanParams"
        />
      </div>
      <van-popup
        v-model:show="paramPicker.visible"
        position="bottom"
        round
        :z-index="VANT_Z_INDEX"
        :teleport="resolveVantTeleport()"
      >
        <van-picker :columns="paramPickerColumns" @confirm="onParamPickerConfirm" @cancel="paramPicker.visible = false" />
      </van-popup>
      <van-pull-refresh v-model="refreshing" @refresh="onRefresh">
        <van-list v-model:loading="loading" :finished="finished" finished-text="没有更多了" @load="onLoad">
          <div v-for="row in rows" :key="row.id" class="biz-card" @click="goForm('detail', row)">
            <div class="biz-card-header">
              <span class="biz-card-title">{{ cardTitle(row) }}</span>
              <span class="biz-card-actions" @click.stop>
                <van-icon v-if="canFlowEdit" name="edit" size="18" color="#1989fa" @click.stop="openEditForm(row)" />
                <van-icon v-if="canDeleteFlow" name="delete" size="18" color="#ee0a24" @click.stop="openDeleteFlow(row)" />
                <van-icon name="eye-o" size="18" color="#1989fa" @click.stop="goForm('detail', row)" />
              </span>
            </div>
            <div v-for="f in cardFields" :key="f.field" class="biz-card-row">
              <span class="biz-card-label">{{ f.label }}</span>
              <span class="biz-card-value">{{ formatCell(row, f.field) }}</span>
            </div>
          </div>
        </van-list>
      </van-pull-refresh>
      <div v-if="headerChildren.length" class="biz-mobile-actions">
        <ComponentRenderer v-for="child in headerChildren" :key="child.id" :schema="child" :mode="mode" />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, toRaw, inject, provide, defineAsyncComponent } from "vue";
import { routerKey, type Router } from "vue-router";
import { showToast } from "vant";
import { CopyDocument, Delete } from "@element-plus/icons-vue";
import draggable from "vuedraggable-es";
import { bizDataApi } from "@/api/modules/system/bizData";
import { dictLabel, dictOptions } from "@/components/ConditionGroupEditor/dictOptions";
import { bizDataPerm, hasPerms } from "@/utils/perms";
import { FLOW_STATE_MAP, isFlowAliveState } from "@/utils/flowState";
import { usePageActivation } from "@/hooks/usePageActivation";
import { getComponentDisplayName } from "../../components";
import { handleDragMove, handleDragEnd } from "../../components/dragRules";
import { DESIGNER_INJECTION_KEY } from "../../hooks/useDesigner";
import { CONTAINER_COMPONENT_ID_KEY } from "../../hooks/useContainerContext";
import type { ComponentSchema } from "../../types";
import { normalizeCapabilities, planAllows, resolveEffectiveCapabilities } from "../biz/bizQueryPlan";
import { VANT_Z_INDEX, resolveVantTeleport } from "./vantLayer";

const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

defineOptions({ name: "MobileBizTableRenderer" });

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

// inject 设计器上下文（设计模式下用于选中/复制插槽内子组件）
const designerContext = inject(DESIGNER_INJECTION_KEY, null);

// provide 自身组件 ID：底部操作条插槽内的子组件在事件代码中用 containerComponentId 引用本列表
provide(CONTAINER_COMPONENT_ID_KEY, computed(() => props.schema.id));

// ============================================================
// 底部操作条插槽子组件
// ============================================================
const headerChildren = computed<ComponentSchema[]>(() => props.schema.headerChildren ?? []);

function onHeaderChildrenUpdate(children: ComponentSchema[]) {
  props.schema.headerChildren = children;
  designerContext?.pushHistory("更新底部操作条组件");
}

function removeHeaderChild(id: string) {
  const children = props.schema.headerChildren ?? [];
  props.schema.headerChildren = children.filter(c => c.id !== id);
  designerContext?.pushHistory("移除底部操作条组件");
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
// 查询方案ID：留空时请求体、交互与接入方案前完全一致
const queryPlanId = computed(() => String(p.value.queryPlanId || ""));
// 业务组件配置的详情视图（{code, version}）：打开详情、或未配工作流时新增，随 query 传给 /bizForm
const detailView = computed(() => (p.value.detailView ?? null) as { code?: string; version?: number } | null);

const hasPermStart = computed(() => hasPerms(bizDataPerm(businessId.value, "start")));

const rootStyle = computed(() => props.style || {});

// vue-router 实例：移动端为 SPA 内跳转（/bizForm 在静态移动路由中注册）
const router = inject(routerKey, null) as Router | null;

// ============================================================
// 运行态/占位判定
// ============================================================
const isPlaceholder = computed(() => props.mode === "design" || !businessId.value);

const placeholderTip = computed(() => {
  if (!businessId.value) return "请在属性面板中选择业务";
  return "";
});

// ============================================================
// 主表模型字段（/bizData/getStartForm）
// ============================================================
const modelFields = ref<BizDataModelField[]>([]);
// 业务启停状态（getStartForm 随元数据返回）：停用时置灰新增按钮
const businessEnabled = ref(true);
// 运行时模型 ID（getStartForm 元数据返回）：新 schema 只绑业务，模型由业务主模型解析
const runtimeModelId = ref("");
// 生效模型 ID：旧 schema 显式绑定值优先，否则用元数据返回的业务主模型
const effectiveModelId = computed(() => schemaModelId.value || runtimeModelId.value);

// ============================================================
// 查询方案能力（移动端只有关键字搜索，故仅消费 keyword 能力）
// ============================================================
/** 方案能力声明（null=未声明，不限制） */
const planCapabilities = ref<BizQueryCapability[] | null>(null);
/** 能力声明签名：内容等价时不替换数组引用 */
let planCapabilitiesKey = "";

/**
 * 记录方案能力声明（分页响应与方案详情共用）
 *
 * @param raw 能力声明原始值
 */
function applyPlanCapabilities(raw: unknown) {
  const capabilities = normalizeCapabilities(raw);
  const key = capabilities ? capabilities.join(",") : "";
  if (key === planCapabilitiesKey) return;
  planCapabilitiesKey = key;
  planCapabilities.value = capabilities;
}

/** 生效能力集：未配置方案时恒为 null */
const effectivePlanCapabilities = computed(() => resolveEffectiveCapabilities(queryPlanId.value, planCapabilities.value));

/**
 * 能力判定入口
 *
 * @param capability 能力键
 * @returns 是否允许该能力对应的交互
 */
function planSupports(capability: BizQueryCapability): boolean {
  return planAllows(effectivePlanCapabilities.value, capability);
}

/** 关键字搜索显隐：方案未声明 keyword 时隐藏搜索框 */
const showKeywordSearch = computed(() => planSupports("keyword"));

// ============================================================
// 查询方案参数（按方案定义自动生成输入项，值随分页请求下发）
// ============================================================
/** 方案参数定义（仅运行态且方案声明了参数时非空） */
const planParamDefs = ref<BizQueryParamDef[]>([]);
/** 参数当前值（键为参数名，初值取方案默认值） */
const planParamValues = reactive<Record<string, any>>({});
/** 参数定义签名：方案未变时不替换数组引用 */
let planParamKey = "";

/** 参数区显隐：占位态不渲染，仅方案声明了参数时显示 */
const showPlanParamBar = computed(() => !isPlaceholder.value && planParamDefs.value.length > 0);

/** 二选一参数（布尔/字典）走底部选择器，其余用原生输入 */
const paramPicker = reactive<{ visible: boolean; def: BizQueryParamDef | null; value: string }>({
  visible: false,
  def: null,
  value: ""
});

/** 选择器选项（布尔固定是/否，字典取编码项） */
const paramPickerColumns = computed<Array<{ text: string; value: string }>>(() => {
  const def = paramPicker.def;
  if (!def) return [];
  if (def.type === "BOOLEAN") {
    return [
      { text: "是", value: "true" },
      { text: "否", value: "false" }
    ];
  }
  return dictOptions(def.dictCode).map(item => ({ text: item.label, value: item.value }));
});

/** 方案运行视图请求缓存：参数渲染与入口能力判定共用同一次请求（操作条按钮挂载早于首屏分页响应） */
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
  () => [queryPlanId.value, isPlaceholder.value, effectiveModelId.value] as const,
  async ([planId, placeholder, modelId]) => {
    planParamDefs.value = [];
    planParamKey = "";
    planCapabilities.value = null;
    planCapabilitiesKey = "";
    Object.keys(planParamValues).forEach(key => delete planParamValues[key]);
    if (!planId || placeholder || !modelId) return;
    let data: BizQueryPlanRuntimeView | null = null;
    try {
      data = await loadPlanView(modelId, planId);
    } catch {
      // 请求失败已由全局拦截器提示，保持不限制能力的既有表现
      return;
    }
    if (!data) return;
    //分页响应可能晚于按钮挂载，这里用运行视图补上能力声明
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
 * 原生输入框类型映射（布尔/字典只读，点击弹选择器）
 *
 * @param def 参数定义
 * @returns van-field type
 */
function paramInputType(def: BizQueryParamDef): "text" | "number" | "date" | "datetime-local" {
  if (def.type === "NUMBER") return "number";
  if (def.type === "DATE") return "date";
  if (def.type === "DATETIME") return "datetime-local";
  return "text";
}

/**
 * 参数是否走底部选择器
 *
 * @param def 参数定义
 * @returns true=只读并弹选择器
 */
function paramNeedsPicker(def: BizQueryParamDef): boolean {
  return def.type === "BOOLEAN" || def.type === "DICT";
}

/** 打开二选一参数的选择器 */
function openParamPicker(def: BizQueryParamDef) {
  if (!paramNeedsPicker(def)) return;
  paramPicker.def = def;
  paramPicker.value = String(planParamValues[def.name] ?? "");
  paramPicker.visible = true;
}

/** 选择器确认：写回参数值并重新查询 */
function onParamPickerConfirm({ selectedOptions }: { selectedOptions: Array<{ value: string }> }) {
  const value = selectedOptions?.[0]?.value ?? "";
  if (paramPicker.def && value) planParamValues[paramPicker.def.name] = value;
  paramPicker.visible = false;
  refreshFromPlanParams();
}

/**
 * 收集方案参数值（空值不下发，由后端按默认值处理）
 *
 * @returns 参数表；无参数或无有效值时返回 undefined
 */
function collectPlanParams(): Record<string, any> | undefined {
  const result: Record<string, any> = {};
  for (const def of planParamDefs.value) {
    let value = planParamValues[def.name];
    if (value === undefined || value === null || value === "") continue;
    if (def.type === "NUMBER") value = Number(value);
    //原生 datetime-local 输出带 T，后端按 yyyy-MM-dd HH:mm:ss 解析
    if (def.type === "DATETIME") value = String(value).replace("T", " ");
    result[def.name] = value;
  }
  return Object.keys(result).length ? result : undefined;
}

/** 必填参数缺失项 */
function missingRequiredParams(): string[] {
  return planParamDefs.value
    .filter(def => def.required)
    .filter(def => {
      const value = planParamValues[def.name];
      return value === undefined || value === null || value === "";
    })
    .map(def => def.label || def.name);
}

/** 参数变更后从第 1 页重新加载 */
function refreshFromPlanParams() {
  if (isPlaceholder.value) return;
  const missing = missingRequiredParams();
  if (missing.length) {
    showToast({ message: `请填写查询参数：${missing.join("、")}`, zIndex: VANT_Z_INDEX, teleport: resolveVantTeleport() });
    return;
  }
  onSearch();
}

/** 卡片「编辑流程」入口显隐：运行态、业务启用、已配置编辑工作流且有流程编辑权限 */
const canFlowEdit = computed(
  () => !isPlaceholder.value && businessEnabled.value && !!editWorkflowId.value && hasPerm("flowEdit")
);

/** 卡片「删除」入口显隐：运行态、业务启用、已配置删除工作流且有删除权限 */
const canDeleteFlow = computed(
  () => !isPlaceholder.value && businessEnabled.value && !!deleteWorkflowId.value && hasPerm("delete")
);

watch(
  () => [businessId.value, isPlaceholder.value] as const,
  async ([biz, placeholder]) => {
    modelFields.value = [];
    businessEnabled.value = true;
    runtimeModelId.value = "";
    if (placeholder || !biz) return;
    const { data } = await bizDataApi().getStartForm({ businessId: biz });
    modelFields.value = data?.fields ?? [];
    businessEnabled.value = data?.businessEnable !== false;
    runtimeModelId.value = String(data?.modelId || "");
  },
  { immediate: true }
);

// ============================================================
// 卡片字段配置（未配置时取模型可见字段前 5 个）
// ============================================================
const CARD_VISIBLE_TYPES = new Set(["TEXT", "CODE", "BILL_NO", "INTEGER", "DECIMAL", "DATE", "TIME", "DATETIME"]);

const cardFields = computed<Array<{ label: string; field: string }>>(() => {
  const configured = (p.value.fields ?? []) as Array<{ label?: string; field?: string }>;
  if (configured.length) {
    return configured.filter(f => f.field).map(f => ({ label: f.label || fieldLabel(f.field!), field: f.field! }));
  }
  return modelFields.value
    .filter(f => !f.builtIn && CARD_VISIBLE_TYPES.has(f.type))
    .slice(0, 5)
    .map(f => ({ label: f.name, field: f.fieldKey }));
});

/** 内置字段中文名（含流程伪字段，page 接口回填） */
const BUILTIN_LABELS: Record<string, string> = {
  id: "记录ID",
  create_time: "创建时间",
  createByName: "创建人",
  update_time: "更新时间",
  updateByName: "更新人",
  flowState: "流程状态",
  flowCurrentNodeNames: "当前节点"
};

function fieldLabel(fieldKey: string): string {
  if (BUILTIN_LABELS[fieldKey]) return BUILTIN_LABELS[fieldKey];
  return modelFields.value.find(f => f.fieldKey === fieldKey)?.name ?? fieldKey;
}

/** 卡片标题：单据号优先，其次第一个配置字段值 */
function cardTitle(row: Record<string, any>): string {
  if (row.bill_no) return String(row.bill_no);
  const first = cardFields.value[0];
  if (first && row[first.field] != null && row[first.field] !== "") return formatCell(row, first.field);
  return `记录 ${row.id}`;
}

function formatCell(row: Record<string, any>, fieldKey: string): string {
  const v = row[fieldKey];
  if (v == null || v === "") return "--";
  // 流程伪字段显示中文标签（与 PC 端 el-tag 文案一致）
  if (fieldKey === "flowState") return FLOW_STATE_MAP[String(v)]?.label ?? String(v);
  // 字典字段显示字典项名称：dictItems 未命中缓存时发起加载，reactive 缓存驱动卡片重渲染自动生效
  const mf = modelFields.value.find(f => f.fieldKey === fieldKey);
  if (mf?.type === "CODE" && mf.dictId) return dictLabel(mf.dictId, v) ?? String(v);
  return String(v);
}

// ============================================================
// 数据查询：关键词搜索（对单据号/首个文本字段 like）+ 分页加载
// ============================================================
const keyword = ref("");

// ============================================================
// 关联列表：主表记录 ID 由平台注入（R8）
// ============================================================
/** 表单上下文（PageRenderer 提供）：关联列表据此取当前表单记录ID */
const formData = inject<Record<string, any> | undefined>("designerFormData", undefined);
/** 关联主表字段（空表示不做关联注入） */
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

/** 关联条件只读提示 */
const relationHint = computed(() =>
  relationFilters.value.length ? `关联条件：${fieldLabel(relationField.value)} = 当前记录` : ""
);

// 表单记录切换后按新记录重新加载
watch(relationRecordId, () => {
  if (isPlaceholder.value || !relationRecordId.value) return;
  onSearch();
});

/** 搜索目标字段：单据号字段优先，其次第一个文本类字段 */
const searchField = computed(() => {
  const billNo = modelFields.value.find(f => f.type === "BILL_NO");
  if (billNo) return billNo.fieldKey;
  const text = modelFields.value.find(f => f.type === "TEXT" || f.type === "CODE");
  return text?.fieldKey ?? "";
});

function buildFilters(): BizDataFilter[] {
  // 方案未声明 keyword：移动端没有独立筛选区，关键字即唯一查询入口，提示已隐藏时也不再下发隐形过滤
  if (!planSupports("keyword")) return [];
  const kw = keyword.value.trim();
  if (kw && searchField.value) {
    return [{ field: searchField.value, op: "like", value: kw }];
  }
  return [];
}

const rows = ref<Record<string, any>[]>([]);
const loading = ref(false);
const finished = ref(false);
const refreshing = ref(false);
let pageNum = 0;

async function fetchPage() {
  //元数据未就绪时模型ID为空：van-list 首屏 load 会早于 getStartForm 返回，此时请求必被后端 @NotNull 拒绝，直接跳过等元数据到达后由 watch 重载
  if (!effectiveModelId.value) return;
  const planId = queryPlanId.value;
  //必填参数缺失时不发起请求（脚本只能拿到空值，结果无意义），提示后停止加载等待填写
  const missingParams = planId ? missingRequiredParams() : [];
  if (missingParams.length) {
    showToast({
      message: `请填写查询参数：${missingParams.join("、")}`,
      zIndex: VANT_Z_INDEX,
      teleport: resolveVantTeleport()
    });
    finished.value = true;
    return;
  }
  const requestBody: ReqBizDataPageParams = {
    modelId: effectiveModelId.value,
    pageNum,
    pageSize: pageSize.value,
    filters: buildFilters()
  };
  // 方案模式不预置 id 倒序：后端无排序条件时本就按 id 倒序，预置会让未声明 sort 的查询脚本被能力校验拒绝；
  // 能力声明未知（首个响应前）时同样不预置，声明含 sort 后再按原口径下发
  if (!planId || (planCapabilities.value !== null && planSupports("sort"))) {
    requestBody.orders = [{ field: "id", dir: "desc" }];
  }
  // 只在配置了方案时才拼 planId：留空时请求体与接入方案前逐字段一致
  if (planId) requestBody.planId = planId;
  const planParams = collectPlanParams();
  if (planParams) requestBody.params = planParams;
  //平台关联注入条件：独立下发，脚本方案由后端逐行校验
  if (relationFilters.value.length) requestBody.injectedFilters = relationFilters.value;
  const { data } = await bizDataApi().page(requestBody);
  if (planId) applyPlanCapabilities(data?.capabilities);
  const list = data?.data ?? [];
  rows.value = pageNum === 1 ? list : rows.value.concat(list);
  if (planId && (data?.totalMode === "ESTIMATED" || data?.totalMode === "UNKNOWN")) {
    // 总数不可信时不能用 total 判断到底：以「本页是否满页」作为还有下一页的依据
    finished.value = list.length < pageSize.value;
    return;
  }
  if (rows.value.length >= (data?.total ?? 0)) finished.value = true;
}

/** van-list 滚动触底加载 */
async function onLoad() {
  if (isPlaceholder.value) {
    loading.value = false;
    finished.value = true;
    return;
  }
  //模型ID未就绪（元数据请求在途）：不发请求也不推进页码，保持 finished=false 待 watch 触发首屏加载
  if (!effectiveModelId.value) {
    loading.value = false;
    finished.value = false;
    return;
  }
  pageNum++;
  try {
    await fetchPage();
  } catch {
    // 内存分页超限（610）等失败由全局拦截器统一提示；这里只结束 loading，保持 finished 现值供下拉重试
  } finally {
    loading.value = false;
    refreshing.value = false;
  }
}

/** 下拉刷新 */
function onRefresh() {
  pageNum = 0;
  finished.value = false;
  rows.value = [];
  // 程序化刷新时 van-list 不会自行置位，先置住避免 finished 由 true→false 触发重复 load
  loading.value = true;
  onLoad();
}

/** 关键词变化：重置并重新加载（由 van-list 的 load 事件驱动，先置 finished 触发重新检测） */
function onSearch() {
  pageNum = 0;
  finished.value = false;
  rows.value = [];
  loading.value = true;
  onLoad();
}

// 业务/生效模型变化时重置列表
watch(
  () => [businessId.value, effectiveModelId.value] as const,
  () => {
    if (isPlaceholder.value) return;
    pageNum = 0;
    finished.value = false;
    rows.value = [];
    loading.value = true;
    onLoad();
  }
);

// ============================================================
// 行操作：跳转 /mobileFlowForm（移动端 Vant 业务表单页）
// ============================================================
function goForm(mode: "create" | "detail" | "flowEdit" | "deleteFlow", row?: Record<string, any>) {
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
  if (router) {
    router.push({ path: "/mobileFlowForm", query });
  } else {
    window.location.href = `/mobileFlowForm?${new URLSearchParams(query).toString()}`;
  }
}

// ============================================================
// 组件方法（defineExpose 暴露，供底部操作条插槽内组件的事件代码经 containerComponentId 调用）
// ============================================================
/** 打开业务新增表单：业务停用或无发起权限时 toast 提示，否则跳转 /bizForm */
function openCreateForm() {
  if (!businessEnabled.value) {
    showToast({ message: "业务已停用，无法新增", zIndex: VANT_Z_INDEX, teleport: resolveVantTeleport() });
    return;
  }
  // 系统不允许无工作流直接新增：未绑定工作流时不提供新增入口
  if (!workflowId.value) {
    showToast({ message: "未配置新增工作流，无法新增", zIndex: VANT_Z_INDEX, teleport: resolveVantTeleport() });
    return;
  }
  if (!hasPermStart.value) {
    showToast({ message: "暂无新增权限", zIndex: VANT_Z_INDEX, teleport: resolveVantTeleport() });
    return;
  }
  goForm("create");
}

/** 打开编辑表单（流程编辑）：对指定行数据发起编辑流程；行内编辑入口传入卡片行，方法调用未传行时提示先选择 */
function openEditForm(row?: Record<string, any>) {
  if (!businessEnabled.value) {
    showToast({ message: "业务已停用，无法编辑", zIndex: VANT_Z_INDEX, teleport: resolveVantTeleport() });
    return;
  }
  if (!editWorkflowId.value) {
    showToast({ message: "未配置编辑工作流", zIndex: VANT_Z_INDEX, teleport: resolveVantTeleport() });
    return;
  }
  if (!hasPerm("flowEdit")) {
    showToast({ message: "暂无流程编辑权限", zIndex: VANT_Z_INDEX, teleport: resolveVantTeleport() });
    return;
  }
  if (!row) {
    showToast({ message: "请先选择一条数据", zIndex: VANT_Z_INDEX, teleport: resolveVantTeleport() });
    return;
  }
  //在途互斥前置提示：存在活跃实例时不再跳转编辑页（后端仍有同口径强校验）
  if (isFlowAliveState(row.flowState)) {
    showToast({ message: "该数据正在流程办理中，请通过流程任务处理", zIndex: VANT_Z_INDEX, teleport: resolveVantTeleport() });
    return;
  }
  goForm("flowEdit", row);
}

/**
 * 打开删除申请表单：对指定行发起删除流程（审批通过后才删除数据）。
 * 行内删除图标传入卡片行；方法调用未传行时提示先选择
 */
function openDeleteFlow(row?: Record<string, any>) {
  if (!businessEnabled.value) {
    showToast({ message: "业务已停用，无法删除", zIndex: VANT_Z_INDEX, teleport: resolveVantTeleport() });
    return;
  }
  if (!deleteWorkflowId.value) {
    showToast({ message: "未配置删除工作流", zIndex: VANT_Z_INDEX, teleport: resolveVantTeleport() });
    return;
  }
  if (!hasPerm("delete")) {
    showToast({ message: "暂无删除权限", zIndex: VANT_Z_INDEX, teleport: resolveVantTeleport() });
    return;
  }
  if (!row) {
    showToast({ message: "请先选择一条数据", zIndex: VANT_Z_INDEX, teleport: resolveVantTeleport() });
    return;
  }
  // 在途互斥前置提示：存在活跃实例时不再跳转删除页（后端仍有同口径强校验）
  if (isFlowAliveState(row.flowState)) {
    showToast({ message: "该数据正在流程办理中，请先处理在途流程", zIndex: VANT_Z_INDEX, teleport: resolveVantTeleport() });
    return;
  }
  goForm("deleteFlow", row);
}

/** 查询当前业务动态权限码 biz:data:{businessId}:{type} 是否命中 */
function hasPerm(type: "page" | "get" | "start" | "flowEdit" | "delete"): boolean {
  return hasPerms(bizDataPerm(businessId.value, type));
}

/** 获取列表已加载的全部行数据（返回原始对象副本，避免外部改动响应式数据） */
function getRows(): Record<string, any>[] {
  return rows.value.map(r => toRaw(r));
}

/** 清空已加载数据并重新加载第一页 */
function refresh() {
  onRefresh();
}

// 页面重新可见（新增/详情返回、切回页签）：回到第一页重取；设计态与占位态不请求
usePageActivation(() => refresh(), () => !isPlaceholder.value);

defineExpose({ openCreateForm, openEditForm, openDeleteFlow, hasPerm, getRows, refresh });
</script>

<style scoped lang="scss">
.biz-table-mobile-renderer {
  width: 100%;
  min-height: 100px;
}

/* 查询方案参数区：按方案定义自动生成，与搜索框之间留出分隔 */
.biz-mobile-plan-params {
  padding: 6px 12px;
  margin-bottom: 4px;
  background: var(--van-background-2, #fff);
  border-radius: 8px;
}

/* 关联列表的平台注入条件提示（只读） */
.biz-mobile-relation-hint {
  padding: 4px 12px;
  font-size: 12px;
  line-height: 18px;
  color: var(--van-text-color-2, #969799);
}

.biz-mobile-placeholder {
  .placeholder-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px;
    margin-bottom: 8px;
    font-size: 13px;
    color: #646566;
    background: #f7f8fa;
    border: 1px dashed #dcdee0;
    border-radius: 4px;

    .placeholder-title {
      font-weight: 600;
    }

    .placeholder-tip {
      color: #969799;
      font-size: 12px;
    }
  }

  .placeholder-card {
    padding: 10px 12px;
    margin-bottom: 8px;
    background: #fff;
    border-radius: 8px;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);

    &.is-dim {
      opacity: 0.6;
    }

    .placeholder-card-title {
      font-size: 14px;
      font-weight: 600;
      color: #323233;
      margin-bottom: 6px;
    }

    .placeholder-card-row {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      color: #969799;
      line-height: 22px;
    }
  }
  .placeholder-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 10px;
  }

  .actions-zone {
    position: relative;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    width: 100%;
    min-height: 32px;
  }

  .actions-zone.is-empty {
    border: 1px dashed #dcdee0;
    border-radius: 6px;
    padding: 4px 10px;
    min-height: 34px;
    transition:
      border-color 0.2s,
      background-color 0.2s;
  }

  .actions-zone.is-empty:hover {
    border-color: #1989fa;
    background: rgba(25, 137, 250, 0.05);
  }

  .actions-zone-draggable {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 32px;
  }

  .actions-empty-hint {
    font-size: 12px;
    color: #969799;
    pointer-events: none;
    user-select: none;
  }

  .actions-child-item {
    position: relative;
    display: flex;
    align-items: center;
    flex: 1 1 0;
    min-width: 0;
    padding: 1px 2px;
    border: 1px solid transparent;
    border-radius: 4px;
    cursor: pointer;
    transition:
      border-color 0.2s,
      background 0.2s;
  }

  .actions-child-item:hover {
    border-color: #1989fa;
  }

  .actions-child-item.is-selected {
    border-color: #1989fa;
    background: rgba(25, 137, 250, 0.08);
  }

  .actions-child-content {
    display: flex;
    flex: 1;
    min-width: 0;

    :deep(.van-button) {
      flex: 1;
    }
  }

  .actions-child-toolbar {
    position: absolute;
    bottom: -20px;
    left: 0;
    height: 18px;
    display: flex;
    align-items: center;
    gap: 6px;
    background: #1989fa;
    color: #fff;
    font-size: 11px;
    padding: 0 6px;
    border-radius: 0 0 4px 4px;
    z-index: 10;
    white-space: nowrap;

    .toolbar-actions .el-icon {
      cursor: pointer;
      margin-left: 3px;
      font-size: 14px;

      &:hover {
        opacity: 0.7;
      }
    }
  }
}

.biz-card {
  padding: 10px 12px;
  margin: 0 12px 10px;
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);

  .biz-card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;

    .biz-card-title {
      font-size: 14px;
      font-weight: 600;
      color: #323233;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .biz-card-actions {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      flex-shrink: 0;
      padding-left: 8px;
    }
  }

  .biz-card-row {
    display: flex;
    justify-content: space-between;
    font-size: 13px;
    line-height: 24px;

    .biz-card-label {
      color: #969799;
      flex-shrink: 0;
      margin-right: 12px;
    }

    .biz-card-value {
      color: #323233;
      text-align: right;
      word-break: break-all;
    }
  }
}

.biz-mobile-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px 16px;

  /* 插槽内按钮等分整行宽度（子组件渲染，scoped 样式需穿透） */
  :deep(.van-button) {
    flex: 1;
  }
}
</style>
