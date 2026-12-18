import type { OnlineCompExample } from "./types";

const BIZ_DEPT_SELECT_SOURCE = `<template>
  <div class="dept-field" :class="{ 'is-locked': effectiveDisabled }">
    <label class="dept-field__label">
      <span v-if="required" class="dept-field__required">*</span>
      {{ label }}
    </label>
    <SelectDept
      :model-value="modelValue"
      :multiple="multiple"
      :placeholder="placeholder"
      :disabled="effectiveDisabled || loading"
      style="width: 100%"
      @update:model-value="onChange"
    />
    <div v-if="hint" class="dept-field__hint">{{ hint }}</div>
  </div>
</template>

<script setup>
import { computed } from "vue";

const props = defineProps({
  modelValue: { type: [String, Array], default: "" },
  label: { type: String, default: "所属部门" },
  placeholder: { type: String, default: "请选择部门" },
  multiple: { type: Boolean, default: false },
  required: { type: Boolean, default: false },
  hint: { type: String, default: "" },
  disabled: { type: Boolean, default: false },
  readonly: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  __host: { type: Object, default: () => ({}) }
});

const emit = defineEmits(["update:modelValue", "change"]);

const effectiveDisabled = computed(() => props.disabled || props.readonly || props.__host?.formDisabled === true);

function onChange(value) {
  emit("update:modelValue", value);
  emit("change", value);
}

function clear() {
  const empty = props.multiple ? [] : "";
  emit("update:modelValue", empty);
  emit("change", empty);
}

defineExpose({ clear });
<\/script>

<style scoped>
.dept-field {
  width: 100%;
}
.dept-field__label {
  display: block;
  margin-bottom: 6px;
  font-size: 13px;
  color: #606266;
}
.dept-field__required {
  margin-right: 2px;
  color: #f56c6c;
}
.dept-field.is-locked {
  opacity: 0.75;
}
.dept-field__hint {
  margin-top: 4px;
  font-size: 12px;
  color: #909399;
}
</style>
`;

const BIZ_DEPT_SELECT_META = JSON.stringify(
  {
    platform: ["pc"],
    respondsTo: ["disabled", "readonly", "loading"],
    defaultSchema: {
      input: true,
      props: { label: "所属部门", placeholder: "请选择部门", multiple: false, required: false, hint: "" }
    },
    propConfigs: [
      { name: "label", label: "标签", type: "input", defaultValue: "所属部门" },
      { name: "placeholder", label: "占位提示", type: "input", defaultValue: "请选择部门" },
      { name: "multiple", label: "多选", type: "switch", defaultValue: false },
      { name: "required", label: "必填（仅显示星号）", type: "switch", defaultValue: false },
      { name: "hint", label: "底部说明", type: "input", defaultValue: "" }
    ],
    eventConfigs: [
      {
        name: "update:modelValue",
        label: "值更新",
        description: "选中部门变化（v-model 默认事件）",
        params: [{ name: "value", type: "string | array", description: "部门 ID（多选时为数组）" }]
      },
      {
        name: "change",
        label: "值变化",
        description: "选中部门变化后的业务事件",
        params: [{ name: "value", type: "string | array", description: "部门 ID（多选时为数组）" }]
      }
    ],
    methods: [{ name: "clear", label: "清空", description: "清空已选部门并触发 change" }]
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "biz-dept-select",
  name: "部门选择字段",
  code: "biz-dept-select",
  description: "PC 表单字段：复用全局 SelectDept，v-model 双向绑定并响应 disabled/readonly。",
  meta: BIZ_DEPT_SELECT_META,
  sourcePc: BIZ_DEPT_SELECT_SOURCE,
  sourceMobile: ""
};

export default example;
