<template>
  <van-field
    v-bind="requiredAttrs"
    :label="schema.label"
    :name="schema.field"
    :disabled="isDisabledState"
    :style="rootStyle"
    :class="{ 'openloom-perm-readonly': isPermReadonly() }"
  >
    <template #input>
      <van-uploader
        v-model="fileList"
        :accept="schema.props?.accept || 'image/*'"
        :multiple="schema.props?.multiple !== false"
        :max-count="limitNum()"
        :disabled="isReadonlyOrDisabled()"
        :deletable="!isReadonlyOrDisabled() && schema.props?.deletable !== false"
        :show-upload="!isReadonlyOrDisabled() && schema.props?.showUpload !== false"
        :upload-icon="schema.props?.uploadIcon || 'plus'"
        :preview-size="schema.props?.previewSize || undefined"
        :image-fit="(schema.props?.imageFit || 'contain') as any"
        :preview-full-image="false"
        :capture="capture"
        :max-size="maxSize"
        :after-read="onAfterRead"
        @delete="onDelete"
        @click-preview="onClickPreview"
        @oversize="onOversize"
      />
    </template>
  </van-field>
  <!-- accept 可被配置为放开非图片类型，此时与文件上传同口径走站内预览 -->
  <MobileFilePreviewPopup
    v-model="documentPreviewVisible"
    :url="documentPreviewUrl"
    :file-name="documentPreviewName"
    :download-url="documentPreviewDownloadUrl"
  />
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { buildRequiredAttrs } from "./fieldRules";
import { useMobileUpload } from "./useMobileUpload";
import MobileFilePreviewPopup from "./MobileFilePreviewPopup.vue";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

// 设计模式下禁用交互（画布仅展示样式，点击用于选中组件）
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

/** 必填星号与行内校验（点击类字段用 onChange，避免失焦即报错） */
const requiredAttrs = computed(() => buildRequiredAttrs(props.schema, { rules: true, trigger: "onChange" }));

const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);

/** 禁用（含表单级禁用）驱动 van-field 灰化标签；只读不算禁用，保持不灰化 */
const isDisabledState = computed(() => props.schema.props?.disabled === true || formDisabled.value);

/** 单个文件大小限制：配置单位为 MB，Vant max-size 单位为 byte，0/空不限制 */
const maxSize = computed(() => {
  const v = Number(props.schema.props?.maxSize);
  return isNaN(v) || v <= 0 ? undefined : v * 1024 * 1024;
});

/** 拍照采集：environment 后置摄像头 / user 前置摄像头 */
const capture = computed(() => {
  const c = props.schema.props?.capture;
  return c ? (c as "environment" | "user") : undefined;
});

// 上传核心逻辑与 PC 端对齐（真实上传 / 删除 / 预览 / 值写回）；图片上传仅展示缩略图，不查询文件名
const {
  fileList,
  limitNum,
  isReadonlyOrDisabled,
  isPermReadonly,
  onAfterRead,
  onDelete,
  onClickPreview,
  onOversize,
  documentPreviewVisible,
  documentPreviewUrl,
  documentPreviewName,
  documentPreviewDownloadUrl
} = useMobileUpload({
  schemaGetter: () => props.schema,
  modeGetter: () => props.mode,
  modelValueGetter: () => props.modelValue,
  emitValue: value => emit("update:modelValue", value),
  eventHandlersGetter: () => props.eventHandlers,
  formDisabled,
  defaultAccept: "image/*",
  defaultLimit: 5,
  needFileName: false
});

// ============================================================
// 导出方法（供 api.callMethod 调用；移动端选后即传，无 abort/submit）
// ============================================================
/** 清空已上传的图片列表 */
function clearFiles() {
  fileList.value = [];
  emit("update:modelValue", limitNum() === 1 ? "" : []);
}

defineExpose({ clearFiles });
</script>
