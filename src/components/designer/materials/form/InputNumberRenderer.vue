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
    <el-input-number
      ref="inputRef"
      v-bind="bindProps"
      v-on="eventHandlers"
      :model-value="numberModelValue"
      @update:model-value="$emit('update:modelValue', $event)"
    />
  </el-form-item>
  <el-input-number
    ref="inputRef"
    v-else
    v-bind="componentProps"
    v-on="eventHandlers"
    :style="style"
    :model-value="numberModelValue"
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

const inputRef = ref();

function focus() {
  inputRef.value?.focus();
}
function blur() {
  inputRef.value?.blur();
}

defineExpose({ focus, blur });

// el-input-number 要求 modelValue 为 Number | null，确保传入的是数字类型
const numberModelValue = computed(() => {
  const val = props.modelValue;
  if (val === undefined || val === null || val === "") return undefined;
  const num = Number(val);
  return isNaN(num) ? undefined : num;
});

// el-input-number 原生消费 readonly（只读时加减与输入均不生效），原样透传
const bindProps = computed(() => componentProps.value);
</script>

<style scoped>
:deep(.el-form-item) {
  position: relative;
}
</style>
