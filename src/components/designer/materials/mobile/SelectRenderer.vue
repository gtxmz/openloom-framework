<template>
  <van-field
    v-bind="requiredAttrs"
    :label="schema.label"
    :name="schema.field"
    :model-value="displayText"
    :placeholder="schema.props?.placeholder ?? '请选择'"
    readonly
    is-link
    :disabled="schema.props?.disabled || formDisabled"
    :class="{ 'openloom-perm-readonly': permReadonly }"
    :style="rootStyle"
    @click="openPicker"
  >
    <!-- 移动端 Field readonly 时不显示原生清除按钮，用 right-icon 插槽自定义清除 -->
    <template v-if="canClear" #right-icon>
      <van-icon name="clear" class="field-clear-icon" @click.stop="onClear" />
    </template>
  </van-field>
  <van-popup
    v-model:show="showPicker"
    position="bottom"
    round
    :z-index="VANT_Z_INDEX"
    :teleport="resolveVantTeleportTarget()"
  >
    <!-- 查询方案分页：关键字远程搜索 + 逐页加载，不用滚轮列 -->
    <div v-if="isPlanPaged" class="plan-select-panel">
      <van-nav-bar
        :title="schema.props?.title || schema.label || '请选择'"
        left-text="取消"
        @click-left="showPicker = false"
      />
      <van-search v-model="planKeyword" placeholder="输入关键字搜索" @update:model-value="onPlanSearch" />
      <div class="plan-select-list">
        <van-loading v-if="planLoading" class="plan-select-loading" />
        <template v-else>
          <van-empty v-if="!planRows.length" description="输入关键字搜索" />
          <van-cell
            v-for="row in planRows"
            :key="String(row.value)"
            :title="row.label"
            clickable
            @click="pickPlanRow(row)"
          >
            <template v-if="isPicked(row.value)" #value>
              <van-icon name="success" class="plan-select-checked" />
            </template>
          </van-cell>
          <div v-if="planHasMore" class="plan-select-load-more">
            <van-button size="small" plain block :loading="planLoading" @click="loadMorePlan">加载更多</van-button>
          </div>
        </template>
      </div>
    </div>
    <!-- 数据字典统一按平面选项展示（树形字典平铺全部项） -->
    <van-picker
      v-else
      :columns="columns"
      :title="schema.props?.title || schema.label || '请选择'"
      :confirm-button-text="schema.props?.confirmButtonText || '确认'"
      :cancel-button-text="schema.props?.cancelButtonText || '取消'"
      :toolbar-position="schema.props?.toolbarPosition || 'top'"
      :visible-option-num="schema.props?.visibleOptionNum || 6"
      :option-height="schema.props?.optionHeight || 44"
      @confirm="onConfirm"
      @cancel="showPicker = false"
    />
  </van-popup>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref } from "vue";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { isPermReadonly } from "./permReadonly";
import { VANT_Z_INDEX, resolveVantTeleportTarget } from "./vantLayer";
import { buildRequiredAttrs } from "./fieldRules";
import { useOptionsApi } from "../useOptionsApi";
import { dictLabel } from "@/components/ConditionGroupEditor/dictOptions";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// disable interaction in design mode (canvas shows style only, click selects component)
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

const emit = defineEmits(["update:modelValue"]);
const showPicker = ref(false);
const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);
/** 权限只读：弹层不可打开（van-field 的 readonly 仅阻断原生输入） */
const permReadonly = computed(() => isPermReadonly(props.schema.props, formDisabled.value));

/** 必填星号与行内校验（点击类字段用 onChange，避免失焦即报错） */
const requiredAttrs = computed(() => buildRequiredAttrs(props.schema, { rules: true, trigger: "onChange" }));

/** 选项数据：静态 / 接口 / 数据字典（平面）/ 查询方案 */
const {
  options,
  planRows,
  planLoading,
  planHasMore,
  planMeta,
  searchPlan,
  loadMorePlan
} = useOptionsApi(() => props.schema, "Select", "options", false, "FLAT", () => props.modelValue);

/** 选项来自查询方案 */
const isPlan = computed(() => props.schema.props?.optionsDataSource === "queryPlan");
/** 平面方案 + 关键字分页：弹层内搜索 + 加载更多 */
const isPlanPaged = computed(() => isPlan.value && planMeta.value.loadMode === "PAGED");

const planKeyword = ref("");
let planSearchTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * 打开弹层：分页方案重置为「待输入关键字」状态
 */
function openPicker() {
  if (isDesign.value || formDisabled.value || props.schema.props?.disabled || permReadonly.value) return;
  planKeyword.value = "";
  if (isPlanPaged.value) searchPlan("");
  showPicker.value = true;
}

function onPlanSearch(value: string) {
  if (planSearchTimer) clearTimeout(planSearchTimer);
  planSearchTimer = setTimeout(() => searchPlan(String(value ?? "").trim()), 300);
}

onBeforeUnmount(() => {
  if (planSearchTimer) clearTimeout(planSearchTimer);
});

function isPicked(value: any) {
  const v = props.modelValue;
  return v !== undefined && v !== null && v !== "" && String(v) === String(value);
}

function pickPlanRow(row: BizDataLookupItem) {
  emit("update:modelValue", row.value);
  props.eventHandlers?.change?.(row.value);
  showPicker.value = false;
}

/** picker 无禁用能力：停用项（含历史值补项）不进候选，展示由 dictLabel 兜底 */
const columns = computed(() =>
  options.value.filter((o: any) => !o.disabled).map((o: any) => ({ text: o.label, value: o.value }))
);

const displayText = computed(() => {
  const p = props.schema.props || {};
  const v = props.modelValue;
  if (p.optionsDataSource === "dict") {
    if (v === undefined || v === null || v === "") return "";
    // 字典字段显示字典项名称：未命中缓存时发起加载，reactive 缓存驱动重渲染自动翻译
    return dictLabel(p.dictId, v) ?? String(v);
  }
  const opt = options.value.find((o: any) => o.value === v);
  return opt?.label || "";
});

// ============================================================
// 导出方法（供 api.callMethod 调用）
// ============================================================
/** 获取当前选中项的显示文本 */
function selectedLabel() {
  return displayText.value;
}

defineExpose({ selectedLabel });

/** 可清空：开启 clearable 且当前有值时显示清除按钮 */
const canClear = computed(() => {
  if (!props.schema.props?.clearable) return false;
  const v = props.modelValue;
  return v !== undefined && v !== null && v !== "";
});

function onClear() {
  emit("update:modelValue", "");
  props.eventHandlers?.clear?.();
}

function onConfirm({ selectedValues }: any) {
  emit("update:modelValue", selectedValues[0]);
  showPicker.value = false;
}
</script>

<style scoped>
.field-clear-icon {
  color: var(--van-gray-5, #c8c9cc);
  font-size: 16px;
  cursor: pointer;
}

/* 查询方案分页：搜索 + 列表 + 加载更多 */
.plan-select-panel {
  display: flex;
  flex-direction: column;
  height: 60vh;
}

.plan-select-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.plan-select-loading {
  display: flex;
  justify-content: center;
  padding: 24px 0;
}

.plan-select-load-more {
  padding: 8px 12px 16px;
}

.plan-select-checked {
  color: var(--van-primary-color, #1989fa);
}
</style>
