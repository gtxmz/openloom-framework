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
  <MobileUserPicker
    v-model:show="showPicker"
    :title="title"
    :multiple="isMultiple"
    :limit="numLimit"
    :model-value="modelValue"
    :comp-id="compId"
    :api-url="apiUrl"
    :allow-disabled-user="allowDisabledUser"
    :dept-ids="deptIds"
    :post-ids="postIds"
    :include-sub="includeSub"
    @confirm="onConfirm"
  />
</template>

<script setup lang="ts">
/**
 * 移动端人员选择渲染器（值形态与 PC 一致：limit=1 为 id 字符串，limit>1 为 id 数组）
 *
 * 搜索与筛选口径完全沿用 PC SelectUser（simpleList + 部门/岗位/含子部门 + 是否含停用用户）；
 * 回显走 listByIds 批量取名，名称缓存供展示与 onSelected 事件使用。
 */
import { computed, inject, onMounted, ref, watch } from "vue";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { isPermReadonly } from "./permReadonly";
import { buildRequiredAttrs } from "./fieldRules";
import { userApi } from "@/api/modules/platform/user";
import MobileUserPicker from "./MobileUserPicker.vue";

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

const p = computed(() => props.schema.props || {});
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

/** 必填星号与行内校验（点击类字段用 onChange，避免失焦即报错） */
const requiredAttrs = computed(() => buildRequiredAttrs(props.schema, { rules: true, trigger: "onChange" }));

const numLimit = computed(() => {
  const value = p.value.limit;
  return typeof value === "number" ? value : parseInt(value ?? 1) || 1;
});
const isMultiple = computed(() => numLimit.value > 1);
const placeholder = computed(() => p.value.placeholder ?? "请选择人员");
const title = computed(() => p.value.title || "选择人员");
const maxCollapseTags = computed(() => Math.max(Number(p.value.maxCollapseTags ?? 1), 1));
const compId = computed(() => p.value.compId ?? "");
const apiUrl = computed(() => p.value.apiUrl ?? "");
const allowDisabledUser = computed(() => !!p.value.allowDisabledUser);
const deptIds = computed<string[]>(() => (p.value.enableFilter ? p.value.deptIds ?? [] : []));
const postIds = computed<string[]>(() => (p.value.enableFilter ? p.value.postIds ?? [] : []));
const includeSub = computed(() => (p.value.enableFilter ? (p.value.includeSub ?? true) : true));
const isDisabled = computed(() => p.value.disabled === true || formDisabled.value);
/** 权限只读：不灰化，但弹层与清除均不可用 */
const permReadonly = computed(() => isPermReadonly(p.value, formDisabled.value));
const isInteractionBlocked = computed(() => isDisabled.value || permReadonly.value);

const showPicker = ref(false);
/** id → 人员信息缓存（回显名称 + onSelected 事件载荷） */
const userCache = ref<Record<string, SimpleUserType>>({});

const selectedIds = computed<string[]>(() => {
  const v = props.modelValue;
  if (Array.isArray(v)) return v.filter(Boolean);
  return v ? [v] : [];
});

/** 缺失姓名的人员批量取名（不重复请求已缓存 id） */
async function hydrate(ids: string[]) {
  const missing = ids.filter(id => !userCache.value[id]?.name);
  if (!missing.length) return;
  try {
    const { data } = await userApi().getUserListByIds(missing, compId.value);
    const next = { ...userCache.value };
    for (const user of data || []) next[user.id] = user;
    userCache.value = next;
  } catch {
    // 取名失败保留 id 占位展示，错误由全局拦截统一提示
  }
}

onMounted(() => hydrate(selectedIds.value));
watch(selectedIds, ids => hydrate(ids), { deep: true });

const displayText = computed(() => {
  const names = selectedIds.value.map(id => userCache.value[id]?.name || id);
  if (!names.length) return "";
  if (names.length <= maxCollapseTags.value) return names.join("、");
  return `${names.slice(0, maxCollapseTags.value).join("、")} +${names.length - maxCollapseTags.value}`;
});

const canClear = computed(() => !isInteractionBlocked.value && selectedIds.value.length > 0);

function openPicker() {
  if (isDesign.value || isInteractionBlocked.value) return;
  showPicker.value = true;
  props.eventHandlers?.["visible-change"]?.(true);
}

function onConfirm(value: string | string[]) {
  const ids = Array.isArray(value) ? value : value ? [value] : [];
  emit("update:modelValue", value);
  props.eventHandlers?.change?.(value);
  // 与 PC 一致：选择后抛出人员明细（按当前 id 顺序）
  props.eventHandlers?.onSelected?.(ids.map(id => userCache.value[id] ?? { id, name: "" }));
}

function onClear() {
  const value = isMultiple.value ? [] : "";
  emit("update:modelValue", value);
  props.eventHandlers?.clear?.();
  props.eventHandlers?.change?.(value);
  props.eventHandlers?.onSelected?.([]);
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
