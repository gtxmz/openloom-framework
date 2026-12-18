<template>
  <!-- 设计模式：与预览一致的外观 + 对话框内容区域 -->
  <template v-if="isDesign">
    <el-form-item v-if="schema.input" :label-width="formLabelWidth" :prop="schema.field" :style="style">
      <template #label>
        <FormItemLabelRenderer
          :label-children="labelChildren"
          :has-label-children="hasLabelChildren"
          :label="formLabel"
          :form-size="formSize"
          :required="required"
          :mode="mode"
          :style="style"
          :show-label="showLabel"
          @update:label-children="onLabelChildrenUpdate"
        />
      </template>
      <div class="remote-select-wrapper is-design">
        <el-select :placeholder="placeholder" disabled>
          <template #prefix>
            <el-icon class="design-search-icon"><Search /></el-icon>
          </template>
        </el-select>
      </div>
    </el-form-item>
    <div v-else class="remote-select-wrapper is-design" :style="style">
      <el-select :placeholder="placeholder" disabled>
        <template #prefix>
          <el-icon class="design-search-icon"><Search /></el-icon>
        </template>
      </el-select>
    </div>
    <!-- 对话框内容区域（设计模式下展示，便于编辑子组件） -->
    <div v-if="!canvasCollapsed" class="remote-select-design-dialog">
      <span class="design-section-label">对话框内容区 (children)</span>
      <template v-if="schema.children && schema.children.length">
        <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" mode="design" />
      </template>
      <div v-else class="design-empty">拖拽组件到此区域</div>
    </div>
    <div v-else class="remote-select-collapsed-hint">对话框内容已收起（{{ schema.children?.length || 0 }} 个组件）</div>
  </template>

  <!-- 预览/渲染模式 -->
  <template v-else>
    <el-form-item
      v-if="schema.input"
      :label-width="formLabelWidth"
      :prop="schema.field"
      :required="formRequired"
      :rules="formRules"
      :style="style"
    >
      <template #label>
        <FormItemLabelRenderer
          :label-children="labelChildren"
          :has-label-children="hasLabelChildren"
          :label="formLabel"
          :form-size="formSize"
          :required="required"
          :mode="mode"
          :style="style"
          :show-label="showLabel"
          @update:label-children="onLabelChildrenUpdate"
        />
      </template>
      <div class="remote-select-wrapper">
        <el-select
          ref="selectRef"
          v-model="innerValue"
          filterable
          remote
          clearable
          :remote-method="handleRemoteSearch"
          :multiple="multiple"
          :placeholder="placeholder"
          :disabled="disabled || readonly"
          :loading="searchLoading"
          collapse-tags
          collapse-tags-tooltip
          :max-collapse-tags="3"
          @change="onSelectChange"
          @clear="onClear"
        >
          <template #prefix>
            <el-button link size="small" class="search-btn" @click.stop="openDialog">
              <el-icon><Search /></el-icon>
            </el-button>
          </template>
          <el-option v-for="item in searchResults" :key="item[valueField]" :label="item[labelField]" :value="item[valueField]" />
          <!-- 查询方案分页：下拉底部提供「加载更多」，避免一次性全量拉取 -->
          <template v-if="isPlanLookup" #footer>
            <div class="remote-select-footer">
              <el-button link type="primary" size="small" :loading="searchLoading" :disabled="!lookupHasMore" @click="loadMoreLookup">
                {{ lookupHasMore ? "加载更多" : "已加载全部" }}
              </el-button>
            </div>
          </template>
        </el-select>
      </div>
    </el-form-item>

    <div v-else class="remote-select-wrapper" :style="style">
      <el-select
        ref="selectRef"
        v-model="innerValue"
        filterable
        remote
        clearable
        :remote-method="handleRemoteSearch"
        :multiple="multiple"
        :placeholder="placeholder"
        :disabled="disabled || readonly"
        :loading="searchLoading"
        collapse-tags
        collapse-tags-tooltip
        :max-collapse-tags="3"
        @change="onSelectChange"
        @clear="onClear"
      >
        <template #prefix>
          <el-button link size="small" class="search-btn" @click.stop="openDialog">
            <el-icon><Search /></el-icon>
          </el-button>
        </template>
        <el-option v-for="item in searchResults" :key="item[valueField]" :label="item[labelField]" :value="item[valueField]" />
        <!-- 查询方案分页：下拉底部提供「加载更多」，避免一次性全量拉取 -->
        <template v-if="isPlanLookup" #footer>
          <div class="remote-select-footer">
            <el-button link type="primary" size="small" :loading="searchLoading" :disabled="!lookupHasMore" @click="loadMoreLookup">
              {{ lookupHasMore ? "加载更多" : "已加载全部" }}
            </el-button>
          </div>
        </template>
      </el-select>
    </div>

    <!-- 选择对话框 -->
    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      :width="dialogWidth"
      append-to-body
      destroy-on-close
      draggable
      align-center
      @open="onDialogOpen"
    >
      <div class="remote-select-dialog-body">
        <template v-if="schema.children && schema.children.length">
          <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" :mode="mode" />
        </template>
        <div v-else class="dialog-body-empty">暂无内容，请在设计器中拖入组件</div>
      </div>
      <template v-if="showFooterButtons" #footer>
        <el-button @click="dialogVisible = false">{{ cancelText }}</el-button>
        <el-button type="primary" @click="confirm()">{{ confirmText }}</el-button>
      </template>
    </el-dialog>
  </template>
</template>

<script setup lang="ts">
import { ref, reactive, computed, inject, provide, watch, defineAsyncComponent, type Ref } from "vue";
import { Search } from "@element-plus/icons-vue";
import type { ComponentSchema, PageSchema, ApiDefinition } from "../../types";
import { useFormItem } from "../useFormItem";
import FormItemLabelRenderer from "../FormItemLabelRenderer.vue";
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

// ============================================================
// 注入上下文
// ============================================================
const pageSchema = inject<Ref<PageSchema>>("designerPageSchema", undefined!);
const formData = inject<Record<string, any>>("designerFormData", undefined!);
const setField = inject<(field: string, value: any) => void>("designerSetField", undefined!);
const runtimeStates = inject(RUNTIME_STATES_KEY, null);
// 当前渲染设备（mobile 时 api.message/dialog/notify 使用 Vant）
const currentDevice = useCurrentDevice();

// ============================================================
// 对话框隔离 formData：子组件的值不写入页面 formData，仅作为选择目标的临时数据
// ============================================================
const dialogFormData = reactive<Record<string, any>>({});
provide("designerFormData", dialogFormData);
provide("designerSetField", (field: string, value: any) => {
  dialogFormData[field] = value;
});

// ============================================================
// 表单项通用逻辑
// ============================================================
const {
  formLabel,
  formLabelWidth,
  formSize,
  required,
  formRequired,
  formRules,
  componentProps,
  labelChildren,
  hasLabelChildren,
  onLabelChildrenUpdate,
  showLabel
} = useFormItem(() => props.schema);

const p = computed(() => componentProps.value);
const isDesign = computed(() => props.mode === "design");

// ============================================================
// 属性计算
// ============================================================
const placeholder = computed(() => p.value.placeholder ?? "请输入关键字搜索");
const canvasCollapsed = computed(() => p.value.canvasCollapsed ?? false);
const disabled = computed(() => p.value.disabled ?? false);
const readonly = computed(() => p.value.readonly ?? false);
const multiple = computed(() => p.value.multiple ?? false);
const valueField = computed(() => p.value.valueField ?? "id");
const labelField = computed(() => p.value.labelField ?? "name");
const searchApiId = computed(() => p.value.searchApiId ?? "");
const searchDataField = computed(() => p.value.searchDataField ?? "");
// 查询方案ID：有值时改走 /bizData/lookup（关键字远程搜索 + 分页），留空完全沿用搜索接口配置
const queryPlanId = computed(() => String(p.value.queryPlanId ?? ""));
// 方案归属模型ID快照：lookup 需要回传模型，由属性面板选择方案时一并写入
const queryPlanModelId = computed(() => String(p.value.queryPlanModelId ?? ""));
const isPlanLookup = computed(() => !!queryPlanId.value);
const searchDebounce = computed(() => p.value.searchDebounce ?? 300);
const minSearchChars = computed(() => p.value.minSearchChars ?? 1);
const dialogTitle = computed(() => p.value.dialogTitle ?? "选择");
const dialogWidth = computed(() => p.value.dialogWidth ?? "50%");
const showFooterButtons = computed(() => p.value.showFooterButtons !== false);
const confirmText = computed(() => p.value.confirmText ?? "确认");
const cancelText = computed(() => p.value.cancelText ?? "取消");
const dialogValueCode = computed(() => p.value.dialogValueCode ?? "");

// ============================================================
// 内部状态
// ============================================================
const selectRef = ref();
const innerValue = ref<any>(multiple.value ? [] : "");
const searchResults = ref<any[]>([]);
const searchLoading = ref(false);
const dialogVisible = ref(false);

/** 方案选择器单页条数：LOOKUP 走服务端/内存分页，历史接口的全量拉取口径不再适用 */
const LOOKUP_PAGE_SIZE = 20;
/** 已加载到第几页（0=尚未查询） */
const lookupPageNum = ref(0);
/** 是否还有下一页 */
const lookupHasMore = ref(false);
/** 最近一次查询的关键字：加载更多时复用，避免分页关键词漂移 */
const lookupKeyword = ref("");

let debounceTimer: ReturnType<typeof setTimeout> | null = null;

// 同步外部 modelValue → 内部值
watch(
  () => props.modelValue,
  val => {
    if (val !== innerValue.value) {
      innerValue.value = val ?? (multiple.value ? [] : "");
    }
  },
  { immediate: true }
);

// ============================================================
// 组件 API（供 dialogValueCode 使用）
// 使用合并视图：页面 formData + 对话框临时数据（对话框优先），
// 确保 api.getValue 能读取对话框内子组件的值
// ============================================================
const componentAPI = computed(() => {
  const ps = pageSchema?.value;
  if (!ps) return {} as any;
  const mergedFormData = { ...(formData || {}), ...dialogFormData };
  return createComponentAPI(ps, mergedFormData, runtimeStates, setField, () => currentDevice.value);
});

// ============================================================
// 远程搜索
// ============================================================
function handleRemoteSearch(keyword: string) {
  if (debounceTimer) clearTimeout(debounceTimer);
  if (!keyword || keyword.length < minSearchChars.value) {
    searchResults.value = [];
    lookupPageNum.value = 0;
    lookupHasMore.value = false;
    return;
  }
  debounceTimer = setTimeout(() => {
    doSearch(keyword);
  }, searchDebounce.value);
}

async function doSearch(keyword: string) {
  // 配置了查询方案：改走 /bizData/lookup（必须有关键字才查询，分页取数）
  if (isPlanLookup.value) {
    await searchByPlan(keyword.trim(), 1);
    return;
  }
  const apiId = searchApiId.value;
  if (!apiId) return;

  const apis = pageSchema?.value?.apis || [];
  const apiDef = apis.find((a: ApiDefinition) => a.id === apiId);
  if (!apiDef) return;

  searchLoading.value = true;
  props.eventHandlers?.["search"]?.(keyword);
  try {
    const realFormData = formData || {};
    const res = await executeApi(apiDef, {
      formData: realFormData,
      api: componentAPI.value,
      http,
      globalApiCacheDuration: pageSchema?.value?.globalApiCacheDuration,
      params: { keyword }
    });

    // 提取数据列表
    let listData = res;
    const dataField = searchDataField.value?.trim();
    if (dataField) {
      const paths = dataField.split(".");
      for (const path of paths) {
        listData = listData?.[path];
      }
    } else {
      // 默认尝试取 data 字段
      listData = (res as any)?.data ?? res;
    }
    searchResults.value = Array.isArray(listData) ? listData : [];
  } catch (err) {
    console.error("[RemoteSelect] 搜索接口调用失败:", err);
    searchResults.value = [];
  } finally {
    searchLoading.value = false;
  }
}

/**
 * 查询方案选择器取数：关键字必填（空关键字不发起请求）、分页拉取
 *
 * @param keyword 搜索关键字
 * @param pageNum 页码（从 1 开始）
 */
async function searchByPlan(keyword: string, pageNum: number) {
  searchLoading.value = true;
  lookupKeyword.value = keyword;
  props.eventHandlers?.["search"]?.(keyword);
  try {
    const { data } = await bizDataApi().lookup({
      // 方案自身已绑定模型；快照缺失时省略，由后端按方案归属模型解析
      modelId: queryPlanModelId.value || undefined,
      planId: queryPlanId.value,
      keyword,
      pageNum,
      pageSize: LOOKUP_PAGE_SIZE
    });
    const items = (data?.data ?? []).map(toLookupOption);
    searchResults.value = pageNum === 1 ? items : [...searchResults.value, ...items];
    lookupPageNum.value = pageNum;
    lookupHasMore.value = resolveLookupHasMore(
      data?.totalMode,
      data?.total,
      searchResults.value.length,
      items.length,
      LOOKUP_PAGE_SIZE
    );
  } catch (err) {
    // 失败提示由全局拦截器统一弹出，这里只回落空列表避免残留上一次结果
    console.error("[RemoteSelect] 查询方案搜索失败:", err);
    searchResults.value = [];
    lookupHasMore.value = false;
  } finally {
    searchLoading.value = false;
  }
}

/**
 * 方案返回的 {label,value} 归一为当前 valueField/labelField 键名，
 * 使模板与既有搜索接口结果共用同一套 option 渲染/取值逻辑
 *
 * @param item 方案返回的选项行
 * @returns 以配置的取值/显示字段为键的选项对象
 */
function toLookupOption(item: BizDataLookupItem) {
  return { [valueField.value]: item?.value, [labelField.value]: item?.label };
}

/** 加载下一页（关键字沿用最近一次查询，保证分页条件一致） */
function loadMoreLookup() {
  if (searchLoading.value || !lookupHasMore.value || !lookupKeyword.value) return;
  searchByPlan(lookupKeyword.value, lookupPageNum.value + 1);
}

// ============================================================
// 选择变化
// ============================================================
function onSelectChange(val: any) {
  emit("update:modelValue", val);
  if (setField && props.schema.field) {
    setField(props.schema.field, val);
  }
  props.eventHandlers?.["change"]?.(val);
}

function onClear() {
  const val = multiple.value ? [] : "";
  emit("update:modelValue", val);
  if (setField && props.schema.field) {
    setField(props.schema.field, val);
  }
  props.eventHandlers?.["change"]?.(val);
}

// ============================================================
// 对话框操作
// ============================================================
function openDialog() {
  dialogVisible.value = true;
}

function onDialogOpen() {
  props.eventHandlers?.["dialogOpen"]?.();
}

/**
 * 确认选择：
 * - 传入 value 则直接设置
 * - 不传则执行 dialogValueCode 取值
 */
function confirm(value?: any) {
  let result = value;
  if (result === undefined && dialogValueCode.value) {
    const token = activateExecution();
    try {
      const code = dialogValueCode.value.trim();
      // 统一使用函数体模式，用户只需写 return 语句，api 作为参数注入
      const fn = new Function("api", code);
      result = fn(componentAPI.value);
    } catch (err) {
      console.error("[RemoteSelect] 对话框取值代码执行失败:", err);
      result = undefined;
    } finally {
      deactivateExecution(token);
    }
  }
  if (result !== undefined) {
    innerValue.value = result;
    emit("update:modelValue", result);
    if (setField && props.schema.field) {
      setField(props.schema.field, result);
    }
    props.eventHandlers?.["dialogConfirm"]?.(result);
    props.eventHandlers?.["change"]?.(result);
  }
  dialogVisible.value = false;
}

function closeDialog() {
  dialogVisible.value = false;
}

function clearValue() {
  const val = multiple.value ? [] : "";
  innerValue.value = val;
  emit("update:modelValue", val);
  if (setField && props.schema.field) {
    setField(props.schema.field, val);
  }
  searchResults.value = [];
  lookupPageNum.value = 0;
  lookupHasMore.value = false;
}

// ============================================================
// 暴露方法（供 api.callMethod 调用）
// ============================================================
defineExpose({
  open: openDialog,
  close: closeDialog,
  confirm,
  clear: clearValue
});
</script>

<style scoped lang="scss">
:deep(.el-form-item) {
  position: relative;
}

/* 设计模式 */
.remote-select-wrapper.is-design {
  pointer-events: none;

  :deep(.el-select) {
    width: 100%;
  }

  .design-search-icon {
    color: var(--el-text-color-secondary);
  }
}

.remote-select-design-dialog {
  position: relative;
  min-height: 80px;
  padding: 8px 12px;
  border: 1px dashed var(--el-border-color-light);
  border-radius: 4px;
  margin-top: 4px;

  .design-section-label {
    position: absolute;
    top: 4px;
    left: 8px;
    font-size: 11px;
    color: var(--el-text-color-secondary);
    user-select: none;
    pointer-events: none;
  }

  .design-empty {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 60px;
    color: #c0c4cc;
    font-size: 12px;
  }
}

.remote-select-collapsed-hint {
  padding: 4px 10px;
  font-size: 11px;
  color: var(--el-text-color-secondary, #909399);
  background: var(--el-fill-color-lighter, #fafafa);
  border: 1px dashed var(--el-border-color-extra-light, #f2f6fc);
  border-radius: 4px;
  margin-top: 4px;
  text-align: center;
  user-select: none;
}

/* 预览/渲染模式 */
.remote-select-wrapper {
  width: 100%;

  .el-select {
    width: 100%;
  }

  .search-btn {
    margin: 0 !important;
    padding: 0 4px;
  }
}

.remote-select-dialog-body {
  min-height: 100px;

  .dialog-body-empty {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 100px;
    color: #c0c4cc;
    font-size: 13px;
  }
}

/* 查询方案分页：下拉底部「加载更多」 */
.remote-select-footer {
  display: flex;
  justify-content: center;
  padding: 4px 0;

  .el-button {
    font-size: 12px;
  }
}
</style>
