<template>
  <van-field
    :label="schema.label"
    :name="schema.field"
    readonly
    is-link
    v-bind="requiredAttrs"
    :model-value="displayText"
    :placeholder="placeholder"
    :disabled="isDisabled"
    :class="{ 'openloom-perm-readonly': permReadonly }"
    :style="rootStyle"
    @click="openPanel"
  >
    <template v-if="canClear" #right-icon>
      <van-icon name="clear" class="field-clear-icon" @click.stop="onClear" />
    </template>
  </van-field>

  <!-- 常规模式：关键字远程搜索 + 选择 -->
  <van-popup
    v-if="!hasChildren"
    v-model:show="showPanel"
    position="bottom"
    round
    :style="{ height: '75%' }"
    :z-index="VANT_Z_INDEX"
    :teleport="resolveVantTeleportTarget()"
  >
    <div class="remote-panel">
      <van-nav-bar
        :title="dialogTitle"
        left-text="取消"
        :right-text="multiple ? confirmText : ''"
        @click-left="closePanel"
        @click-right="confirmSelection"
      />
      <van-search v-model="keyword" :placeholder="placeholder" @update:model-value="onKeywordChange" />
      <div class="remote-list">
        <van-loading v-if="searchLoading" class="remote-loading" />
        <template v-else>
          <van-empty v-if="!searched" description="输入关键字搜索" />
          <van-empty v-else-if="!searchResults.length" description="无匹配数据" />
          <van-cell
            v-for="item in searchResults"
            :key="String(item[valueField])"
            :title="String(item[labelField] ?? '')"
            clickable
            @click="pickItem(item)"
          >
            <template #right-icon>
              <van-checkbox :model-value="isPicked(item[valueField])" />
            </template>
          </van-cell>
          <!-- 查询方案分页：逐页加载，避免一次性全量拉取 -->
          <div v-if="lookupHasMore" class="remote-load-more">
            <van-button size="small" plain block :loading="loadingMore" @click="loadMoreLookup">加载更多</van-button>
          </div>
        </template>
      </div>
    </div>
  </van-popup>

  <!-- 对话框内容（children）模式：全屏弹层渲染配置的自定义内容，确认时执行取值代码 -->
  <van-popup
    v-else
    v-model:show="showDialog"
    position="bottom"
    round
    :style="{ height: '90%' }"
    :z-index="VANT_Z_INDEX"
    :teleport="resolveVantTeleportTarget()"
  >
    <div class="remote-dialog">
      <van-nav-bar
        :title="dialogTitle"
        left-text="取消"
        :right-text="showFooterButtons ? confirmText : ''"
        @click-left="closeDialog"
        @click-right="confirm()"
      />
      <div class="remote-dialog-body">
        <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" :mode="mode" />
      </div>
    </div>
  </van-popup>
</template>

<script setup lang="ts">
/**
 * 移动端远程选择渲染器。
 *
 * 与 PC 一致的两条链路：
 * 1. 常规：按 searchApiId 定义执行接口（keyword 参数 + searchDataField 取列表），选中项的 valueField 作为值；
 *    历史值没有标签时用值本身回搜一次补齐标签（与 PC 行为一致），仍无则原样展示。
 * 2. 配置了 children：手机全屏弹层渲染对话框内容（独立 formData，不污染页面表单），
 *    确认时执行 dialogValueCode 取值。
 */
import { computed, defineAsyncComponent, inject, provide, reactive, ref, watch, type Ref } from "vue";
import type { ComponentSchema, PageSchema, ApiDefinition } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { isPermReadonly } from "./permReadonly";
import { VANT_Z_INDEX, resolveVantTeleportTarget } from "./vantLayer";
import { buildRequiredAttrs } from "./fieldRules";
import { executeApi } from "../../hooks/useApiExecutor";
import { createComponentAPI, activateExecution, deactivateExecution } from "../../hooks/useComponentAPI";
import { RUNTIME_STATES_KEY } from "../../hooks/useRuntimeState";
import { useCurrentDevice } from "../../hooks/useDesigner";
import { bizDataApi } from "@/api/modules/system/bizData";
import { resolveLookupHasMore } from "../biz/bizQueryPlan";
import http from "@/api";

const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

const pageSchema = inject<Ref<PageSchema>>("designerPageSchema", undefined!);
const formData = inject<Record<string, any>>("designerFormData", undefined!);
const setField = inject<(field: string, value: any) => void>("designerSetField", undefined!);
const runtimeStates = inject(RUNTIME_STATES_KEY, null);
const currentDevice = useCurrentDevice();
const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);

/** 对话框内容区的隔离 formData：子组件的值仅用于取值代码，不写入页面表单 */
const dialogFormData = reactive<Record<string, any>>({});
provide("designerFormData", dialogFormData);
provide("designerSetField", (field: string, value: any) => {
  dialogFormData[field] = value;
});

const p = computed(() => props.schema.props || {});
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

/** 必填星号与行内校验（点击类字段用 onChange，避免失焦即报错） */
const requiredAttrs = computed(() => buildRequiredAttrs(props.schema, { rules: true, trigger: "onChange" }));

const placeholder = computed(() => p.value.placeholder ?? "请输入关键字搜索");
const multiple = computed(() => !!p.value.multiple);
const valueField = computed(() => p.value.valueField || "id");
const labelField = computed(() => p.value.labelField || "name");
const searchApiId = computed(() => p.value.searchApiId || "");
const searchDataField = computed(() => p.value.searchDataField || "");
// 查询方案ID：有值时改走 /bizData/lookup（关键字远程搜索 + 分页），留空完全沿用搜索接口配置
const queryPlanId = computed(() => String(p.value.queryPlanId || ""));
// 方案归属模型ID快照：lookup 需要回传模型，由属性面板选择方案时一并写入
const queryPlanModelId = computed(() => String(p.value.queryPlanModelId || ""));
const isPlanLookup = computed(() => !!queryPlanId.value);
const searchDebounce = computed(() => Number(p.value.searchDebounce ?? 300));
const minSearchChars = computed(() => Number(p.value.minSearchChars ?? 1));
const dialogTitle = computed(() => p.value.dialogTitle || props.schema.label || "选择");
const showFooterButtons = computed(() => p.value.showFooterButtons !== false);
const confirmText = computed(() => p.value.confirmText || "确认");
const dialogValueCode = computed(() => p.value.dialogValueCode || "");
const isDisabled = computed(() => p.value.disabled === true || formDisabled.value);
/** 权限只读：不灰化，但弹层与清除均不可用 */
const permReadonly = computed(() => isPermReadonly(p.value, formDisabled.value));
const isInteractionBlocked = computed(() => isDisabled.value || permReadonly.value);
const hasChildren = computed(() => !!props.schema.children?.length);

const showPanel = ref(false);
const showDialog = ref(false);
const keyword = ref("");
const searched = ref(false);
const searchLoading = ref(false);
const searchResults = ref<any[]>([]);
/** 方案选择器单页条数：LOOKUP 分页取数，不再全量拉取 */
const LOOKUP_PAGE_SIZE = 20;
/** 已加载到第几页（0=尚未查询） */
const lookupPageNum = ref(0);
/** 是否还有下一页 */
const lookupHasMore = ref(false);
/** 加载下一页中的独立状态：不能复用 searchLoading，否则会把已加载列表整块替换成 loading 占位 */
const loadingMore = ref(false);
/** 最近一次查询的关键字：加载更多时复用，避免分页关键词漂移 */
const lookupKeyword = ref("");
/** 已选值 → 标签缓存（历史值补搜一次后长期有效） */
const labelCache = ref<Record<string, string>>({});
/** 多选时的待确认选择 */
const pendingValues = ref<any[]>([]);

const componentAPI = computed(() => {
  const ps = pageSchema?.value;
  if (!ps) return {} as any;
  const mergedFormData = { ...(formData || {}), ...dialogFormData };
  return createComponentAPI(ps, mergedFormData, runtimeStates, setField, () => currentDevice.value);
});

const selectedValues = computed<any[]>(() => {
  const v = props.modelValue;
  if (Array.isArray(v)) return v.filter(item => item !== undefined && item !== null && item !== "");
  return v === undefined || v === null || v === "" ? [] : [v];
});

const displayText = computed(() => selectedValues.value.map(value => labelCache.value[String(value)] ?? String(value)).join("、"));

const canClear = computed(() => !isInteractionBlocked.value && selectedValues.value.length > 0);

/* ============================================================
 * 远程搜索
 * ========================================================== */
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

function onKeywordChange(value: string) {
  searched.value = false;
  if (debounceTimer) clearTimeout(debounceTimer);
  const query = (value || "").trim();
  if (!query || query.length < minSearchChars.value) {
    searchResults.value = [];
    lookupPageNum.value = 0;
    lookupHasMore.value = false;
    return;
  }
  debounceTimer = setTimeout(() => doSearch(query), searchDebounce.value);
}

/** 执行搜索接口并返回列表（失败返回空数组） */
async function fetchList(query: string): Promise<any[]> {
  const apiDef: ApiDefinition | undefined = (pageSchema?.value?.apis || []).find(api => api.id === searchApiId.value);
  if (!apiDef) return [];
  const res = await executeApi(apiDef, {
    formData: formData || {},
    api: componentAPI.value,
    http,
    globalApiCacheDuration: pageSchema?.value?.globalApiCacheDuration,
    params: { keyword: query }
  });
  let listData: any = res;
  const dataField = searchDataField.value?.trim();
  if (dataField) {
    for (const path of dataField.split(".")) listData = listData?.[path];
  } else {
    listData = (res as any)?.data ?? res;
  }
  return Array.isArray(listData) ? listData : [];
}

async function doSearch(query: string) {
  // 配置了查询方案：改走 /bizData/lookup（关键字必填、分页取数）
  if (isPlanLookup.value) {
    await searchByPlan(query, 1);
    return;
  }
  searchLoading.value = true;
  props.eventHandlers?.search?.(query);
  try {
    searchResults.value = await fetchList(query);
    cacheLabels(searchResults.value);
    searched.value = true;
  } catch {
    searchResults.value = [];
    searched.value = true;
  } finally {
    searchLoading.value = false;
  }
}

/**
 * 查询方案选择器取数
 *
 * @param query 搜索关键字
 * @param pageNum 页码（从 1 开始）
 */
async function searchByPlan(query: string, pageNum: number) {
  const firstPage = pageNum === 1;
  if (firstPage) searchLoading.value = true;
  else loadingMore.value = true;
  lookupKeyword.value = query;
  props.eventHandlers?.search?.(query);
  try {
    const { data } = await bizDataApi().lookup({
      // 方案自身已绑定模型；快照缺失时省略，由后端按方案归属模型解析
      modelId: queryPlanModelId.value || undefined,
      planId: queryPlanId.value,
      keyword: query,
      pageNum,
      pageSize: LOOKUP_PAGE_SIZE
    });
    const items = (data?.data ?? []).map(toLookupOption);
    searchResults.value = firstPage ? items : [...searchResults.value, ...items];
    lookupPageNum.value = pageNum;
    lookupHasMore.value = resolveLookupHasMore(
      data?.totalMode,
      data?.total,
      searchResults.value.length,
      items.length,
      LOOKUP_PAGE_SIZE
    );
    cacheLabels(items);
    searched.value = true;
  } catch {
    // 失败提示由全局拦截器统一弹出，这里只回落空列表避免残留上一次结果
    searchResults.value = [];
    lookupHasMore.value = false;
    searched.value = true;
  } finally {
    searchLoading.value = false;
    loadingMore.value = false;
  }
}

/**
 * 方案返回的 {label,value} 归一为当前 valueField/labelField 键名，
 * 使模板与既有搜索接口结果共用同一套 option 渲染与标签缓存逻辑
 *
 * @param item 方案返回的选项行
 * @returns 以配置的取值/显示字段为键的选项对象
 */
function toLookupOption(item: BizDataLookupItem) {
  return { [valueField.value]: item?.value, [labelField.value]: item?.label };
}

/** 加载下一页（关键字沿用最近一次查询，保证分页条件一致） */
function loadMoreLookup() {
  if (loadingMore.value || searchLoading.value || !lookupHasMore.value || !lookupKeyword.value) return;
  searchByPlan(lookupKeyword.value, lookupPageNum.value + 1);
}

/** 搜索命中的项写入标签缓存 */
function cacheLabels(items: any[]) {
  const next = { ...labelCache.value };
  for (const item of items) {
    const value = item?.[valueField.value];
    if (value === undefined || value === null) continue;
    next[String(value)] = String(item[labelField.value] ?? value);
  }
  labelCache.value = next;
}

/** 历史值补标签：用值本身回搜一次匹配 valueField，仍无则保持原样展示 */
async function hydrateLabels() {
  const unknown = selectedValues.value.filter(value => !labelCache.value[String(value)]);
  if (!unknown.length || !searchApiId.value) return;
  for (const value of unknown) {
    try {
      const items = await fetchList(String(value));
      const matched = items.find(item => String(item?.[valueField.value]) === String(value));
      if (matched) {
        cacheLabels([matched]);
        continue;
      }
      cacheLabels(items);
    } catch {
      // 补标签失败不影响展示（回退显示原值）
    }
  }
}

watch(selectedValues, () => hydrateLabels(), { immediate: true, deep: true });

/* ============================================================
 * 选择与取值
 * ========================================================== */
function openPanel() {
  if (isDesign.value || isInteractionBlocked.value) return;
  props.eventHandlers?.["dialogOpen"]?.();
  if (hasChildren.value) {
    showDialog.value = true;
    return;
  }
  keyword.value = "";
  searched.value = false;
  searchResults.value = [];
  lookupPageNum.value = 0;
  lookupHasMore.value = false;
  pendingValues.value = [...selectedValues.value];
  showPanel.value = true;
  props.eventHandlers?.["visible-change"]?.(true);
}

function isPicked(value: any) {
  return pendingValues.value.some(item => String(item) === String(value));
}

function pickItem(item: any) {
  const value = item?.[valueField.value];
  if (value === undefined || value === null) return;
  cacheLabels([item]);
  if (!multiple.value) {
    applyValue(value);
    showPanel.value = false;
    props.eventHandlers?.["visible-change"]?.(false);
    return;
  }
  const index = pendingValues.value.findIndex(existing => String(existing) === String(value));
  if (index >= 0) pendingValues.value.splice(index, 1);
  else pendingValues.value.push(value);
}

function confirmSelection() {
  applyValue(multiple.value ? [...pendingValues.value] : (pendingValues.value[0] ?? ""));
  showPanel.value = false;
  props.eventHandlers?.["visible-change"]?.(false);
}

function closePanel() {
  showPanel.value = false;
  props.eventHandlers?.["visible-change"]?.(false);
}

/**
 * 设置值并抛出事件：
 * - 传值则直接写值；
 * - 不传（对话框模式确认按钮）则执行 dialogValueCode 取值。
 */
function confirm(value?: any) {
  let result = value;
  if (result === undefined && dialogValueCode.value) {
    const token = activateExecution();
    try {
      const fn = new Function("api", dialogValueCode.value.trim());
      result = fn(componentAPI.value);
    } catch (err) {
      console.error("[RemoteSelect] 对话框取值代码执行失败:", err);
      result = undefined;
    } finally {
      deactivateExecution(token);
    }
  }
  if (result !== undefined) {
    applyValue(result);
    props.eventHandlers?.dialogConfirm?.(result);
  }
  showDialog.value = false;
}

function closeDialog() {
  showDialog.value = false;
}

function applyValue(value: any) {
  emit("update:modelValue", value);
  if (setField && props.schema.field) setField(props.schema.field, value);
  props.eventHandlers?.change?.(value);
}

function onClear() {
  applyValue(multiple.value ? [] : "");
  searchResults.value = [];
  lookupPageNum.value = 0;
  lookupHasMore.value = false;
  pendingValues.value = [];
}

/** 获取当前值（供 api.callMethod 调用） */
function getValue() {
  return props.modelValue;
}

defineExpose({ getValue, confirm });
</script>

<style scoped>
.field-clear-icon {
  color: var(--van-gray-5, #c8c9cc);
  font-size: 16px;
}

.remote-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.remote-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.remote-loading {
  display: flex;
  justify-content: center;
  padding: 24px 0;
}

/* 查询方案分页：列表底部「加载更多」 */
.remote-load-more {
  padding: 8px 12px 16px;
}

.remote-dialog {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.remote-dialog-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 0;
}
</style>
