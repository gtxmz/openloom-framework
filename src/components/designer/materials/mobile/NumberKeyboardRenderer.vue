<template>
  <!-- 样式对齐输入框：点击后弹出虚拟数字键盘；密码模式下以●掩码展示（组件值仍为真实内容） -->
  <van-field
    :model-value="displayValue"
    :label="schema.label"
    :name="schema.field"
    :placeholder="schema.props?.placeholder ?? '请输入'"
    readonly
    :disabled="isDisabled"
    :class="{ 'openloom-perm-readonly': permReadonly }"
    :style="rootStyle"
    @click="openKeyboard"
  />
  <!-- van-number-keyboard 自带弹层，直接使用 v-model:show 控制；
       预览时 teleport 到手机框内，与 Toast/Dialog 保持一致 -->
  <van-number-keyboard
    ref="keyboardRef"
    v-model="inputValue"
    v-model:show="show"
    :title="schema.props?.title || undefined"
    :theme="schema.props?.theme || 'default'"
    :extra-key="extraKey"
    :maxlength="maxlength"
    :random-key-order="!!schema.props?.randomKeyOrder"
    :close-button-text="schema.props?.closeButtonText || undefined"
    :delete-button-text="schema.props?.deleteButtonText || undefined"
    :show-delete-key="schema.props?.showDeleteKey !== false"
    :blur-on-close="schema.props?.blurOnClose !== false"
    :hide-on-click-outside="schema.props?.hideOnClickOutside !== false"
    :safe-area-inset-bottom="schema.props?.safeAreaInsetBottom !== false"
    :transition="schema.props?.transition !== false"
    :teleport="keyboardTeleport"
    @input="onKeyInput"
    @delete="onDelete"
    @blur="onBlur"
    @close="onClose"
    @show="onShow"
    @hide="onHide"
  />
</template>

<script setup lang="ts">
import { ref, computed, watch, inject } from "vue";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { isPermReadonly } from "./permReadonly";
import { resolveVantTeleport } from "./vantLayer";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

// 设计模式下禁用交互（画布仅展示样式，点击用于选中组件）
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

const show = ref(false);
const keyboardRef = ref<InstanceType<any> | null>(null);
const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);
const isDisabled = computed(() => !!props.schema.props?.disabled || formDisabled.value);
/** 权限只读：正常外观，但键盘不弹出 */
const permReadonly = computed(() => isPermReadonly(props.schema.props, formDisabled.value));

/** 桌面浏览器预览时键盘挂载到手机框内（配合手机框 transform 成为 fixed 包含块），真机运行时回退默认 body */
const keyboardTeleport = computed(() => resolveVantTeleport());

const maxlength = computed(() => Number(props.schema.props?.maxlength) || undefined);

/**
 * 额外按键：idCard 表示身份证号末位 X；
 * 以 "[" 开头视为 JSON 数组（多个按键，如 ["00", "."]），否则为单个按键字符串
 */
const extraKey = computed<string | string[]>(() => {
  const key = props.schema.props?.extraKey || "";
  if (key === "idCard") return "X";
  if (typeof key === "string" && key.startsWith("[")) {
    try {
      const arr = JSON.parse(key);
      if (Array.isArray(arr)) return arr.map(String);
    } catch {
      /* 解析失败按原字符串处理 */
    }
  }
  return key;
});

/** 组件值为键盘输入的字符串（null/undefined 均视为空串，避免 String(undefined) 显示 "undefined"） */
const inputValue = ref<string>(props.modelValue === null ? "" : String(props.modelValue));

/** 密码模式：输入框以●掩码展示，真实值不变（Vant 数字键盘无原生密码支持，在此层实现） */
const passwordMode = computed(() => !!props.schema.props?.passwordMode);
const displayValue = computed(() => (passwordMode.value ? "●".repeat(inputValue.value.length) : inputValue.value));

watch(
  () => props.modelValue,
  val => {
    const str = val === null ? "" : String(val);
    if (str !== inputValue.value) inputValue.value = str;
  }
);

watch(inputValue, val => {
  emit("update:modelValue", val);
});

function openKeyboard() {
  if (isDesign.value || isDisabled.value) return;
  show.value = true;
}

function onKeyInput(key: string) {
  props.eventHandlers?.input?.(key);
}

function onDelete() {
  props.eventHandlers?.delete?.();
}

function onBlur() {
  props.eventHandlers?.blur?.();
}

function onClose() {
  props.eventHandlers?.close?.();
}

function onShow() {
  props.eventHandlers?.show?.();
}

function onHide() {
  props.eventHandlers?.hide?.();
}

/**
 * Vant 键盘按键仅监听 touchstart/touchend（NumberKeyboardKey），桌面浏览器鼠标点击不会触发 touch 事件，
 * 导致按键无响应。这里在键盘根元素上补充鼠标点击捕获，模拟按键行为（真实触屏由 touch 链路处理，不重复触发）
 */
function pressKeyByKey(text: any, type: string) {
  if (text === "") {
    // 空按键：额外键收起键盘（与 Vant 内部逻辑一致）
    if (type === "extra") show.value = false;
    return;
  }
  if (type === "delete") {
    inputValue.value = inputValue.value.slice(0, inputValue.value.length - 1);
    props.eventHandlers?.delete?.();
    return;
  }
  if (type === "close") {
    show.value = false;
    props.eventHandlers?.close?.();
    return;
  }
  if (maxlength.value !== undefined && inputValue.value.length >= maxlength.value) return;
  inputValue.value += String(text);
  props.eventHandlers?.input?.(String(text));
}

watch(show, val => {
  if (!val) return;
  requestAnimationFrame(() => {
    const el = keyboardRef.value?.$el as HTMLElement | undefined;
    if (!el || el.dataset.desktopBound === "1") return;
    el.dataset.desktopBound = "1";
    // 记录最近一次触摸时间：触屏设备上 click 由 touch 合成，touchend 已完成按键处理，需跳过避免重复输入
    let lastTouchTime = 0;
    el.addEventListener(
      "touchstart",
      () => {
        lastTouchTime = Date.now();
      },
      { capture: true, passive: true }
    );
    el.addEventListener("click", e => {
      if (Date.now() - lastTouchTime < 800) return;
      const keyEl = (e.target as HTMLElement).closest(".van-key") as HTMLElement | null;
      if (!keyEl) return;
      e.stopPropagation();
      // 侧边栏（custom 风格）中非删除键为"完成/关闭"键（Vant 未加 close 类名，按容器判断）
      const type = keyEl.classList.contains("van-key--delete")
        ? "delete"
        : keyEl.closest(".van-number-keyboard__sidebar")
          ? "close"
          : keyEl.classList.contains("van-key--extra")
            ? "extra"
            : "";
      const text = keyEl.textContent ?? "";
      pressKeyByKey(text, type);
    });
  });
});
</script>
