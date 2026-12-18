<template>
  <div ref="rootRef" class="online-renderer" :class="{ 'is-design': isDesign }" v-bind="rootAttrs">
    <!-- 设计态且尚无可用产物：显示线框占位（不阻断画布拖放与选中） -->
    <div v-if="isDesign && !onlineComponent" class="online-design-placeholder" :style="styleValue">
      <span class="placeholder-name">{{ schema.label || schema.type }}</span>
      <span class="placeholder-tip">{{ loadError ? "暂无产物，保存草稿后可预览" : "正在加载…" }}</span>
    </div>

    <!-- PC 表单字段包装：与内置表单组件同范式（label/必填/校验）；样式落在外壳，避免重复应用 -->
    <el-form-item
      v-else-if="wrapForm && !isMobile"
      :label-width="formLabelWidth"
      :prop="schema.field"
      :required="formRequired"
      :rules="formRules"
      :style="styleValue"
    >
      <template #label>
        <FormItemLabelRenderer
          :label-children="labelChildren"
          :has-label-children="hasLabelChildren"
          :label="formLabel"
          :form-size="formSize"
          :required="formRequired"
          :mode="mode"
          :show-label="showLabel"
          :style="styleValue"
          @update:label-children="onLabelChildrenUpdate"
        />
      </template>
      <OnlineComponentHost
        ref="hostRef"
        :component="onlineComponent"
        :schema="schema"
        :bind-props="hostProps"
        :mode="mode"
        :model-value="modelValue"
        :event-handlers="eventHandlers"
        @update:model-value="onModelUpdate"
      />
    </el-form-item>

    <!-- 移动端表单字段包装：Vant 无 el-form-item 等价壳，用 van-field 的 input 插槽承载 -->
    <van-field
      v-else-if="wrapForm && isMobile"
      :label="formLabel"
      :name="schema.field"
      :required="formRequired"
      :rules="mobileRules"
      :model-value="modelValue"
      :style="styleValue"
    >
      <template #input>
        <OnlineComponentHost
          ref="hostRef"
          :component="onlineComponent"
          :schema="schema"
          :bind-props="hostProps"
          :mode="mode"
          :model-value="modelValue"
          :event-handlers="eventHandlers"
          @update:model-value="onModelUpdate"
        />
      </template>
    </van-field>

    <div v-else-if="loadError" class="online-render-error" :style="styleValue">在线组件加载失败：{{ loadError }}</div>

    <OnlineComponentHost
      v-else-if="onlineComponent"
      ref="hostRef"
      :component="onlineComponent"
      :schema="schema"
      :bind-props="hostProps"
      :mode="mode"
      :style="styleValue"
      :model-value="modelValue"
      :event-handlers="eventHandlers"
      @update:model-value="onModelUpdate"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, inject, provide, ref, shallowRef, unref, useAttrs, watch, type Component } from "vue";
import { formContextKey } from "element-plus/es/components/form/src/constants";
import { useAuthStore } from "@/stores/modules/auth";
import type { ComponentSchema } from "../types";
import { useCurrentDevice } from "../hooks/useDesigner";
import { useFormItem } from "../materials/useFormItem";
import { useDynamicPageId } from "../hooks/useDynamicPageId";
import { buildRequiredAttrs } from "../materials/mobile/fieldRules";
import { FORM_DISABLED_KEY } from "../materials/mobile/formContext";
import FormItemLabelRenderer from "../materials/FormItemLabelRenderer.vue";
import { COMPONENT_API_KEY } from "../hooks/useComponentAPI";
import { UPLOAD_CONTEXT_KEY } from "../hooks/useUploadContext";
import { usePageValidation } from "../renderer/pageValidation";
import { useFileRegistry } from "../hooks/useFileRegistry";
import { resolveOnlineComponent } from "./artifactLoader";
import OnlineComponentHost from "./OnlineComponentHost.vue";
import { normalizeComponentStyle } from "../utils/componentStyle";
import { ONLINE_HOST_DESIGN_KEY, buildOnlineHostProps, type OnlineHostDesignContext } from "./hostContext";

defineOptions({ name: "OnlineRenderer", inheritAttrs: false });

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: any];
}>();

const device = useCurrentDevice();
const authStore = useAuthStore();

// 宿主上下文：在线组件模板内的 <SchemaDropZone> 据此读取 schema / 模式 / 设备
provide(
  ONLINE_HOST_DESIGN_KEY,
  computed<OnlineHostDesignContext>(() => ({
    schema: props.schema,
    mode: props.mode ?? "render",
    device: device.value as "pc" | "mobile"
  }))
);
const onlineComponent = shallowRef<Component | null>(null);
const loadError = ref("");

const attrs = useAttrs();

/** style 之外的其他 attrs 继续落在包裹层，保持画布选中态等既有行为 */
const rootAttrs = computed(() => {
  const { style: _style, ...rest } = attrs as Record<string, any>;
  return rest;
});

/** 设计器样式：非表单态落到 SFC 根元素，表单态落到包装外壳，保证只应用一次 */
const styleValue = computed(() => normalizeComponentStyle(props.schema.style));

/** 编译产物是否声明 designerStyle（内部元素需要独立样式时由作者显式绑定） */
function declaresDesignerStyle(component: Component | null): boolean {
  const declared = (component as any)?.props;
  if (!declared) return false;
  if (Array.isArray(declared)) return declared.includes("designerStyle");
  return Object.prototype.hasOwnProperty.call(declared, "designerStyle");
}

const isDesign = computed(() => props.mode === "design");
const isMobile = computed(() => device.value === "mobile");
/** 表单字段：input 且绑定了字段名时才包装（与内置表单组件口径一致） */
const wrapForm = computed(() => props.schema.input === true && !!props.schema.field);

const {
  formLabel,
  formLabelWidth,
  formRequired,
  formRules,
  componentProps,
  labelChildren,
  hasLabelChildren,
  formSize,
  showLabel,
  onLabelChildrenUpdate
} = useFormItem(() => props.schema);

/** 移动端 van-field 的必填星号与规则（校验值来自 model-value） */
const mobileRules = computed(() => buildRequiredAttrs(props.schema, { rules: true }).rules);

/** 组件 API 上下文：由外层 ComponentRenderer provide，供在线组件在事件/方法里操作页面组件 */
const componentApiContext = inject(COMPONENT_API_KEY, null);

/** 上传上下文：宿主页面注入，供在线组件调用 sdk.file 上传/删除/预览 */
const uploadContextInjected = inject(UPLOAD_CONTEXT_KEY, null);

/** 表单级附件登记表：上传后登记、保存时清理，与内置上传组件同口径 */
const fileRegistry = useFileRegistry();

/** 动态页面 ID：AI 对话等需要页面级权限校验的接口使用 */
const dynamicPageId = useDynamicPageId();

/** 表单级禁用：PC 取 el-form 上下文，移动端取 van-form 注入；在线组件内部字段需据此只读 */
const epFormContext = inject(formContextKey, undefined);
const mobileFormDisabled = inject(FORM_DISABLED_KEY, undefined);
const formDisabled = computed(
  () => Boolean((epFormContext as any)?.disabled) || Boolean(mobileFormDisabled?.value)
);

/** 下发给在线组件的属性：表单字段剥离表单元数据（由包装器消费），其余全量透传 */
const hostProps = computed(() => {
  const base = wrapForm.value ? componentProps.value : { ...(props.schema.props || {}) };
  // 宿主上下文：子 schema、模式、设备、组件 API（在线组件通过 defineProps 声明 __host 接收）
  const host = buildOnlineHostProps({
    schema: props.schema,
    mode: props.mode ?? "render",
    device: device.value as "pc" | "mobile",
    api: componentApiContext?.componentAPI,
    callApi: componentApiContext?.callApi,
    uploadContext: unref(uploadContextInjected as any),
    fileRegistry,
    pageId: dynamicPageId.value,
    formDisabled: formDisabled.value
  });
  const withHost = { ...base, __host: host };
  // 仅当组件声明 designerStyle 时下发，避免未声明的组件多出无意义的 DOM attribute
  if (!declaresDesignerStyle(onlineComponent.value)) return withHost;
  return { ...withHost, designerStyle: styleValue.value ?? {} };
});

/** 根节点：整页校验失败时滚动定位用 */
const rootRef = ref<HTMLElement | null>(null);

/** 在线组件若暴露 validate()，注册进整页校验链（与内置容器同口径） */
usePageValidation(
  () => props.schema.label || props.schema.type || "",
  async () => {
    const inner = hostRef.value?.__getOnlineExposed?.();
    if (!inner || typeof inner.validate !== "function") return;
    const result = await inner.validate();
    if (result === undefined || result === null) return;
    if (typeof result === "object" && "valid" in result) {
      return { valid: !!result.valid, message: (result as { message?: string }).message };
    }
    if (typeof result === "string") {
      return result ? { valid: false, message: result } : { valid: true };
    }
    return result === false
      ? { valid: false, message: `${props.schema.label || props.schema.type}校验未通过` }
      : { valid: true };
  },
  {
    scrollContainerIntoView: () => rootRef.value?.scrollIntoView({ behavior: "smooth", block: "center" })
  }
);

/** 内层在线组件宿主（其中的 SFC 才是 defineExpose 方法的真正持有者） */
const hostRef = ref<any>(null);

/**
 * 对外暴露代理：ComponentRenderer 注册给 api.callMethod 的实例是本渲染器，
 * 在线组件的方法定义在内层 SFC 上，这里按需读取并转发（$el 等实例字段同样透传）
 */
const onlineExposed = new Proxy<Record<string, any>>(
  {},
  {
    get(_target, key) {
      const inner = hostRef.value?.__getOnlineExposed?.();
      if (!inner) return undefined;
      const value = inner[key as any];
      return typeof value === "function" ? value.bind(inner) : value;
    },
    has(_target, key) {
      const inner = hostRef.value?.__getOnlineExposed?.();
      return !!inner && key in inner;
    }
  }
);

defineExpose(onlineExposed);

function onModelUpdate(value: any) {
  emit("update:modelValue", value);
}

async function loadComponent() {
  if (!props.schema?.type) return;
  loadError.value = "";
  onlineComponent.value = null;
  // 正式页面只认已发布产物；设计器/编辑页预览读最新草稿（草稿接口仅平台级角色可读）
  const source = props.mode === "render" || !authStore.isSuperAdmin ? "published" : "draft";
  const platform = device.value === "mobile" ? "mobile" : "pc";
  try {
    onlineComponent.value = await resolveOnlineComponent(props.schema.type, platform, source);
  } catch (e: any) {
    // 草稿接口仅平台级角色可读（非超管预览业务视图时会拒绝），回退已发布产物保证页面可渲染
    if (source === "draft") {
      try {
        onlineComponent.value = await resolveOnlineComponent(props.schema.type, platform, "published");
        return;
      } catch {
        // 已发布产物也不可用，按原始错误提示
      }
    }
    loadError.value = e?.message ?? String(e);
    console.warn("[Designer] 在线组件加载失败:", props.schema.type, e);
  }
}

watch([() => props.schema.type, () => device.value, () => props.mode], loadComponent, { immediate: true });
</script>

<style scoped>
.online-renderer.is-design {
  /* 设计态禁止组件内部交互，避免抢画布点击/拖拽 */
  pointer-events: none;
}

.online-design-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 64px;
  padding: 10px;
  border: 1px dashed var(--el-border-color);
  border-radius: 4px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
  text-align: center;
}

.placeholder-name {
  color: var(--el-text-color-regular);
  font-weight: 600;
}

.online-render-error {
  padding: 8px 10px;
  border: 1px dashed var(--el-color-danger, #f56c6c);
  border-radius: 4px;
  color: var(--el-color-danger, #f56c6c);
  font-size: 12px;
  line-height: 1.5;
  word-break: break-all;
}
</style>
