<template>
  <div class="barcode-renderer" :style="[schema.style || {}, style]">
    <svg ref="svgRef" />
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed, onMounted, onUpdated } from "vue";
import type { ComponentSchema } from "../../types";
import JsBarcode from "jsbarcode";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

const svgRef = ref<SVGSVGElement>();

const content = computed(() => props.modelValue ?? props.schema.props?.content ?? "1234567890");
const format = computed(() => props.schema.props?.format ?? "CODE128");
const width = computed(() => props.schema.props?.width ?? 2);
const height = computed(() => props.schema.props?.height ?? 100);
const displayValue = computed(() => props.schema.props?.displayValue ?? true);
const fontSize = computed(() => props.schema.props?.fontSize ?? 16);
const lineColor = computed(() => props.schema.props?.lineColor ?? "#000000");
const background = computed(() => props.schema.props?.background ?? "#ffffff");

function renderBarcode() {
  if (!svgRef.value || !content.value) return;
  try {
    JsBarcode(svgRef.value, content.value, {
      format: format.value,
      width: width.value,
      height: height.value,
      displayValue: displayValue.value,
      fontSize: fontSize.value,
      lineColor: lineColor.value,
      background: background.value
    });
  } catch (e) {
    console.error("Barcode generation failed:", e);
  }
}

watch([content, format, width, height, displayValue, fontSize, lineColor, background], renderBarcode);
onMounted(renderBarcode);
onUpdated(renderBarcode);
</script>

<style scoped>
.barcode-renderer {
  display: inline-block;
  min-height: 24px;
}

.barcode-renderer svg {
  display: block;
}
</style>
