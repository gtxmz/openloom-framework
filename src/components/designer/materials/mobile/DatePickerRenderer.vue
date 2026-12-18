<template>
  <van-field v-bind="requiredAttrs"
    :label="schema.label"
    :name="schema.field"
    :model-value="modelValue"
    :placeholder="schema.props?.placeholder ?? '请选择日期'"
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
    v-model:show="showPicker"
    position="bottom"
    round
    :z-index="VANT_Z_INDEX"
    :teleport="resolveVantTeleportTarget()"
  >
    <van-date-picker
      :title="schema.props?.title || schema.label || '请选择日期'"
      :confirm-button-text="schema.props?.confirmButtonText || '确认'"
      :cancel-button-text="schema.props?.cancelButtonText || '取消'"
      :columns-type="columnsType"
      :visible-option-num="schema.props?.visibleOptionNum || 6"
      @confirm="onConfirm"
      @cancel="showPicker = false"
    />
  </van-popup>
</template>

<script setup lang="ts">
import { ref, computed, inject } from "vue";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { VANT_Z_INDEX, resolveVantTeleportTarget } from "./vantLayer";
import { isPermReadonly } from "./permReadonly";
import { buildRequiredAttrs } from "./fieldRules";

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

// 设计器配置值 → Vant columns-type 列数组
const COLUMN_TYPE_MAP: Record<string, string[]> = {
  "year-month-day": ["year", "month", "day"],
  "year-month": ["year", "month"],
  "year-month-day-hour-minute": ["year", "month", "day", "hour", "minute"],
  full: ["year", "month", "day", "hour", "minute", "second"]
};

const columnsType = computed(() => {
  const t = props.schema.props?.columnsType;
  return (t && COLUMN_TYPE_MAP[t]) || ["year", "month", "day"];
});

function onConfirm({ selectedValues }: any) {
  // 输出格式与列数联动：年月日 → 2026-07-17；年月日时分 → 2026-07-17 12:30；含秒 → 2026-07-17 12:30:45
  const values = (selectedValues || []).map(String);
  let out: string;
  if (values.length >= 6) {
    out = `${values.slice(0, 3).join("-")} ${values.slice(3, 5).join(":")}:${values[5]}`;
  } else if (values.length >= 5) {
    out = `${values.slice(0, 3).join("-")} ${values.slice(3).join(":")}`;
  } else {
    out = values.join("-");
  }
  emit("update:modelValue", out);
  showPicker.value = false;
}

/** 可清空：开启 clearable 且当前有值时显示清除按钮 */
const canClear = computed(() => {
  if (!props.schema.props?.clearable) return false;
  const v = props.modelValue;
  return v !== undefined && v !== null && v !== "";
});

function onClear() {
  emit("update:modelValue", null);
  props.eventHandlers?.clear?.();
}
</script>

<style scoped>
.field-clear-icon {
  color: var(--van-gray-5, #c8c9cc);
  font-size: 16px;
  cursor: pointer;
}
</style>
