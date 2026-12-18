<template>
  <van-button v-bind="bindProps" v-on="eventHandlers" :style="rootStyle" @click="$emit('click')">
    {{ buttonText }}
  </van-button>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ButtonSize } from "vant";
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

defineEmits(["click"]);

const buttonText = computed(() => props.schema.props?.text || "按钮");

/**
 * schema 的 size 使用 Element Plus 命名（large/default/small），需映射到 van-button 的有效取值：
 * default → normal；未命中时兜底 normal —— van-button 的水平 padding 仅由 normal/small/mini
 * 修饰类提供，传入无效值会退回基类的 padding:0 导致文字贴边
 */
const VAN_SIZE_MAP: Record<string, ButtonSize> = { large: "large", default: "normal", small: "small" };

const bindProps = computed(() => {
  const p = props.schema.props || {};
  return {
    type: p.type || "default",
    size: VAN_SIZE_MAP[p.size] || "normal",
    disabled: p.disabled,
    block: p.block,
    round: p.round,
    plain: p.plain,
    // 支持 api.setLoading 的运行时 loading 状态（van-button 原生支持 loading）
    loading: p.loading
  };
});
</script>
