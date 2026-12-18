<template>
  <van-form ref="formRef" v-bind="formBindProps" :style="rootStyle">
    <!-- 设计模式：画布 CanvasItem 容器拖拽区通过插槽注入内容 -->
    <slot v-if="isDesign" />
    <!-- 预览/渲染模式：自行渲染子组件（ComponentRenderer 不传插槽） -->
    <template v-else>
      <ComponentRenderer v-for="child in schema.children || []" :key="child.id" :schema="child" :mode="mode" />
    </template>
  </van-form>
</template>

<script setup lang="ts">
import { computed, provide, defineAsyncComponent, ref, inject, onMounted } from "vue";
import type { FormInstance } from "vant";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY, MOBILE_FORM_COLON_KEY, buildVanFormBindProps } from "./formContext";
import {
  usePageValidation,
  findFieldElementWithin,
  revealFieldError
} from "../../renderer/pageValidation";

// 异步加载避免与 ComponentRenderer 循环引用
const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// disable interaction in design mode (canvas shows style only, click selects component)
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

// 表单级禁用：Vant 无原生表单级 disabled，通过 provide 下发给字段渲染器
const formDisabled = computed(() => !!props.schema.props?.disabled);
provide(FORM_DISABLED_KEY, formDisabled);

/** 标签冒号：van-field 走 van-form 上下文，自绘标签的字段渲染器走注入 */
const formColon = computed(() => !!props.schema.props?.colon);
provide(MOBILE_FORM_COLON_KEY, formColon);

/** van-form 绑定属性（与设计画布共用同一映射） */
const formBindProps = computed(() => buildVanFormBindProps(props.schema));

// ============================================================
// 导出方法（与 PC 端 el-form 对齐，供 api.callMethod 调用）
// ============================================================
const formRef = ref<FormInstance>();

const formData = inject<Record<string, any>>("designerFormData", undefined!);
const setField = inject<(field: string, value: any) => void>("designerSetField", undefined!);

/** 递归收集表单内所有字段名（含嵌套容器中的字段） */
function collectFields(children: ComponentSchema[] = []): string[] {
  const fields: string[] = [];
  for (const child of children) {
    if (child.field) fields.push(child.field);
    if (child.children?.length) fields.push(...collectFields(child.children));
  }
  return fields;
}

/** 字段初始值快照（resetFields 时恢复） */
const initialValues = new Map<string, any>();
onMounted(() => {
  if (!formData) return;
  for (const field of collectFields(props.schema.children)) {
    initialValues.set(field, formData[field]);
  }
});

/** 校验表单：不传校验全部，传字段名校验指定字段，返回 Promise */
function validate(name?: string | string[]) {
  return formRef.value?.validate(name);
}

// 注册到整页校验：van-form 的控件不在页面级 el-form 的字段树里，提交时必须由容器自己校验
usePageValidation(() => props.schema.label ?? "表单", validate, {
  scrollToField: field => {
    if (!collectFields(props.schema.children).includes(field)) return false;
    const root = (formRef.value as any)?.$el;
    scrollToField(field);
    const el = findFieldElementWithin(root, field);
    if (el) revealFieldError(el);
    return true;
  },
  scrollContainerIntoView: () => {
    revealFieldError((formRef.value as any)?.$el);
  }
});

/** 校验指定字段（字段名即组件的 field） */
function validateField(field: string | string[]) {
  return formRef.value?.validate(field);
}

/** 重置表单：恢复所有字段为初始值并移除校验结果 */
function resetFields() {
  if (formData && setField) {
    for (const [field, value] of initialValues) {
      setField(field, value);
    }
  }
  formRef.value?.resetValidation();
}

/** 清除校验结果：不传清除全部，传字段名清除指定字段 */
function clearValidate(name?: string | string[]) {
  formRef.value?.resetValidation(name);
}

/** 滚动到指定字段（依赖字段渲染器绑定到 van-field 的 name） */
function scrollToField(field: string) {
  formRef.value?.scrollToField(field, { behavior: "smooth", block: "center" });
}

defineExpose({ validate, validateField, resetFields, clearValidate, scrollToField });
</script>
