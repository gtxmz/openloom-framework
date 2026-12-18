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
    <el-color-picker
      v-bind="bindProps"
      v-on="eventHandlers"
      :model-value="modelValue"
      @update:model-value="$emit('update:modelValue', $event)"
    />
  </el-form-item>
  <el-color-picker
    v-else
    v-bind="bindProps"
    v-on="eventHandlers"
    :style="style"
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
import { computed } from "vue";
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

// el-color-picker 不支持 readonly，通过 disabled 实现只读效果
const bindProps = computed(() => {
  const { readonly: _readonly, ...rest } = componentProps.value;
  rest.disabled = rest.disabled || _readonly;
  return rest;
});
</script>

<style scoped>
:deep(.el-form-item) {
  position: relative;
}
</style>
