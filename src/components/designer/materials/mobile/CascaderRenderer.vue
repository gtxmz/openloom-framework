<template>
  <van-field v-bind="requiredAttrs"
    :label="schema.label"
    :name="schema.field"
    :model-value="displayText"
    :placeholder="schema.props?.placeholder ?? '请选择'"
    readonly
    is-link
    :disabled="schema.props?.disabled || formDisabled"
    :class="{ 'openloom-perm-readonly': permReadonly }"
    :style="rootStyle"
    @click="!isDesign && !permReadonly && (showPicker = true)"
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
      :active-color="schema.props?.activeColor || undefined"
      :swipeable="schema.props?.swipeable !== false"
      :closeable="schema.props?.closeable !== false"
      :close-icon="schema.props?.closeIcon || 'cross'"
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
import { computed, inject, ref } from "vue";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { isPermReadonly } from "./permReadonly";
import { buildRequiredAttrs } from "./fieldRules";
import { useOptionsApi } from "../useOptionsApi";
import { VANT_Z_INDEX, resolveVantTeleportTarget } from "./vantLayer";
import PlanLazyTreePicker from "./PlanLazyTreePicker.vue";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// 设计模式下禁用交互（画布仅展示样式，点击用于选中组件）
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

/** 必填星号与行内校验（点击类字段用 onChange，避免失焦即报错） */
const requiredAttrs = computed(() => buildRequiredAttrs(props.schema, { rules: true, trigger: "onChange" }));

const emit = defineEmits(["update:modelValue"]);
const showPicker = ref(false);
const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);
/** 权限只读：弹层不可打开（van-field 的 readonly 仅阻断原生输入） */
const permReadonly = computed(() => isPermReadonly(props.schema.props, formDisabled.value));

/** 将 {value, label, children} 递归转换为 Vant 所需的 {value, text, children} */
function toVantOptions(list: any[]): any[] {
  return (list || []).map(o => ({
    value: o.value,
    text: o.label,
    ...(o.disabled ? { disabled: true } : {}),
    children: o.children?.length ? toVantOptions(o.children) : undefined
  }));
}

const {
  options: cascaderSource,
  planRows,
  planMeta,
  searchPlan,
  loadPlanChildren
} = useOptionsApi(() => props.schema, "Cascader", "options", true, "TREE", () => props.modelValue);

/** 选项来自查询方案 */
const isPlan = computed(() => props.schema.props?.optionsDataSource === "queryPlan");
/** 层级方案 + 逐级加载：Vant 级联不支持懒加载，改用下钻弹层 */
const isPlanLazy = computed(() => isPlan.value && planMeta.value.loadMode === "LAZY");

const cascaderOptions = computed(() => toVantOptions(cascaderSource.value));

/** 递归查找选中值的完整路径文案 */
function findPath(list: any[], value: any, path: string[] = []): string[] | null {
  for (const o of list || []) {
    const next = [...path, o.label];
    if (o.value === value) return next;
    if (o.children?.length) {
      const found = findPath(o.children, value, next);
      if (found) return found;
    }
  }
  return null;
}

const displayText = computed(() => {
  if (props.modelValue === undefined || props.modelValue === null || props.modelValue === "") return "";
  const path = findPath(cascaderSource.value, props.modelValue);
  if (!path) return String(props.modelValue);
  // 展示全路径由 showAllLevels 控制，默认展示全路径
  return props.schema.props?.showAllLevels === false ? path[path.length - 1] : path.join(" / ");
});

function onFinish({ value }: any) {
  emit("update:modelValue", value);
  showPicker.value = false;
}

/** 逐级加载弹层选中（值即节点值） */
function onPlanPick(value: any) {
  emit("update:modelValue", value);
}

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

// ============================================================
// 导出方法（供 api.callMethod 调用）
// ============================================================
/** 获取当前选中项的显示文本 */
function presentText() {
  return displayText.value;
}

defineExpose({ presentText });
</script>

<style scoped>
.field-clear-icon {
  color: var(--van-gray-5, #c8c9cc);
  font-size: 16px;
  cursor: pointer;
}
</style>
