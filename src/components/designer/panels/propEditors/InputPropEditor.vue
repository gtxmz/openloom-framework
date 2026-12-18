<template>
  <div class="prop-input-wrapper">
    <!-- input 文本输入 -->
    <el-input
      :model-value="modelValue"
      :placeholder="config.placeholder"
      @update:model-value="emit('update:modelValue', $event)"
    />
    <div v-if="error" class="prop-error">{{ error }}</div>
  </div>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "input" 分支（模板 L66-73）
// 控件实例与单个 config 绑定：取值统一读 modelValue（等价原 componentProps[config.name]），
// 写值由原 onPropChange 收口改为 emit("update:modelValue")，由 AttributePanel 收口；
// 校验错误文案由原 propErrors[config.name] 改走 error prop，内联 .prop-error 展示仅本控件有
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "InputPropEditor" });

defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();
</script>

<style scoped lang="scss">
.prop-input-wrapper {
  width: 100%;

  .prop-error {
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-color-danger);
    line-height: 1.4;
  }
}
</style>
