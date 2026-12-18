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
    <el-transfer
      ref="transferRef"
      :class="{ 'transfer-disabled': isDisabled }"
      v-bind="bindProps"
      v-on="eventHandlers"
      :model-value="modelValue"
      @update:model-value="$emit('update:modelValue', $event)"
    />
  </el-form-item>
  <el-transfer
    ref="transferRef"
    v-else
    :class="{ 'transfer-disabled': isDisabled }"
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
import { useOptionsApi } from "../useOptionsApi";
import { toTransferPlanRows } from "../biz/planOptions";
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

const transferRef = ref();

function clearQuery() {
  transferRef.value?.clearQuery();
}

defineExpose({ clearQuery });

const { options: apiTransferOptions, planRows } = useOptionsApi(() => props.schema, "Transfer", "data", false, "FLAT", () => props.modelValue);

const bindProps = computed(() => {
  const {
    readonly: _readonly,
    optionsDataSource: _ds,
    optionsApiId: _apiId,
    optionsDataField: _df,
    queryPlanId: _planId,
    queryPlanModelId: _planModelId,
    dictId: _dictId,
    data: staticData,
    leftTitle,
    rightTitle,
    hidden: _hidden,
    ...result
  } = componentProps.value;
  // 只读或禁用时转为 disabled（el-transfer 不支持 readonly）
  result.disabled = result.disabled || _readonly;
  // 合成左右标题
  result.titles = [leftTitle || "列表1", rightTitle || "列表2"];
  // 接口/字典模式用动态数据，方案模式把 label/value 映射为穿梭框的 key/label，否则用静态 data
  if (_ds === "api" || _ds === "dict") {
    result.data = apiTransferOptions.value;
  } else if (_ds === "queryPlan") {
    result.data = toTransferPlanRows(planRows.value);
  } else {
    result.data = staticData;
  }
  return result;
});

/** 是否处于禁用/只读状态 */
const isDisabled = computed(() => {
  const p = componentProps.value;
  return !!(p.disabled || p.readonly);
});
</script>

<style scoped>
:deep(.el-form-item) {
  position: relative;
}
:deep(.transfer-disabled) {
  pointer-events: none;
  opacity: 0.6;
}
:deep(.transfer-disabled .el-transfer__button) {
  cursor: not-allowed;
}
</style>
