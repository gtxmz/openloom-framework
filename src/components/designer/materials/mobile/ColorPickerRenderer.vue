<template>
  <van-field v-bind="requiredAttrs"
    :label="schema.label"
    :name="schema.field"
    readonly
    is-link
    :model-value="modelValue || ''"
    :placeholder="schema.props?.placeholder ?? '请选择颜色'"
    :disabled="isBlocked"
    :class="{ 'openloom-perm-readonly': permReadonly }"
    :style="rootStyle"
    @click="openPicker"
  >
    <template #left-icon>
      <span class="color-swatch" :style="{ background: swatchColor }" />
    </template>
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
    <div class="color-picker-panel">
      <div class="color-picker-title">{{ schema.props?.title || schema.label || "选择颜色" }}</div>
      <div class="color-picker-row">
        <input v-model="draft" type="color" class="native-color-input" :disabled="isBlocked" />
        <van-field v-model="draft" placeholder="#409EFF" class="color-hex-field" clearable />
      </div>
      <div class="color-picker-swatches">
        <span
          v-for="item in PRESET_COLORS"
          :key="item"
          class="preset-swatch"
          :style="{ background: item }"
          @click="draft = item"
        />
      </div>
      <div class="color-picker-actions">
        <van-button block plain @click="showPicker = false">取消</van-button>
        <van-button block type="primary" @click="confirm">确认</van-button>
      </div>
    </div>
  </van-popup>
</template>

<script setup lang="ts">
/**
 * 移动端取色器渲染器（值形态与 PC 一致：颜色字符串，默认空串）
 */
import { computed, inject, ref } from "vue";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { buildRequiredAttrs } from "./fieldRules";
import { isPermReadonly } from "./permReadonly";
import { VANT_Z_INDEX, resolveVantTeleportTarget } from "./vantLayer";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

const PRESET_COLORS = [
  "#409EFF",
  "#67C23A",
  "#E6A23C",
  "#F56C6C",
  "#909399",
  "#303133",
  "#FFFFFF",
  "#000000"
];

const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

/** 必填星号与行内校验（点击类字段用 onChange，避免失焦即报错） */
const requiredAttrs = computed(() => buildRequiredAttrs(props.schema, { rules: true, trigger: "onChange" }));

const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);
/** 权限只读：取色器只有禁用能力，置 disabled 保证不可打开面板，外观由只读皮肤还原 */
const permReadonly = computed(() => isPermReadonly(props.schema.props, formDisabled.value));
const isBlocked = computed(() => permReadonly.value || props.schema.props?.disabled === true || formDisabled.value);

const showPicker = ref(false);
const draft = ref("");

const swatchColor = computed(() => (props.modelValue ? String(props.modelValue) : "transparent"));

const canClear = computed(() => {
  if (!props.schema.props?.clearable) return false;
  const v = props.modelValue;
  return v !== undefined && v !== null && v !== "";
});

function openPicker() {
  if (isDesign.value || isBlocked.value) return;
  draft.value = props.modelValue ? String(props.modelValue) : "#409EFF";
  showPicker.value = true;
}

function onClear() {
  emit("update:modelValue", "");
  props.eventHandlers?.clear?.();
  props.eventHandlers?.change?.("");
}

function confirm() {
  const value = (draft.value || "").trim();
  emit("update:modelValue", value);
  showPicker.value = false;
  props.eventHandlers?.change?.(value);
}

/** 获取当前颜色值（供 api.callMethod 调用） */
function selectedLabel() {
  return props.modelValue ?? "";
}

defineExpose({ selectedLabel });
</script>

<style scoped>
.color-swatch {
  display: inline-block;
  width: 18px;
  height: 18px;
  margin-right: 6px;
  border: 1px solid var(--van-border-color, #ebedf0);
  border-radius: 4px;
  vertical-align: middle;
}

.field-clear-icon {
  color: var(--van-gray-5, #c8c9cc);
  font-size: 16px;
}

.color-picker-panel {
  padding: 16px;
}

.color-picker-title {
  margin-bottom: 12px;
  font-size: 16px;
  font-weight: 500;
  text-align: center;
  color: var(--van-text-color, #323233);
}

.color-picker-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.native-color-input {
  width: 56px;
  height: 40px;
  padding: 0;
  border: 1px solid var(--van-border-color, #ebedf0);
  border-radius: 6px;
  background: transparent;
}

.color-hex-field {
  flex: 1;
  padding: 0;
}

.color-picker-swatches {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 14px 0 4px;
}

.preset-swatch {
  width: 28px;
  height: 28px;
  border: 1px solid var(--van-border-color, #ebedf0);
  border-radius: 50%;
}

.color-picker-actions {
  display: flex;
  gap: 12px;
  margin-top: 16px;
}
</style>
