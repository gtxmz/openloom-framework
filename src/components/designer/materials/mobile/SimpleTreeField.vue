<template>
  <van-field
    :label="schema.label"
    :name="schema.field"
    readonly
    is-link
    v-bind="requiredAttrs"
    :model-value="displayText"
    :placeholder="placeholder"
    :disabled="isDisabled"
    :class="{ 'openloom-perm-readonly': permReadonly }"
    :style="rootStyle"
    @click="openPicker"
  >
    <template v-if="canClear" #right-icon>
      <van-icon name="clear" class="field-clear-icon" @click.stop="onClear" />
    </template>
  </van-field>
  <MobileTreePicker
    v-model:show="showPicker"
    :title="title"
    :tree="tree"
    :loading="loading"
    :multiple="isMultiple"
    :limit="multipleLimit"
    :model-value="modelValue"
    @confirm="onConfirm"
  />
</template>

<script setup lang="ts">
/**
 * 移动端部门 / 岗位字段的通用实现（Vant 外壳 + 树选择弹层）。
 *
 * 值形态与 PC 一致：单选 id 字符串、多选 id 数组；显示名称由 getSimpleTree 一次性取树后本地解析
 * （部门、岗位都没有按 id 查名接口）。SelectDeptRenderer / SelectPostRenderer 只负责提供各自的数据源。
 */
import { computed, inject, onMounted, ref } from "vue";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { buildRequiredAttrs } from "./fieldRules";
import { isPermReadonly } from "./permReadonly";
import { findSimpleTreeLabel } from "./treeUtils";
import MobileTreePicker from "./MobileTreePicker.vue";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
  /** 数据源加载器（部门或岗位树） */
  loadTree: (compId?: string) => Promise<SimpleTreeType[]>;
}>();

const emit = defineEmits(["update:modelValue"]);

const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);

const p = computed(() => props.schema.props || {});
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

/** 必填星号与行内校验（点击类字段用 onChange，避免失焦即报错） */
const requiredAttrs = computed(() => buildRequiredAttrs(props.schema, { rules: true, trigger: "onChange" }));

const isMultiple = computed(() => !!p.value.multiple);
const multipleLimit = computed(() => Number(p.value.multipleLimit) || 0);
const placeholder = computed(() => p.value.placeholder ?? "请选择");
const title = computed(() => p.value.title || (isMultiple.value ? "请选择（可多选）" : "请选择"));
const maxCollapseTags = computed(() => Math.max(Number(p.value.maxCollapseTags ?? 1), 1));
const isDisabled = computed(() => p.value.disabled === true || formDisabled.value);
/** 权限只读：不灰化，弹层与清除均不可用 */
const permReadonly = computed(() => isPermReadonly(p.value, formDisabled.value));
const isInteractionBlocked = computed(() => isDisabled.value || permReadonly.value);

const showPicker = ref(false);
const loading = ref(false);
const tree = ref<SimpleTreeType[]>([]);

/** 取树后本地按 id 解析名称；只成功加载一次，避免每次打开弹层都请求 */
async function ensureTree() {
  if (tree.value.length || loading.value) return;
  loading.value = true;
  try {
    tree.value = (await props.loadTree(p.value.compId)) || [];
  } catch {
    tree.value = [];
  } finally {
    loading.value = false;
  }
}

onMounted(ensureTree);

const selectedIds = computed<string[]>(() => {
  const v = props.modelValue;
  if (Array.isArray(v)) return v.filter(Boolean);
  return v ? [v] : [];
});

/** 已选展示：受 maxCollapseTags 限制，超出部分只显示数量 */
const displayText = computed(() => {
  const labels = selectedIds.value.map(id => findSimpleTreeLabel(tree.value, id) ?? id);
  if (labels.length <= maxCollapseTags.value) return labels.join("、");
  return `${labels.slice(0, maxCollapseTags.value).join("、")} +${labels.length - maxCollapseTags.value}`;
});

const canClear = computed(() => !isInteractionBlocked.value && selectedIds.value.length > 0);

function openPicker() {
  if (isDesign.value || isInteractionBlocked.value) return;
  ensureTree();
  showPicker.value = true;
  props.eventHandlers?.["visible-change"]?.(true);
}

function onConfirm(value: string | string[]) {
  emit("update:modelValue", value);
  props.eventHandlers?.change?.(value);
}

function onClear() {
  const value = isMultiple.value ? [] : "";
  emit("update:modelValue", value);
  props.eventHandlers?.clear?.();
  props.eventHandlers?.change?.(value);
}

/** 获取当前选中项名称（供 api.callMethod 调用） */
function selectedLabel() {
  return displayText.value;
}

defineExpose({ selectedLabel });
</script>

<style scoped>
.field-clear-icon {
  color: var(--van-gray-5, #c8c9cc);
  font-size: 16px;
}
</style>
