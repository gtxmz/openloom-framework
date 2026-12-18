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
    <el-input-otp
      ref="inputRef"
      v-bind="bindProps"
      v-on="eventHandlers"
      :model-value="modelValue"
      @update:model-value="$emit('update:modelValue', $event)"
    />
  </el-form-item>
  <el-input-otp
    ref="inputRef"
    v-else
    v-bind="bindProps"
    v-on="eventHandlers"
    :style="style"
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

const inputRef = ref();

function focus() {
  inputRef.value?.focus();
}
function blur() {
  inputRef.value?.blur();
}

defineExpose({ focus, blur });

const bindProps = computed(() => {
  const { otpType, displayType, separator, validator, ...rest } = componentProps.value;
  const result: Record<string, any> = { ...rest };
  // displayType 映射为 el-input-otp 的 type 属性（outlined/filled/underlined）
  if (displayType) {
    result.type = displayType;
  }
  // 分隔符：仅在非空时传递
  if (separator) {
    result.separator = separator;
  }
  // otpType（text/number）控制键盘输入模式，映射到 inputmode 属性
  if (otpType) {
    result.inputmode = otpType === "number" ? "numeric" : otpType;
  }
  // 自定义验证：将字符串编译为 (char, index) => boolean 函数
  if (validator && typeof validator === "string") {
    try {
      result.validator = new Function("char", "index", validator) as (char: string, index: number) => boolean;
    } catch {
      // 语法错误时不传 validator，避免运行时崩溃
    }
  }
  return result;
});
</script>

<style scoped>
:deep(.el-form-item) {
  position: relative;
}
</style>
