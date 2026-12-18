<template>
  <span class="openloom-qrcode" :style="rootStyle">
    <img v-if="dataUrl" :src="dataUrl" :width="size" :height="size" :alt="alt" />
    <span v-else-if="emptyText" class="openloom-qrcode__empty">{{ emptyText }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import QRCode from "qrcode";

defineOptions({ name: "QrCode" });

const props = withDefaults(
  defineProps<{
    /** 二维码内容 */
    content: string;
    /** 边长（像素） */
    size?: number;
    /** 前景色 */
    color?: string;
    /** 背景色 */
    bgColor?: string;
    /** 容错级别 */
    errorCorrectionLevel?: "L" | "M" | "Q" | "H";
    alt?: string;
    /** 内容为空时的占位文案，留空则不渲染 */
    emptyText?: string;
  }>(),
  {
    size: 128,
    color: "#000000",
    bgColor: "#ffffff",
    errorCorrectionLevel: "M",
    alt: "QR Code",
    emptyText: ""
  }
);

const dataUrl = ref("");

const rootStyle = computed(() => ({
  display: "inline-flex",
  width: `${props.size}px`,
  height: `${props.size}px`,
  alignItems: "center",
  justifyContent: "center"
}));

async function generate() {
  if (!props.content) {
    dataUrl.value = "";
    return;
  }
  try {
    dataUrl.value = await QRCode.toDataURL(props.content, {
      width: props.size,
      color: { dark: props.color, light: props.bgColor },
      errorCorrectionLevel: props.errorCorrectionLevel
    });
  } catch (error) {
    console.error("[QrCode] 生成失败", error);
    dataUrl.value = "";
  }
}

defineExpose({ toDataURL: () => dataUrl.value });

onMounted(generate);
watch(() => [props.content, props.size, props.color, props.bgColor, props.errorCorrectionLevel], generate);
</script>

<style scoped>
.openloom-qrcode__empty {
  color: #c0c4cc;
  font-size: 13px;
  font-style: italic;
}
</style>
