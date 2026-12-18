<template>
  <div
    class="otp-wrapper"
    :class="{ 'is-disabled': isDisabled, 'openloom-perm-readonly': permReadonly }"
    :style="rootStyle"
  >
    <div v-if="showLabel" class="otp-label">
      <span v-if="required" class="otp-required">*</span>{{ schema.label }}{{ formColon ? ":" : "" }}
    </div>
    <div class="otp-boxes">
      <span
        v-for="(char, index) in slots"
        :key="index"
        class="otp-box"
        :class="{ 'is-active': index === activeIndex, 'is-filled': !!char }"
        >{{ char }}</span
      >
      <!-- 透明输入层覆盖在方框上：点击任意位置即聚焦，值仍为整串字符串（与 PC 一致） -->
      <input
        ref="inputRef"
        class="otp-input"
        type="text"
        :inputmode="inputmode"
        :maxlength="length"
        :disabled="isBlocked"
        :value="modelValue ?? ''"
        @input="onInput"
        @blur="props.eventHandlers?.blur?.()"
        @focus="props.eventHandlers?.focus?.()"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 移动端一次性密码渲染器（值形态与 PC 一致：字符串）
 */
import { computed, inject, ref } from "vue";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY, MOBILE_FORM_COLON_KEY } from "./formContext";
import { isPermReadonly } from "./permReadonly";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);
const formColon = inject(
  MOBILE_FORM_COLON_KEY,
  computed(() => false)
);

const p = computed(() => props.schema.props || {});
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));
const isDisabled = computed(() => p.value.disabled === true || formDisabled.value);
/** 权限只读：透明输入层无 readonly 模拟，置 disabled 保证不可输入，外观由只读皮肤还原 */
const permReadonly = computed(() => isPermReadonly(p.value, formDisabled.value));
const isBlocked = computed(() => isDisabled.value || permReadonly.value);
const showLabel = computed(() => p.value.showLabel !== false);
const required = computed(() => !!p.value.required);
const length = computed(() => Math.min(Math.max(Number(p.value.length) || 6, 1), 10));
const mask = computed(() => !!p.value.mask);
const inputmode = computed(() => (p.value.otpType === "text" ? "text" : "numeric"));

const value = computed<string>(() => (props.modelValue === undefined || props.modelValue === null ? "" : String(props.modelValue)));

/** 每个方框展示的字符：密码模式下非空位显示圆点 */
const slots = computed(() => {
  return Array.from({ length: length.value }, (_, index) => {
    const char = value.value[index] || "";
    if (!char) return "";
    return mask.value ? "●" : char;
  });
});

/** 当前输入位（已满时不高亮） */
const activeIndex = computed(() => (value.value.length >= length.value ? -1 : value.value.length));

const inputRef = ref<HTMLInputElement>();

function onInput(event: Event) {
  const raw = (event.target as HTMLInputElement).value ?? "";
  const filtered = p.value.otpType === "text" ? raw : raw.replace(/\D/g, "");
  const next = filtered.slice(0, length.value);
  // 受控回写：过滤/截断后同步 input，避免显示与值不一致
  if (inputRef.value && inputRef.value.value !== next) inputRef.value.value = next;
  emit("update:modelValue", next);
  props.eventHandlers?.input?.(next);
  props.eventHandlers?.change?.(next);
}

function focus() {
  inputRef.value?.focus();
}
function blur() {
  inputRef.value?.blur();
}

defineExpose({ focus, blur });
</script>

<style scoped>
.otp-wrapper {
  padding: 10px 16px;
}

.otp-wrapper.is-disabled {
  opacity: 0.6;
}

.otp-label {
  margin-bottom: 8px;
  font-size: 14px;
  color: var(--van-text-color, #323233);
}

.otp-required {
  margin-right: 2px;
  color: var(--van-danger-color, #ee0a24);
}

.otp-boxes {
  position: relative;
  display: flex;
  gap: 8px;
}

.otp-box {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  height: 44px;
  border: 1px solid var(--van-border-color, #ebedf0);
  border-radius: 6px;
  font-size: 20px;
  color: var(--van-text-color, #323233);
  background: var(--van-background-2, #fff);
}

.otp-box.is-active {
  border-color: var(--van-primary-color, #1989fa);
}

.otp-input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: none;
  outline: none;
  opacity: 0;
  font-size: 16px;
  background: transparent;
}
</style>
