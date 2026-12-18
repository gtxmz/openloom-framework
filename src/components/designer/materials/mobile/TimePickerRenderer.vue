<template>
  <van-field v-bind="requiredAttrs"
    :label="schema.label"
    :name="schema.field"
    :model-value="modelValue"
    :placeholder="schema.props?.placeholder ?? '请选择时间'"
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
    <van-time-picker
      :title="schema.props?.title || schema.label || '请选择时间'"
      :confirm-button-text="schema.props?.confirmButtonText || '确认'"
      :cancel-button-text="schema.props?.cancelButtonText || '取消'"
      :columns-type="columnsType"
      :visible-option-num="schema.props?.visibleOptionNum || 6"
      v-bind="rangeProps"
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
  "hour-minute": ["hour", "minute"],
  "hour-minute-second": ["hour", "minute", "second"],
  "minute-second": ["minute", "second"],
  hour: ["hour"]
};

const columnsType = computed(() => {
  const t = props.schema.props?.columnsType;
  return (t && COLUMN_TYPE_MAP[t]) || ["hour", "minute"];
});

/** 解析 "09:00:00" 形式的时间字符串为 {hour, minute, second} */
function parseTime(t: string): { hour: number; minute: number; second: number } | null {
  const m = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/.exec(t || "");
  if (!m) return null;
  return { hour: Number(m[1]), minute: Number(m[2]), second: m[3] ? Number(m[3]) : 0 };
}

/** 可选时间范围：minTime/maxTime 拆分为 Vant 的 min/max Hour/Minute/Second */
const rangeProps = computed(() => {
  const p = props.schema.props || {};
  const min = parseTime(p.minTime);
  const max = parseTime(p.maxTime);
  return {
    minHour: min?.hour,
    minMinute: min?.minute,
    minSecond: min?.second,
    maxHour: max?.hour,
    maxMinute: max?.minute,
    maxSecond: max?.second
  };
});

function onConfirm({ selectedValues }: any) {
  // 输出格式与列数联动：时分 → 12:30；时分秒 → 12:30:45；分秒 → 30:45；时 → 12
  emit("update:modelValue", (selectedValues || []).map(String).join(":"));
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
