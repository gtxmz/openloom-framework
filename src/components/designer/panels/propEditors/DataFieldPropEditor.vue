<template>
  <!-- data-field 数据字段选择器 -->
  <DataFieldSelector
    :model-value="modelValue || ''"
    :api-id="config.dataFieldApiIdProp ? allProps[config.dataFieldApiIdProp] : undefined"
    :api-url="config.dataFieldApiIdProp ? undefined : allProps[config.dataFieldApiUrlProp || 'optionsApiUrl'] || ''"
    :api-method="config.dataFieldApiIdProp ? undefined : allProps[config.dataFieldApiMethodProp || 'optionsApiMethod']"
    :api-params="config.dataFieldApiIdProp ? undefined : allProps[config.dataFieldApiParamsProp || 'optionsApiParams']"
    :placeholder="config.placeholder || '如，data.list'"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "data-field" 分支（模板 L253-268）
// 控件实例与单个 config 绑定：取值统一读 modelValue（等价原 componentProps[config.name]），
// 写值由原 onPropChange 收口改为 emit("update:modelValue")，由 AttributePanel 收口；
// 4 个专用字段（dataFieldApiIdProp / dataFieldApiUrlProp / dataFieldApiMethodProp / dataFieldApiParamsProp）
// 的取值来源改读 allProps（等价原 componentProps），传参与原模板逐一对应（API-ID 管理模式优先，缺省回退 optionsApi* 约定属性名）
import DataFieldSelector from "../DataFieldSelector.vue";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "DataFieldPropEditor" });

defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();
</script>
