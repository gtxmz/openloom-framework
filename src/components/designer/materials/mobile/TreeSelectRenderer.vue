<template>
  <van-field v-bind="requiredAttrs"
    :label="schema.label"
    :name="schema.field"
    :model-value="displayText"
    :placeholder="schema.props?.placeholder ?? '请选择'"
    readonly
    is-link
    :disabled="isDisabled"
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
    v-if="!isPlanLazy"
    v-model:show="showPicker"
    position="bottom"
    round
    :z-index="VANT_Z_INDEX"
    :teleport="resolveVantTeleportTarget()"
  >
    <van-cascader
      :model-value="modelValue"
      :options="cascaderOptions"
      :title="schema.props?.title || schema.label || '请选择'"
      @finish="onFinish"
      @close="showPicker = false"
    />
  </van-popup>
  <PlanLazyTreePicker
    v-if="isPlanLazy"
    v-model:show="showPicker"
    :title="schema.props?.title || schema.label || '请选择'"
    :model-value="modelValue"
    :rows="planRows"
    :keyword-enabled="planMeta.keywordEnabled"
    :load-children="loadPlanChildren"
    :search="searchPlan"
    @confirm="onPlanPick"
  />
</template>

<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { buildRequiredAttrs } from "./fieldRules";
import { isPermReadonly } from "./permReadonly";
import { useOptionsApi } from "../useOptionsApi";
import PlanLazyTreePicker from "./PlanLazyTreePicker.vue";
import { dictLabel } from "@/components/ConditionGroupEditor/dictOptions";
import { VANT_Z_INDEX, resolveVantTeleportTarget } from "./vantLayer";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

// 设计模式下禁用交互（画布仅展示样式，点击用于选中组件）
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

/** 必填星号与行内校验（点击类字段用 onChange，避免失焦即报错） */
const requiredAttrs = computed(() => buildRequiredAttrs(props.schema, { rules: true, trigger: "onChange" }));

const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);
const isDisabled = computed(() => !!props.schema.props?.disabled || formDisabled.value);
/** 权限只读：弹层不可打开（van-field 的 readonly 仅阻断原生输入） */
const permReadonly = computed(() => isPermReadonly(props.schema.props, formDisabled.value));

const showPicker = ref(false);

function openPicker() {
  if (isDesign.value || isDisabled.value || permReadonly.value) return;
  showPicker.value = true;
}

// 移动端无下拉层，用弹层显隐补齐 PC 端的 visible-change 事件
watch(showPicker, val => props.eventHandlers?.["visible-change"]?.(val));

/** 静态树形数据，兼容 JSON 字符串与数组 */
function parseStaticData(data: any): any[] {
  if (!data) return [];
  if (typeof data === "string") {
    try {
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(data) ? data : [];
}

const {
  options: optionsApiTree,
  planRows,
  planMeta,
  searchPlan,
  loadPlanChildren
} = useOptionsApi(() => props.schema, "TreeSelect", "data", true, "TREE", () => props.modelValue);

/** 选项来自查询方案 */
const isPlan = computed(() => props.schema.props?.optionsDataSource === "queryPlan");
/** 层级方案 + 逐级加载：Vant 级联不支持懒加载，改用下钻弹层 */
const isPlanLazy = computed(() => isPlan.value && planMeta.value.loadMode === "LAZY");

/** 树形数据源：接口 / 数据字典 / 查询方案走 useOptionsApi，静态数据解析配置 */
const treeData = computed(() => {
  const p = props.schema.props || {};
  if (p.optionsDataSource === "api" || p.optionsDataSource === "dict") return optionsApiTree.value;
  if (p.optionsDataSource === "queryPlan") return optionsApiTree.value;
  return parseStaticData(p.data);
});

/** 转 Vant 级联结构（兼容 label/value 与 text/value 两种命名） */
function toVantOptions(list: any[]): any[] {
  return (list || []).map(o => ({
    text: o?.label ?? o?.text ?? "",
    value: o?.value ?? o?.id,
    ...(o?.disabled ? { disabled: true } : {}),
    children: Array.isArray(o?.children) && o.children.length ? toVantOptions(o.children) : undefined
  }));
}

const cascaderOptions = computed(() => toVantOptions(treeData.value));

/** 在树中递归查找指定值的显示文本 */
function findLabel(list: any[], value: any): string | undefined {
  for (const item of list || []) {
    const itemValue = item?.value ?? item?.id;
    if (itemValue === value || String(itemValue) === String(value)) {
      return item?.label ?? item?.text;
    }
    const childLabel = findLabel(item?.children, value);
    if (childLabel !== undefined) return childLabel;
  }
  return undefined;
}

const displayText = computed(() => {
  const p = props.schema.props || {};
  const v = props.modelValue;
  if (v === undefined || v === null || v === "") return "";
  if (p.optionsDataSource === "dict") {
    // 字典字段显示字典项名称：未命中缓存时发起加载，reactive 缓存驱动重渲染自动翻译
    return dictLabel(p.dictId, v) ?? String(v);
  }
  return findLabel(treeData.value, v) ?? String(v);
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

function onFinish({ value }: any) {
  emit("update:modelValue", value);
  showPicker.value = false;
  props.eventHandlers?.change?.(value);
}

/** 逐级加载弹层选中（值即节点值） */
function onPlanPick(value: any) {
  emit("update:modelValue", value);
  props.eventHandlers?.change?.(value);
}
</script>

<style scoped>
.field-clear-icon {
  color: var(--van-gray-5, #c8c9cc);
  font-size: 16px;
  cursor: pointer;
}
</style>
