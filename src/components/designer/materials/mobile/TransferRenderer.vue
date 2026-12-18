<template>
  <van-field v-bind="requiredAttrs"
    :label="schema.label"
    :name="schema.field"
    readonly
    is-link
    :model-value="displayText"
    :placeholder="placeholder"
    :disabled="isBlocked"
    :class="{ 'openloom-perm-readonly': permReadonly }"
    :style="rootStyle"
    @click="openPanel"
  />
  <van-popup
    v-model:show="showPanel"
    position="bottom"
    round
    :style="{ height: '75%' }"
    :z-index="VANT_Z_INDEX"
    :teleport="resolveVantTeleportTarget()"
  >
    <div class="transfer-panel">
      <div class="transfer-header">
        <span class="transfer-title">{{ title }}（已选 {{ selected.length }}）</span>
        <div class="transfer-header-actions">
          <van-button size="small" plain :disabled="isBlocked" @click="selectAll">全选</van-button>
          <van-button size="small" plain :disabled="isBlocked" @click="clearAll">清空</van-button>
        </div>
      </div>
      <van-search v-model="keyword" placeholder="搜索选项" />
      <div class="transfer-list">
        <van-empty v-if="!filteredOptions.length" :description="options.length ? '无匹配项' : '暂无可选项'" />
        <van-cell
          v-for="option in filteredOptions"
          :key="option.value"
          :title="option.label"
          clickable
          @click="toggle(option)"
        >
          <template #right-icon>
            <van-checkbox :model-value="selected.includes(option.value)" :disabled="isBlocked || option.disabled" />
          </template>
        </van-cell>
      </div>
      <div class="transfer-actions">
        <van-button block type="primary" :disabled="isBlocked" @click="confirm">确认</van-button>
      </div>
    </div>
  </van-popup>
</template>

<script setup lang="ts">
/**
 * 移动端穿梭框渲染器（值形态与 PC 一致：选中值数组）
 *
 * 移动端无左右双栏，改为一个候选清单 + 复选；候选来源沿用 PC：
 * 静态 data / 接口（optionsDataSource=api）/ 数据字典（dictId）。
 */
import { computed, inject, ref, watch } from "vue";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { buildRequiredAttrs } from "./fieldRules";
import { isPermReadonly } from "./permReadonly";
import { useOptionsApi } from "../useOptionsApi";
import { VANT_Z_INDEX, resolveVantTeleportTarget } from "./vantLayer";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);

const p = computed(() => props.schema.props || {});
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

/** 必填星号与行内校验（点击类字段用 onChange，避免失焦即报错） */
const requiredAttrs = computed(() => buildRequiredAttrs(props.schema, { rules: true, trigger: "onChange" }));
const isDisabled = computed(() => p.value.disabled === true || formDisabled.value);
/** 权限只读：穿梭框只有禁用能力，阻断打开面板，外观由只读皮肤还原 */
const permReadonly = computed(() => isPermReadonly(p.value, formDisabled.value));
const isBlocked = computed(() => isDisabled.value || permReadonly.value);
const placeholder = computed(() => p.value.placeholder ?? "请选择");
const title = computed(() => p.value.title || "请选择");
const showPanel = ref(false);
const keyword = ref("");

const { options: rawOptions } = useOptionsApi(() => props.schema, "Transfer", "data", false, "FLAT", () => props.modelValue);

interface TransferOption {
  label: string;
  value: any;
  disabled?: boolean;
}

/** 候选选项归一化（兼容 label/value 与 text/id 两种命名） */
const options = computed<TransferOption[]>(() =>
  (rawOptions.value || [])
    .filter((item: any) => item !== null && item !== undefined)
    .map((item: any) => ({
      label: String(item.label ?? item.text ?? item.name ?? item.value ?? ""),
      value: item.value ?? item.id,
      disabled: !!item.disabled
    }))
);

const selected = ref<any[]>(Array.isArray(props.modelValue) ? [...props.modelValue] : []);

watch(
  () => props.modelValue,
  val => {
    selected.value = Array.isArray(val) ? [...val] : [];
  }
);

const filteredOptions = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return options.value;
  return options.value.filter(option => option.label.toLowerCase().includes(kw));
});

/** 已选展示：少量直接列名字，多了只显示数量 */
const displayText = computed(() => {
  if (!selected.value.length) return "";
  const labels = selected.value.map(value => options.value.find(option => option.value === value)?.label ?? String(value));
  if (labels.length <= 3) return labels.join("、");
  return `已选 ${labels.length} 项`;
});

function openPanel() {
  if (isDesign.value || isBlocked.value) return;
  keyword.value = "";
  showPanel.value = true;
  props.eventHandlers?.["visible-change"]?.(true);
}

function toggle(option: TransferOption) {
  if (isDisabled.value || option.disabled) return;
  const index = selected.value.indexOf(option.value);
  if (index >= 0) selected.value.splice(index, 1);
  else selected.value.push(option.value);
}

function selectAll() {
  const values = filteredOptions.value.filter(option => !option.disabled).map(option => option.value);
  selected.value = Array.from(new Set([...selected.value, ...values]));
}

function clearAll() {
  selected.value = [];
}

function confirm() {
  emit("update:modelValue", [...selected.value]);
  showPanel.value = false;
  props.eventHandlers?.["visible-change"]?.(false);
  props.eventHandlers?.change?.([...selected.value]);
}

/** 获取当前选中值（供 api.callMethod 调用） */
function getChecked() {
  return [...selected.value];
}

defineExpose({ getChecked });
</script>

<style scoped>
.transfer-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.transfer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--van-border-color, #ebedf0);
}

.transfer-title {
  font-size: 15px;
  font-weight: 500;
  color: var(--van-text-color, #323233);
}

.transfer-header-actions {
  display: flex;
  gap: 8px;
}

.transfer-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.transfer-actions {
  padding: 12px 16px;
  border-top: 1px solid var(--van-border-color, #ebedf0);
}
</style>
