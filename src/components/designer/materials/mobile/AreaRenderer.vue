<template>
  <van-field
    :label="schema.label"
    :name="schema.field"
    :model-value="displayText"
    :placeholder="schema.props?.placeholder ?? '请选择省市区'"
    readonly
    is-link
    :disabled="isDisabled"
    :class="{ 'openloom-perm-readonly': permReadonly }"
    :style="rootStyle"
    @click="openPicker"
  />
  <van-popup
    v-model:show="show"
    position="bottom"
    round
    :z-index="VANT_Z_INDEX"
    :teleport="resolveVantTeleportTarget()"
  >
    <van-area
      :area-list="areaList"
      :columns-num="columnsNum"
      :model-value="pickerValue"
      :title="schema.props?.title || schema.label || '省市区选择'"
      :cancel-button-text="schema.props?.cancelButtonText || '取消'"
      :confirm-button-text="schema.props?.confirmButtonText || '确认'"
      :visible-option-num="schema.props?.visibleOptionNum || undefined"
      @confirm="onConfirm"
      @cancel="show = false"
    />
  </van-popup>
</template>

<script setup lang="ts">
import { ref, computed, inject } from "vue";
import { areaList } from "@vant/area-data";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { isPermReadonly } from "./permReadonly";
import { buildRequiredAttrs } from "./fieldRules";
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

const show = ref(false);
const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);
const isDisabled = computed(() => !!props.schema.props?.disabled || formDisabled.value);
/** 权限只读：弹层不可打开（van-field 的 readonly 仅阻断原生输入） */
const permReadonly = computed(() => isPermReadonly(props.schema.props, formDisabled.value));

const columnsNum = computed(() => Number(props.schema.props?.columnsNum ?? 3) || 3);

/** 组件值为选中地区的行政编码数组（如 ["110000","110100","110105"]） */
const codeValues = computed<string[]>(() => {
  const val = props.modelValue;
  if (!val) return [];
  return Array.isArray(val) ? val.filter(Boolean).map(String) : [String(val)];
});

/** van-area 的 model-value 为最末级编码 */
const pickerValue = computed(() => codeValues.value[codeValues.value.length - 1] || undefined);

/** 编码 → 名称查询（省/市/区三级表） */
function findName(code: string): string {
  const tables = [areaList.province_list, areaList.city_list, areaList.county_list] as Record<string, string>[];
  for (const table of tables) {
    if (table[code]) return table[code];
  }
  return code;
}

/** 展示文案：选中地区名称以空格分隔 */
const displayText = computed(() => codeValues.value.map(findName).join(" "));

function openPicker() {
  if (isDesign.value || isDisabled.value || permReadonly.value) return;
  show.value = true;
}

function onConfirm({ selectedValues, selectedOptions }: any) {
  const values = (selectedValues || []).filter(Boolean);
  emit("update:modelValue", values);
  props.eventHandlers?.change?.(values, (selectedOptions || []).map((o: any) => o?.text).join(" "));
  show.value = false;
}
</script>
