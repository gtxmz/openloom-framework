<template>
  <span class="openloom-barcode">
    <svg ref="svgRef" />
  </span>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import JsBarcode from "jsbarcode";

defineOptions({ name: "Barcode" });

const props = withDefaults(
  defineProps<{
    /** 条码内容 */
    content: string;
    /** 条码格式，如 CODE128 / EAN13 / CODE39 */
    format?: string;
    /** 单条线宽 */
    width?: number;
    height?: number;
    displayValue?: boolean;
    fontSize?: number;
    lineColor?: string;
    background?: string;
  }>(),
  {
    format: "CODE128",
    width: 2,
    height: 100,
    displayValue: true,
    fontSize: 16,
    lineColor: "#000000",
    background: "#ffffff"
  }
);

const svgRef = ref<SVGSVGElement>();

function render() {
  if (!svgRef.value || !props.content) return;
  try {
    JsBarcode(svgRef.value, props.content, {
      format: props.format,
      width: props.width,
      height: props.height,
      displayValue: props.displayValue,
      fontSize: props.fontSize,
      lineColor: props.lineColor,
      background: props.background
    });
  } catch (error) {
    console.error("[Barcode] 生成失败", error);
  }
}

onMounted(render);
watch(
  () => [props.content, props.format, props.width, props.height, props.displayValue, props.fontSize, props.lineColor, props.background],
  render
);
</script>

<style scoped>
.openloom-barcode {
  display: inline-block;
}

.openloom-barcode svg {
  display: block;
}
</style>
