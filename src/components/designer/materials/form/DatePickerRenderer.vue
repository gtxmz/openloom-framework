<template>
  <el-form-item
    v-if="schema.input"
    :label-width="formLabelWidth"
    :prop="schema.field"
    :required="formRequired"
    :rules="formRules"
    :style="style"
  >
    <template #label>
      <FormItemLabelRenderer
        :label-children="labelChildren"
        :has-label-children="hasLabelChildren"
        :label="formLabel"
        :form-size="formSize"
        :required="required"
        :mode="mode"
        :style="style"
        :show-label="showLabel"
        @update:label-children="onLabelChildrenUpdate"
      />
    </template>
    <el-date-picker
      ref="pickerRef"
      v-bind="bindProps"
      v-on="eventHandlers"
      :value-format="valueFormat"
      :model-value="modelValue"
      @update:model-value="$emit('update:modelValue', $event)"
    />
  </el-form-item>
  <el-date-picker
    ref="pickerRef"
    v-else
    v-bind="bindProps"
    v-on="eventHandlers"
    :style="style"
    :value-format="valueFormat"
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import type { ComponentSchema } from "../../types";
import { useFormItem } from "../useFormItem";
import FormItemLabelRenderer from "../FormItemLabelRenderer.vue";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

const {
  formLabel,
  formLabelWidth,
  formSize,
  required,
  formRequired,
  formRules,
  componentProps,
  labelChildren,
  hasLabelChildren,
  onLabelChildrenUpdate,
  showLabel
} = useFormItem(() => props.schema);

const pickerRef = ref();

function focus() {
  pickerRef.value?.focus();
}
function blur() {
  pickerRef.value?.blur();
}

defineExpose({ focus, blur });

// el-date-picker 原生消费 readonly（readonly 时面板不打开、清除按钮隐藏），原样透传
const bindProps = computed(() => {
  const { valueFormat: _vf, ...rest } = componentProps.value;
  return rest;
});

/** 值格式：始终确保有默认值，避免输出 Date 对象 */
const valueFormat = computed(() => componentProps.value.valueFormat || "YYYY-MM-DD");
</script>

<style scoped>
:deep(.el-form-item) {
  position: relative;
}
</style>
