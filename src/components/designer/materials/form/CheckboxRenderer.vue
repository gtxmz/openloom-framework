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
    <el-checkbox-group
      v-bind="groupProps"
      v-on="eventHandlers"
      :model-value="modelValue || []"
      @update:model-value="$emit('update:modelValue', $event)"
    >
      <el-checkbox v-for="opt in options" :key="opt.value" :value="opt.value" :disabled="!!opt.disabled">{{ opt.label }}</el-checkbox>
    </el-checkbox-group>
  </el-form-item>
  <el-checkbox-group
    v-else
    v-bind="groupProps"
    v-on="eventHandlers"
    :style="style"
    :model-value="modelValue || []"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <el-checkbox v-for="opt in options" :key="opt.value" :value="opt.value" :disabled="!!opt.disabled">{{ opt.label }}</el-checkbox>
  </el-checkbox-group>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ComponentSchema } from "../../types";
import { useFormItem } from "../useFormItem";
import { useOptionsApi } from "../useOptionsApi";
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

const { options } = useOptionsApi(() => props.schema, "Checkbox", "options", false, "FLAT", () => props.modelValue);

const groupProps = computed(() => {
  const {
    options: _opts,
    readonly: _readonly,
    optionsDataSource: _ds,
    optionsApiId: _apiId,
    optionsDataField: _df,
    queryPlanId: _planId,
    queryPlanModelId: _planModelId,
    dictId: _dictId,
    ...rest
  } = componentProps.value;
  rest.disabled = rest.disabled || _readonly;
  return rest;
});
</script>

<style scoped>
:deep(.el-form-item) {
  position: relative;
}
</style>
