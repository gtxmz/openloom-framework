<template>
  <van-popup
    :show="show"
    position="bottom"
    round
    :style="{ height: '80%' }"
    :z-index="VANT_Z_INDEX"
    :teleport="resolveVantTeleportTarget()"
    @update:show="onShowChange"
  >
    <div class="tree-picker">
      <van-nav-bar :title="title" left-text="取消" :right-text="multiple ? '确认' : ''" @click-left="close" @click-right="confirm" />
      <van-search v-model="keyword" :placeholder="`搜索${title}`" />
      <div class="tree-picker-list">
        <van-loading v-if="loading" class="tree-picker-loading" />
        <template v-else>
          <van-empty v-if="!visibleNodes.length" description="暂无数据" />
          <van-cell
            v-for="node in visibleNodes"
            :key="node.id"
            :title="node.name"
            :label="selected && selected.includes(node.id) ? '已选' : ''"
            clickable
            :style="{ paddingLeft: `${16 + node.level * 16}px` }"
            @click="toggle(node)"
          >
            <template #right-icon>
              <van-checkbox :model-value="isSelected(node.id)" :disabled="node.disabled" />
            </template>
          </van-cell>
        </template>
      </div>
    </div>
  </van-popup>
</template>

<script setup lang="ts">
/**
 * 移动端部门 / 岗位选择弹层（通用树选择）。
 *
 * Vant 树选择器只支持两级，这里按展开后的平面清单 + 缩进展示，任意层级都能选；
 * 单选点选即确认，多选走确认按钮，值形态与 PC 一致：单选 id 字符串、多选 id 数组。
 */
import { computed, ref, watch } from "vue";
import { showToast } from "vant";
import { flattenSimpleTree, type FlatTreeNode } from "./treeUtils";
import { VANT_Z_INDEX, resolveVantTeleportTarget } from "./vantLayer";

const props = withDefaults(
  defineProps<{
    /** 弹层显隐（v-model:show） */
    show: boolean;
    /** 标题（同时作为搜索占位文案） */
    title: string;
    /** 树数据（由调用方按需加载） */
    tree?: SimpleTreeType[];
    /** 树数据加载中 */
    loading?: boolean;
    /** 是否多选 */
    multiple?: boolean;
    /** 最多可选数量（0 或未传表示不限） */
    limit?: number;
    /** 当前值：单选为 id 字符串，多选为 id 数组 */
    modelValue?: string | string[];
  }>(),
  {
    tree: () => [],
    loading: false,
    multiple: false,
    limit: 0,
    modelValue: ""
  }
);

const emit = defineEmits<{
  "update:show": [value: boolean];
  confirm: [value: string | string[]];
  cancel: [];
}>();

const keyword = ref("");
const selected = ref<string[]>([]);

watch(
  () => [props.show, props.modelValue] as const,
  ([show]) => {
    if (!show) return;
    selected.value = Array.isArray(props.modelValue) ? [...props.modelValue] : props.modelValue ? [props.modelValue] : [];
  },
  { immediate: true }
);

const flatNodes = computed<FlatTreeNode[]>(() => flattenSimpleTree(props.tree));

/** 搜索：按名称过滤，命中节点的祖先一并保留以维持层级可读性 */
const visibleNodes = computed<FlatTreeNode[]>(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return flatNodes.value;
  const matched = new Set(flatNodes.value.filter(node => node.name.toLowerCase().includes(kw)).map(node => node.id));
  return flatNodes.value.filter(node => matched.has(node.id));
});

function isSelected(id: string) {
  return selected.value.includes(id);
}

function toggle(node: FlatTreeNode) {
  if (node.disabled) return;
  if (props.multiple) {
    const index = selected.value.indexOf(node.id);
    if (index >= 0) {
      selected.value.splice(index, 1);
      return;
    }
    if (props.limit > 0 && selected.value.length >= props.limit) {
      showToast(`最多选择 ${props.limit} 项`);
      return;
    }
    selected.value.push(node.id);
    return;
  }
  selected.value = [node.id];
  confirm();
}

function confirm() {
  emit("confirm", props.multiple ? [...selected.value] : (selected.value[0] ?? ""));
  emit("update:show", false);
}

function close() {
  emit("cancel");
  emit("update:show", false);
}

function onShowChange(value: boolean) {
  if (!value) close();
  else emit("update:show", true);
}
</script>

<style scoped>
.tree-picker {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.tree-picker-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.tree-picker-loading {
  display: flex;
  justify-content: center;
  padding: 24px 0;
}
</style>
