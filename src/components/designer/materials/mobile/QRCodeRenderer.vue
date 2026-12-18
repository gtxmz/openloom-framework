<template>
  <div class="mobile-qrcode" :style="rootStyle">
    <span v-if="isEmpty && mode === 'design'" class="empty-placeholder">请输入二维码内容</span>
    <img v-else :src="dataUrl" :width="size" :height="size" alt="QR Code" />
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed, onMounted } from "vue";
import QRCode from "qrcode";
import type { ComponentSchema } from "../../types";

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

const dataUrl = ref("");

const content = computed(() => props.modelValue ?? props.schema.props?.content ?? "");
const size = computed(() => props.schema.props?.size ?? 128);
const color = computed(() => props.schema.props?.color ?? "#000000");
const bgColor = computed(() => props.schema.props?.bgColor ?? "#ffffff");
const errorCorrectionLevel = computed(() => props.schema.props?.errorCorrectionLevel ?? "M");
const isEmpty = computed(() => !content.value);

async function generateQRCode() {
  if (!content.value) {
    dataUrl.value = "";
    return;
  }
  try {
    dataUrl.value = await QRCode.toDataURL(content.value, {
      width: size.value,
      color: {
        dark: color.value,
        light: bgColor.value
      },
      errorCorrectionLevel: errorCorrectionLevel.value as "L" | "M" | "Q" | "H"
    });
  } catch (e) {
    console.error("QRCode generation failed:", e);
  }
}

watch([content, size, color, bgColor, errorCorrectionLevel], generateQRCode);
onMounted(generateQRCode);
</script>

<style scoped>
.mobile-qrcode {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 24px;
}

.empty-placeholder {
  color: #c0c4cc;
  font-style: italic;
  font-size: 14px;
}
</style>
