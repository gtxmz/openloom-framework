<template>
  <el-config-provider :size="formSize">
    <el-form
      ref="formRef"
      v-show="!isHidden"
      v-bind="{ ...$attrs, ...formProps }"
      :model="formData"
      :class="['form-renderer', { 'hide-labels': !showLabel }]"
      :style="style"
    >
      <template v-if="schema.children && schema.children.length">
        <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" :mode="mode" />
      </template>
    </el-form>
  </el-config-provider>
</template>

<script setup lang="ts">
import { computed, inject, provide, defineAsyncComponent, ref } from "vue";
import type { ComponentSchema } from "../../types";
import { usePageValidation, findFormFieldElement, revealFieldError } from "../../renderer/pageValidation";
import { FORM_DISABLED_KEY } from "../formContext";

const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// 根节点 el-config-provider 渲染的是 fragment，无法自动继承外部属性（class 会丢失并告警），
// 由 el-form 作为真实根节点承接 $attrs
defineOptions({ inheritAttrs: false });

defineEmits(["update:modelValue"]);

// 注入 PageRenderer 提供的表单数据，用于 el-form 校验
const formData = inject<Record<string, any>>("designerFormData", {});

// 标记表单容器上下文：子组件的 el-form-item 将继承本 el-form 的 label-width
provide("inFormContainer", true);
// 表单级禁用：el-form 级联在组件层不可见，显式下发供占位清理判定锁定态
provide(
  FORM_DISABLED_KEY,
  computed(() => props.schema.props?.disabled === true)
);
// 提供表单尺寸配置（响应式），供 FormItemLabelRenderer 计算标签区域高度
provide(
  "formContainerSize",
  computed(() => props.schema.props?.size ?? "default")
);

// hidden 为 schema 级字段，与大纲隐藏、属性面板共用，保持各处状态一致
const isHidden = computed(() => props.schema.hidden === true);

const formSize = computed(() => {
  const p = props.schema.props || {};
  return p.size ?? "default";
});

const showLabel = computed(() => props.schema.props?.showLabel !== false);

const formProps = computed(() => {
  const p = props.schema.props || {};
  const toLabelWidth = (v: any) => {
    if (v === null || v === "") return "80px";
    if (typeof v === "number") return `${v}px`;
    const s = String(v).trim();
    if (s === "") return "80px";
    if (/^\d+(\.\d+)?$/.test(s)) return `${s}px`;
    return s;
  };
  return {
    labelPosition: p.labelPosition ?? "right",
    labelWidth: toLabelWidth(p.labelWidth),
    labelSuffix: p.labelSuffix ?? "",
    size: formSize.value,
    inlineMessage: p.inlineMessage ?? false,
    scrollToError: p.scrollToError ?? false,
    inline: p.inline ?? false,
    disabled: p.disabled ?? false,
    "asterisk-position": p.asteriskPosition ?? "left"
  };
});

const formRef = ref();

// 注册到整页校验：内层 el-form 的控件不在页面级 el-form 的字段树里，提交时必须由容器自己校验
usePageValidation(() => props.schema.label ?? "表单", validate, {
  scrollToField: field => {
    const el = findFormFieldElement(formRef.value, field);
    return el ? revealFieldError(el) : false;
  },
  scrollContainerIntoView: () => {
    revealFieldError(formRef.value?.$el);
  }
});

function validate(callback?: (isValid: boolean, invalidFields?: any) => void) {
  return formRef.value?.validate(callback);
}
function validateField(field: string | string[], callback?: (isValid: boolean, invalidFields?: any) => void) {
  return formRef.value?.validateField(field, callback);
}
function resetFields() {
  formRef.value?.resetFields();
}
function clearValidate(props?: string | string[]) {
  formRef.value?.clearValidate(props);
}
function scrollToField(field: string) {
  formRef.value?.scrollToField(field);
}

defineExpose({ validate, validateField, resetFields, clearValidate, scrollToField });
</script>

<style scoped>
.form-renderer {
  width: 100%;
}

/* 表单容器 showLabel 为 false 时隐藏所有标签 */
.hide-labels :deep(.el-form-item__label) {
  display: none;
}
</style>
