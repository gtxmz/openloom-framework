import type { OnlineCompExample } from "./types";

const FORM_LINKAGE_SOURCE = `<template>
  <div class="online-field" :class="{ 'is-locked': effectiveDisabled, 'is-loading': loading }">
    <input
      ref="inputRef"
      class="online-field__input"
      :value="modelValue"
      :placeholder="placeholder"
      :disabled="effectiveDisabled || loading"
      @input="onInput"
    />
    <div v-if="hint" class="online-field__hint">{{ hint }}</div>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";

const props = defineProps({
  modelValue: { type: String, default: "" },
  placeholder: { type: String, default: "请输入" },
  hint: { type: String, default: "" },
  disabled: { type: Boolean, default: false },
  readonly: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  __host: { type: Object, default: () => ({}) }
});

const emit = defineEmits(["update:modelValue", "change"]);

const inputRef = ref(null);
const effectiveDisabled = computed(() => props.disabled || props.readonly || props.__host?.formDisabled === true);

function onInput(event) {
  const value = event.target.value;
  emit("update:modelValue", value);
  emit("change", value);
}

function focus() {
  inputRef.value?.focus();
}

defineExpose({ focus });
<\/script>

<style scoped>
.online-field {
  width: 100%;
}
.online-field.is-locked {
  opacity: 0.75;
}
.online-field__input {
  width: 100%;
  height: 32px;
  padding: 0 11px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  box-sizing: border-box;
  font-size: 14px;
  color: #606266;
  outline: none;
}
.online-field__input:focus {
  border-color: #409eff;
}
.online-field__input:disabled {
  background: #f5f7fa;
  cursor: not-allowed;
}
.online-field.is-loading .online-field__input {
  background: #f5f7fa;
}
.online-field__hint {
  margin-top: 4px;
  font-size: 12px;
  color: #909399;
}
</style>
`;

const FORM_LINKAGE_META = JSON.stringify(
  {
    isContainer: false,
    respondsTo: ["disabled", "readonly", "loading"],
    slots: [],
    defaultSchema: {
      input: true,
      props: { placeholder: "请输入", hint: "" }
    },
    propConfigs: [
      { name: "placeholder", label: "占位提示", type: "input", defaultValue: "请输入" },
      { name: "hint", label: "底部说明", type: "input", defaultValue: "" }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值变化",
        description: "参数：当前输入值",
        params: [{ name: "value", type: "string", description: "当前输入值" }]
      }
    ],
    methods: [{ name: "focus", label: "聚焦", description: "使输入框获取焦点" }]
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "form-linkage",
  name: "表单联动字段",
  code: "form-linkage",
  description: "表单字段型在线组件：双向绑定、required 由平台包装器消费、disabled/readonly/loading 全响应。",
  meta: FORM_LINKAGE_META,
  sourcePc: FORM_LINKAGE_SOURCE,
  sourceMobile: FORM_LINKAGE_SOURCE
};

export default example;
