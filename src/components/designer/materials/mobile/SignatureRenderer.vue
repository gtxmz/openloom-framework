<template>
  <div :class="{ 'openloom-perm-readonly': permReadonly }" :style="rootStyle">
    <van-field v-bind="requiredAttrs"
      :label="schema.label"
      :name="schema.field"
      :model-value="isEmpty ? '' : '已签名'"
      readonly
      :disabled="isDisabledOnly"
    />
    <div class="mobile-signature-container" :class="{ 'is-disabled': isDisabledOnly }" :style="containerSizeStyle">
      <canvas
        ref="canvasRef"
        class="mobile-signature-canvas"
        :class="{ 'is-design': isDesign, 'is-disabled': isDisabledOnly, 'is-perm-readonly': permReadonly }"
        @touchmove.stop
      />
      <span v-if="showPlaceholder" class="mobile-signature-placeholder">{{ placeholder }}</span>
      <van-button v-if="!isReadonlyOrDisabled" size="mini" class="mobile-signature-clear-btn" @click="handleClear"
        >清除</van-button
      >
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, nextTick, watch, inject } from "vue";
import SignaturePad from "signature_pad";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { buildRequiredAttrs } from "./fieldRules";
import { isPermReadonly } from "./permReadonly";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

const canvasRef = ref<HTMLCanvasElement>();
const isEmpty = ref(true);
let signaturePad: SignaturePad | null = null;
// endStroke 自己 emit 后跳过 watch 重复渲染
let skipNextWatch = false;

const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

/** 必填星号与行内校验（点击类字段用 onChange，避免失焦即报错） */
const requiredAttrs = computed(() => buildRequiredAttrs(props.schema, { rules: true, trigger: "onChange" }));

const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);

/** 真禁用：显式 disabled 或表单级禁用，才灰化 */
const isDisabledOnly = computed(() => props.schema.props?.disabled === true || formDisabled.value);
/** 权限只读：不灰化，但阻断手写 */
const permReadonly = computed(() => isPermReadonly(props.schema.props, formDisabled.value));
/** 是否处于只读或禁用状态（均不可手写） */
const isReadonlyOrDisabled = computed(() => isDisabledOnly.value || permReadonly.value);

const canvasWidth = computed(() => props.schema.props?.width ?? "100%");
const canvasHeight = computed(() => props.schema.props?.height ?? "200px");
const lineWidth = computed(() => props.schema.props?.lineWidth ?? 2);
const lineColor = computed(() => props.schema.props?.lineColor ?? "#000000");
const placeholder = computed(() => props.schema.props?.placeholder ?? "请在此区域签名");
const showPlaceholder = computed(() => isEmpty.value && !!placeholder.value);

const containerSizeStyle = computed(() => ({
  width: canvasWidth.value,
  height: canvasHeight.value
}));

onMounted(async () => {
  // 等待布局完成，确保 canvas 有正确尺寸
  await nextTick();
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

  const canvas = canvasRef.value;
  if (!canvas || canvas.offsetWidth === 0 || canvas.offsetHeight === 0) return;

  // 高清屏处理：根据 devicePixelRatio 设置 canvas 像素缓冲区尺寸
  const ratio = Math.max(window.devicePixelRatio || 1, 1);
  canvas.width = canvas.offsetWidth * ratio;
  canvas.height = canvas.offsetHeight * ratio;
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.scale(ratio, ratio);

  signaturePad = new SignaturePad(canvas, {
    minWidth: lineWidth.value,
    maxWidth: lineWidth.value,
    penColor: lineColor.value
  });

  // 加载已有签名数据
  if (props.modelValue) {
    Promise.resolve(signaturePad.fromDataURL(props.modelValue)).then(() => {
      isEmpty.value = signaturePad?.isEmpty() ?? true;
    });
  }

  signaturePad.addEventListener("beginStroke", () => {
    props.eventHandlers?.beginStroke?.();
  });

  // 签名结束时更新 modelValue 并触发事件
  signaturePad.addEventListener("endStroke", () => {
    if (!signaturePad) return;
    isEmpty.value = signaturePad.isEmpty();
    const dataUrl = signaturePad.isEmpty() ? "" : signaturePad.toDataURL("image/png");
    skipNextWatch = true;
    emit("update:modelValue", dataUrl);
    props.eventHandlers?.endStroke?.(dataUrl);
  });

  // 只读/禁用状态下关闭手写输入
  if (isReadonlyOrDisabled.value) signaturePad.off();
});

onBeforeUnmount(() => {
  if (signaturePad) {
    signaturePad.off();
    signaturePad = null;
  }
});

/** 清除签名 */
function handleClear() {
  signaturePad?.clear();
  isEmpty.value = true;
  skipNextWatch = true;
  emit("update:modelValue", "");
  props.eventHandlers?.clear?.();
}

// 外部通过 setValue 更新签名值时，重新渲染签名图片
watch(
  () => props.modelValue,
  async val => {
    if (!signaturePad) return;
    if (skipNextWatch) {
      skipNextWatch = false;
      return;
    }
    signaturePad.clear();
    if (val) {
      await signaturePad.fromDataURL(val);
    }
    isEmpty.value = signaturePad.isEmpty();
  }
);

// 监听只读/禁用状态变化，动态启用/禁用 SignaturePad
watch(isReadonlyOrDisabled, val => {
  if (!signaturePad) return;
  if (val) {
    signaturePad.off();
  } else {
    signaturePad.on();
  }
});
</script>

<style scoped>
.mobile-signature-container {
  position: relative;
  border: 1px solid var(--van-border-color, #ebedf0);
  border-radius: 4px;
  overflow: hidden;
  background-color: #fff;
}
.mobile-signature-canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: crosshair;
  touch-action: none;
}
.mobile-signature-canvas.is-design {
  pointer-events: none;
  cursor: default;
}
.mobile-signature-canvas.is-disabled {
  pointer-events: none;
  cursor: not-allowed;
}
.mobile-signature-canvas.is-perm-readonly {
  pointer-events: none;
  cursor: default;
}
.mobile-signature-container.is-disabled {
  background-color: #f7f8fa;
  opacity: 0.8;
  cursor: not-allowed;
}
.mobile-signature-placeholder {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  color: #c8c9cc;
  font-size: 14px;
  pointer-events: none;
  user-select: none;
}
.mobile-signature-clear-btn {
  position: absolute;
  bottom: 8px;
  right: 8px;
  z-index: 1;
}
</style>
