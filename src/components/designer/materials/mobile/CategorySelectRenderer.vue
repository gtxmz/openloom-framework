<template>
  <div :class="{ 'openloom-perm-readonly': permReadonly }" :style="rootStyle">
    <van-tree-select
      v-model:active-id="selectedId"
      v-model:main-active-index="activeIndex"
      :items="options"
      :height="height"
      :selected-icon="schema.props?.selectedIcon || undefined"
      @click-item="onClickItem"
      @click-nav="onClickNav"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, inject } from "vue";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { isPermReadonly } from "./permReadonly";

interface TreeOption {
  text: string;
  children?: { id: any; text: string }[];
}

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

const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);
const isDisabled = computed(() => !!props.schema.props?.disabled || formDisabled.value);
/** 权限只读：保持正常外观，但分类与子项点击都不生效 */
const permReadonly = computed(() => isPermReadonly(props.schema.props, formDisabled.value));

const options = computed<TreeOption[]>(() => props.schema.props?.options || []);
const height = computed(() => props.schema.props?.height || "300px");

/** 右侧选中的子项 id（组件值） */
const selectedId = ref<any>(props.modelValue);
/** 左侧激活的分类下标 */
const activeIndex = ref(0);

watch(
  () => props.modelValue,
  val => {
    if (val !== selectedId.value) selectedId.value = val;
  }
);

/** 点击右侧子项（Vant 通过 v-model:active-id 更新 selectedId） */
function onClickItem(item: any) {
  if (isDesign.value || isDisabled.value || permReadonly.value) return;
  emit("update:modelValue", item.id);
  // 查找所属分类名称供事件使用
  const category = options.value.find(c => c.children?.some(child => child.id === item.id));
  props.eventHandlers?.change?.(item.id, category?.text || "");
}

/** 点击左侧分类导航 */
function onClickNav(index: number) {
  if (isDesign.value) return;
  props.eventHandlers?.clickNav?.(index);
}
</script>
