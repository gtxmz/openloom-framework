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
    <div class="signature-container" :style="containerSizeStyle" v-on="eventHandlers">
      <canvas
        ref="canvasRef"
        class="signature-canvas"
        :class="{ 'is-design': isDesign, 'is-disabled': isDisabledOnly }"
        @mousedown.stop
        @click.stop
      />
      <span v-if="showPlaceholder" class="signature-placeholder">{{ placeholder }}</span>
      <el-button v-if="!isReadonlyOrDisabled" class="signature-clear-btn" size="small" @click="handleClear">清除</el-button>
    </div>
  </el-form-item>
  <div
    v-else
    class="signature-container"
    :class="{ 'is-disabled': isDisabledOnly }"
    :style="[containerSizeStyle, style]"
    v-on="eventHandlers"
  >
    <canvas
      ref="canvasRef"
      class="signature-canvas"
      :class="{ 'is-design': isDesign, 'is-disabled': isDisabledOnly }"
      @mousedown.stop
      @click.stop
    />
    <span v-if="showPlaceholder" class="signature-placeholder">{{ placeholder }}</span>
    <el-button v-if="!isReadonlyOrDisabled" class="signature-clear-btn" size="small" @click="handleClear">清除</el-button>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, nextTick, watch } from "vue";
import SignaturePad from "signature_pad";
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

const emit = defineEmits(["update:modelValue"]);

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

const canvasRef = ref<HTMLCanvasElement>();
const isEmpty = ref(true);
let signaturePad: SignaturePad | null = null;

const isDesign = computed(() => props.mode === "design");

/** 是否处于只读或禁用状态（画布不接受笔迹） */
const isReadonlyOrDisabled = computed(() => {
  return componentProps.value.readonly === true || componentProps.value.disabled === true;
});

/** 是否显式禁用：只有真禁用才灰化，权限只读保持正常外观 */
const isDisabledOnly = computed(() => {
  return componentProps.value.disabled === true && componentProps.value.readonly !== true;
});

/** 画布宽度，默认 100% */
const canvasWidth = computed(() => componentProps.value.width ?? "100%");

/** 画布高度，默认 200px */
const canvasHeight = computed(() => componentProps.value.height ?? "200px");

/** 线条粗细，默认 2 */
const lineWidth = computed(() => componentProps.value.lineWidth ?? 2);

/** 线条颜色，默认 #000000 */
const lineColor = computed(() => componentProps.value.lineColor ?? "#000000");

/** 占位提示文字 */
const placeholder = computed(() => componentProps.value.placeholder ?? "请在此区域签名");

/** 是否显示占位提示（签名为空且配置了提示文字时显示） */
const showPlaceholder = computed(() => isEmpty.value && !!placeholder.value);

/** 画布容器尺寸样式 */
const containerSizeStyle = computed(() => ({
  width: canvasWidth.value,
  height: canvasHeight.value
}));

onMounted(async () => {
  // 等待下一帧，确保 canvas 在对话框/容器中已完成布局（有正确尺寸）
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

  // 初始化 SignaturePad，将 lineWidth 同时设为 minWidth/maxWidth 以获得一致粗细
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

  // 开始签名时触发事件
  signaturePad.addEventListener("beginStroke", () => {
    props.eventHandlers?.beginStroke?.();
  });

  // 签名结束时更新 modelValue 并触发事件
  signaturePad.addEventListener("endStroke", () => {
    if (!signaturePad) return;
    isEmpty.value = signaturePad.isEmpty();
    const dataUrl = signaturePad.isEmpty() ? "" : signaturePad.toDataURL("image/png");
    emit("update:modelValue", dataUrl);
    props.eventHandlers?.endStroke?.(dataUrl);
  });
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
  emit("update:modelValue", "");
  props.eventHandlers?.clear?.();
}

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
:deep(.el-form-item) {
  position: relative;
}

.signature-container {
  position: relative;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  overflow: hidden;
  background-color: var(--el-fill-color-blank);
}

.signature-canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: crosshair;
  touch-action: none;
}

.signature-canvas.is-design {
  pointer-events: none;
  cursor: default;
}
.signature-canvas.is-disabled {
  pointer-events: none;
  cursor: not-allowed;
}
.signature-container.is-disabled {
  background-color: var(--el-fill-color-light);
  cursor: not-allowed;
  opacity: 0.8;
}

.signature-placeholder {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  color: var(--el-text-color-placeholder);
  font-size: 14px;
  pointer-events: none;
  user-select: none;
}

.signature-clear-btn {
  position: absolute;
  bottom: 8px;
  right: 8px;
  z-index: 1;
}
</style>
