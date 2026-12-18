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
    <div class="plan-tree-picker">
      <van-nav-bar :title="title" left-text="取消" @click-left="close" />
      <van-search
        v-if="keywordEnabled"
        v-model="keyword"
        placeholder="输入关键字跨层搜索"
        @update:model-value="onKeywordChange"
      />
      <div v-if="!searching" class="plan-tree-crumbs">
        <span class="plan-tree-crumb" @click="backTo(-1)">{{ title }}</span>
        <span v-for="(item, index) in trail" :key="`${index}-${String(item.value)}`" class="plan-tree-crumb" @click="backTo(index)">
          <van-icon name="arrow" class="plan-tree-crumb-icon" />{{ item.label }}
        </span>
      </div>
      <div class="plan-tree-body">
        <van-loading v-if="loading" class="plan-tree-loading" />
        <template v-else>
          <van-empty v-if="!visibleRows.length" :description="searching ? '无匹配数据' : '暂无数据'" />
          <van-cell
            v-for="node in visibleRows"
            :key="`${node.path ?? ''}-${String(node.value)}`"
            :title="node.label"
            :label="node.path || undefined"
            :is-link="searching ? false : node.hasChildren !== false"
            clickable
            @click="onNodeClick(node)"
          >
            <template v-if="isSelected(node.value)" #value>
              <van-icon name="success" class="plan-tree-checked" />
            </template>
          </van-cell>
        </template>
      </div>
    </div>
  </van-popup>
</template>

<script setup lang="ts">
/**
 * 查询方案「层级 + 逐级加载」选项的移动端选择弹层。
 *
 * Vant 的 Cascader/TreeSelect 不支持按父节点懒加载（4.10.2 已核实），因此自建：
 * 面包屑记录下钻路径，当前层列表按需取子层；关键字搜索由后端跨层匹配并返回裁剪树，
 * 这里平铺展示命中节点（带祖先路径），点击即选中。
 */
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { VANT_Z_INDEX, resolveVantTeleportTarget } from "./vantLayer";

const props = withDefaults(
  defineProps<{
    /** 弹层显隐（v-model:show） */
    show: boolean;
    /** 标题（同时作为根层面包屑文案） */
    title?: string;
    /** 当前值 */
    modelValue?: any;
    /** 根层选项行（方案首拉结果） */
    rows?: BizDataLookupItem[];
    /** 方案是否声明支持关键字搜索 */
    keywordEnabled?: boolean;
    /** 取指定父节点的下一层 */
    loadChildren?: (parentValue: string | number) => Promise<BizDataLookupItem[]>;
    /** 跨层关键字搜索（返回裁剪树，空关键字回根层） */
    search?: (keyword: string) => Promise<BizDataLookupItem[]>;
  }>(),
  {
    title: "请选择",
    rows: () => [],
    keywordEnabled: false
  }
);

const emit = defineEmits<{
  "update:show": [value: boolean];
  confirm: [value: any];
}>();

/** 各层已加载数据（levels[levels.length - 1] 为当前层） */
const levels = ref<BizDataLookupItem[][]>([]);
/** 下钻路径（不含根层） */
const trail = ref<Array<{ value: any; label: string }>>([]);
const loading = ref(false);
const keyword = ref("");
const searching = ref(false);
const searchRows = ref<Array<{ value: any; label: string; path: string; hasChildren?: boolean }>>([]);

const currentRows = computed(() => levels.value[levels.value.length - 1] ?? []);

const visibleRows = computed(() => {
  if (searching.value) return searchRows.value;
  return currentRows.value.map(row => ({ value: row.value, label: row.label, path: "", hasChildren: row.hasChildren }));
});

function isSelected(value: any) {
  return props.modelValue !== undefined && props.modelValue !== null && String(props.modelValue) === String(value);
}

watch(
  () => props.show,
  show => {
    if (show) {
      keyword.value = "";
      searching.value = false;
      searchRows.value = [];
      trail.value = [];
      levels.value = [props.rows];
      return;
    }
    // 关闭时若处于搜索结果态，把方案的选项数据复位到根层，避免下次打开看到裁剪树
    if (searching.value) {
      searching.value = false;
      searchRows.value = [];
      props.search?.("");
    }
  }
);

// 根层异步到达（首拉未完成就打开弹层）时补上，下钻后不再覆盖
watch(
  () => props.rows,
  rows => {
    if (props.show && levels.value.length <= 1) levels.value = [rows];
  }
);

/** 返回指定层：-1 表示根层，其余为面包屑下标 */
function backTo(index: number) {
  levels.value = levels.value.slice(0, index + 2);
  trail.value = trail.value.slice(0, index + 1);
}

async function onNodeClick(node: { value: any; label: string; hasChildren?: boolean }) {
  if (searching.value || node.hasChildren === false || !props.loadChildren) {
    emit("confirm", node.value);
    emit("update:show", false);
    return;
  }
  loading.value = true;
  try {
    const children = await props.loadChildren(node.value);
    levels.value = [...levels.value, children];
    trail.value = [...trail.value, { value: node.value, label: node.label }];
  } finally {
    loading.value = false;
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null;

/** 关键字输入防抖：空串回根层，其余取后端裁剪树平铺展示 */
function onKeywordChange(value: string) {
  if (searchTimer) clearTimeout(searchTimer);
  const text = String(value ?? "").trim();
  searchTimer = setTimeout(async () => {
    if (!text) {
      searching.value = false;
      searchRows.value = [];
      trail.value = [];
      const rootRows = (await props.search?.("")) ?? props.rows;
      levels.value = [rootRows];
      return;
    }
    loading.value = true;
    try {
      const rows = (await props.search?.(text)) ?? [];
      searchRows.value = flattenWithPath(rows);
      searching.value = true;
    } finally {
      loading.value = false;
    }
  }, 300);
}

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
});

/** 裁剪树平铺为「祖先路径 + 命中节点」的列表 */
function flattenWithPath(
  rows: BizDataLookupItem[],
  parentPath: string = "",
  result: Array<{ value: any; label: string; path: string; hasChildren?: boolean }> = []
) {
  for (const row of rows || []) {
    result.push({ value: row.value, label: row.label, path: parentPath, hasChildren: row.hasChildren });
    if (row.children?.length) {
      flattenWithPath(row.children, parentPath ? `${parentPath} / ${row.label}` : String(row.label ?? ""), result);
    }
  }
  return result;
}

function close() {
  emit("update:show", false);
}

function onShowChange(value: boolean) {
  emit("update:show", value);
}
</script>

<style scoped>
.plan-tree-picker {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.plan-tree-crumbs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  padding: 4px 12px 8px;
  font-size: 12px;
  color: var(--van-gray-6, #969799);
}

.plan-tree-crumb {
  display: inline-flex;
  align-items: center;
  cursor: pointer;
}

.plan-tree-crumb-icon {
  margin: 0 2px 0 4px;
  font-size: 12px;
}

.plan-tree-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.plan-tree-loading {
  display: flex;
  justify-content: center;
  padding: 24px 0;
}

.plan-tree-checked {
  color: var(--van-primary-color, #1989fa);
}
</style>
