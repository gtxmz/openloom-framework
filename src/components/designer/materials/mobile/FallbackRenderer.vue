<template>
  <van-field
    v-if="hasField"
    :label="schema.label"
    :name="schema.field"
    readonly
    :model-value="displayValue"
    placeholder="--"
    :style="rootStyle"
  >
    <template #extra>
      <span class="fallback-hint">不支持移动端编辑</span>
    </template>
  </van-field>
  <div v-else class="fallback-block" :style="rootStyle">
    <van-icon name="info-o" />
    <span>「{{ schema.label || schema.type }}」暂不支持移动端展示</span>
  </div>
</template>

<script setup lang="ts">
/**
 * 移动端兜底渲染器（PC-only 控件的只读降级）
 *
 * 移动端不注册 Element Plus，因此没有移动渲染器、也不在安全白名单内的 PC 渲染器
 * 由本组件兜底：有字段绑定则只读展示格式化后的值并标注"不支持移动端编辑"，
 * 无字段（纯布局/交互类）则给一条明确提示，避免出现空白壳。
 */
import { computed } from "vue";
import type { ComponentSchema } from "../../types";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

const hasField = computed(() => !!props.schema.field);

/** 值格式化：数组逐项、布尔转是/否、HTML 去标签、对象转 JSON 并截断 */
const displayValue = computed(() => {
  const v = props.modelValue;
  if (v === undefined || v === null || v === "") return "";
  if (typeof v === "boolean") return v ? "是" : "否";
  if (Array.isArray(v)) {
    const text = v.map(item => formatScalar(item)).join("、");
    return text;
  }
  return formatScalar(v);
});

function formatScalar(value: any): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "object") {
    const text = JSON.stringify(value);
    return text.length > 60 ? `${text.slice(0, 60)}…` : text;
  }
  const text = String(value);
  if (/<[a-z][\s\S]*>/i.test(text)) return text.replace(/<[^>]*>/g, "").trim() || "--";
  return text;
}
</script>

<style scoped>
.fallback-hint {
  font-size: 12px;
  color: var(--van-gray-5, #c8c9cc);
  white-space: nowrap;
}

.fallback-block {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 8px 12px;
  padding: 10px 12px;
  border-radius: 6px;
  background: var(--van-gray-1, #f7f8fa);
  color: var(--van-gray-6, #969799);
  font-size: 13px;
}
</style>
