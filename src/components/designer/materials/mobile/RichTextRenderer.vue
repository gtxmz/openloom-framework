<template>
  <div
    class="rich-text-mobile"
    :class="{ 'is-design': isDesign, 'openloom-perm-readonly': permReadonly }"
    :style="rootStyle"
  >
    <div v-if="showLabel" class="rich-text-mobile__label">
      <span v-if="required" class="rich-text-mobile__required">*</span>{{ schema.label }}{{
        formColon ? ":" : ""
      }}
    </div>
    <RichTextEditor
      :model-value="modelValue || ''"
      :height="editorHeight"
      :disabled="isDisabledOnly"
      :read-only="permReadonly"
      :compact="true"
      :enable-image-upload="canUploadImage"
      @update:model-value="onChange"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 移动端富文本渲染器（值形态与 PC 一致：HTML 字符串）
 *
 * 复用 RichTextEditor 的编辑器能力（wangeditor + 平台文件通道上传图片），
 * 移动端只切换为精简工具栏；图片上传依赖页面提供 FLOW / 业务数据上传上下文。
 */
import { computed, inject } from "vue";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY, MOBILE_FORM_COLON_KEY } from "./formContext";
import { isPermReadonly } from "./permReadonly";
import RichTextEditor from "@/components/RichTextEditor/index.vue";
import { useUploadContextRef } from "@/components/designer/hooks/useUploadContext";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);
const formColon = inject(
  MOBILE_FORM_COLON_KEY,
  computed(() => false)
);
const uploadContext = useUploadContextRef();

const p = computed(() => props.schema.props || {});
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

const showLabel = computed(() => p.value.showLabel !== false);
const required = computed(() => !!p.value.required);
/** 真禁用：显式 disabled 或表单级禁用，才灰化 */
const isDisabledOnly = computed(() => p.value.disabled === true || formDisabled.value);
/** 权限只读：不灰化，仅不可编辑 */
const permReadonly = computed(() => isPermReadonly(p.value, formDisabled.value));
const isReadonlyOrDisabled = computed(() => isDisabledOnly.value || permReadonly.value || isDesign.value);
const editorHeight = computed(() => {
  const height = p.value.height;
  return typeof height === "number" ? `${height}px` : height || "180px";
});
/** 仅在页面提供了可写上传上下文时放开图片上传（与 PC 富文本同一链路） */
const canUploadImage = computed(
  () => !!uploadContext.value && !uploadContext.value.readonly && !isReadonlyOrDisabled.value
);

function onChange(html: string) {
  emit("update:modelValue", html);
  props.eventHandlers?.change?.(html);
}

/** 获取当前 HTML（供 api.callMethod 调用） */
function getValue() {
  return props.modelValue ?? "";
}

defineExpose({ getValue });
</script>

<style scoped>
.rich-text-mobile {
  padding: 10px 16px;
}

.rich-text-mobile.is-design {
  pointer-events: none;
}

.rich-text-mobile__label {
  margin-bottom: 6px;
  font-size: 14px;
  color: var(--van-text-color, #323233);
}

.rich-text-mobile__required {
  margin-right: 2px;
  color: var(--van-danger-color, #ee0a24);
}
</style>
