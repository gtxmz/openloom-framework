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
        :show-label="showLabel"
        :style="style"
        @update:label-children="onLabelChildrenUpdate"
      />
    </template>
    <el-input
      ref="inputRef"
      v-bind="bindProps"
      v-on="eventHandlers"
      :model-value="modelValue"
      @update:model-value="$emit('update:modelValue', $event)"
    >
      <template v-if="bindProps._prefixIcon" #prefix>
        <IconValue :icon="bindProps._prefixIcon" :size="16" style="vertical-align: -3px" />
      </template>
      <template v-if="bindProps._suffixIcon" #suffix>
        <IconValue :icon="bindProps._suffixIcon" :size="16" style="vertical-align: -3px" />
      </template>
    </el-input>
  </el-form-item>
  <el-input
    ref="inputRef"
    v-else
    v-bind="bindProps"
    v-on="eventHandlers"
    :style="style"
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <template v-if="bindProps._prefixIcon" #prefix>
      <IconValue :icon="bindProps._prefixIcon" :size="16" style="vertical-align: -3px" />
    </template>
    <template v-if="bindProps._suffixIcon" #suffix>
      <IconValue :icon="bindProps._suffixIcon" :size="16" style="vertical-align: -3px" />
    </template>
  </el-input>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import IconValue from "@/components/IconValue/index.vue";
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
function select() {
  inputRef.value?.select();
}
function clear() {
  inputRef.value?.clear();
}

defineExpose({ focus, blur, select, clear });

const bindProps = computed(() => {
  const { inputType, showPassword, prefixIcon, suffixIcon, ...rest } = componentProps.value;
  const result: Record<string, any> = { ...rest };
  // prefixIcon / suffixIcon 通过插槽渲染，不作为 prop 传给 el-input
  // （el-input 期望 Component 类型，而设计器使用 iconify 字符串格式）
  if (prefixIcon) result._prefixIcon = prefixIcon;
  if (suffixIcon) result._suffixIcon = suffixIcon;
  // 将 inputType 映射为 el-input 的 type 属性
  if (inputType) {
    result.type = inputType;
  }
  // 当 inputType 为 password 时，设置 show-password 属性
  if (inputType === "password" && showPassword !== undefined) {
    result.showPassword = showPassword;
  }
  return result;
});
</script>

<style scoped>
:deep(.el-form-item) {
  position: relative;
}
</style>
