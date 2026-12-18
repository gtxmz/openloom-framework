<template>
  <van-address-edit
    :area-list="areaList"
    :show-area="schema.props?.showArea !== false"
    :show-detail="schema.props?.showDetail !== false"
    :show-delete="!!schema.props?.showDelete"
    :show-set-default="!!schema.props?.showSetDefault"
    :disable-area="!!schema.props?.disableArea"
    :save-button-text="schema.props?.saveButtonText || undefined"
    :delete-button-text="schema.props?.deleteButtonText || undefined"
    :detail-maxlength="schema.props?.detailMaxlength || undefined"
    :area-placeholder="schema.props?.areaPlaceholder || undefined"
    :area-columns-placeholder="areaColumnsPlaceholder"
    :style="rootStyle"
    @save="onSave"
    @delete="onDelete"
  />
</template>

<script setup lang="ts">
import { computed } from "vue";
import { areaList } from "@vant/area-data";
import type { ComponentSchema } from "../../types";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// 设计模式下禁用交互（画布仅展示样式，点击用于选中组件）
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

const areaColumnsPlaceholder = computed(() => {
  const v = props.schema.props?.areaColumnsPlaceholder;
  if (!Array.isArray(v)) return [];
  return v.map(String).filter(Boolean);
});

function onSave(addressInfo: any) {
  if (isDesign.value) return;
  props.eventHandlers?.save?.(addressInfo);
}

function onDelete(addressInfo: any) {
  if (isDesign.value) return;
  props.eventHandlers?.delete?.(addressInfo);
}
</script>
