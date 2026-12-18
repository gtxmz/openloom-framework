import type { OnlineCompExample } from "./types";

const TREE_FILTER_TABS_SOURCE = `<template>
  <div class="tfts" :class="{ 'is-locked': locked }">
    <aside class="tfts__side">
      <div class="tfts__title">{{ title }}</div>
      <slot name="tree">
        <ul class="tfts__tree">
          <li
            v-for="node in treeData"
            :key="node.id"
            class="tfts__node"
            :class="{ 'is-active': node.id === activeNode }"
            @click="pickNode(node)"
          >
            {{ node.label }}
          </li>
        </ul>
        <div v-if="!treeData.length" class="tfts__empty">暂无筛选数据</div>
      </slot>
    </aside>
    <section class="tfts__main">
      <div class="tfts__bar">
        <div class="tfts__tabs">
          <button
            v-for="tab in tabs"
            :key="tab.value"
            type="button"
            class="tfts__tab"
            :class="{ 'is-active': tab.value === activeTab }"
            @click="pickTab(tab.value)"
          >
            {{ tab.label }}
          </button>
        </div>
        <div class="tfts__actions">
          <slot name="actions"></slot>
        </div>
      </div>
      <div class="tfts__content">
        <slot></slot>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";

defineOptions({ name: "OnlineTreeFilterTabs" });

const props = defineProps({
  title: { type: String, default: "筛选" },
  treeData: { type: Array, default: () => [] },
  tabs: { type: Array, default: () => [] },
  disabled: { type: Boolean, default: false },
  readonly: { type: Boolean, default: false }
});

const emit = defineEmits(["node-click", "tab-change"]);

const activeNode = ref(props.treeData[0]?.id ?? "");
const activeTab = ref(props.tabs[0]?.value ?? "");
const locked = computed(() => props.disabled || props.readonly);

function pickNode(node) {
  if (locked.value) return;
  activeNode.value = node.id;
  emit("node-click", node);
}

function pickTab(value) {
  if (locked.value) return;
  activeTab.value = value;
  emit("tab-change", value);
}

function refresh() {
  emit("tab-change", activeTab.value);
}

defineExpose({ refresh });
<\/script>

<style scoped>
.tfts {
  display: flex;
  gap: 12px;
  min-height: 220px;
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  overflow: hidden;
  background: #fff;
}
.tfts.is-locked {
  opacity: 0.75;
}
.tfts__side {
  width: 180px;
  flex-shrink: 0;
  padding: 10px;
  border-right: 1px solid #ebeef5;
  background: #fafafa;
}
.tfts__title {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}
.tfts__tree {
  margin: 0;
  padding: 0;
  list-style: none;
}
.tfts__node {
  padding: 6px 8px;
  border-radius: 4px;
  font-size: 13px;
  color: #606266;
  cursor: pointer;
}
.tfts__node:hover {
  background: #f0f2f5;
}
.tfts__node.is-active {
  background: #ecf5ff;
  color: #409eff;
  font-weight: 600;
}
.tfts__empty {
  padding: 16px 8px;
  font-size: 12px;
  color: #a8abb2;
  text-align: center;
}
.tfts__main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.tfts__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid #ebeef5;
}
.tfts__tabs {
  display: flex;
  gap: 4px;
}
.tfts__tab {
  padding: 4px 10px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: #606266;
  font-size: 13px;
  cursor: pointer;
}
.tfts__tab.is-active {
  background: #ecf5ff;
  color: #409eff;
  font-weight: 600;
}
.tfts__actions {
  display: flex;
  align-items: center;
  gap: 6px;
}
.tfts__content {
  flex: 1;
  padding: 12px;
  overflow: auto;
}
</style>
`;

const TREE_FILTER_TABS_META = JSON.stringify(
  {
    isContainer: true,
    platform: ["pc"],
    slots: [
      { key: "tree", label: "左侧树" },
      { key: "default", label: "内容区", default: true },
      { key: "actions", label: "操作区" }
    ],
    defaultSchema: {
      props: {
        title: "筛选",
        treeData: [
          { id: "all", label: "全部" },
          { id: "waiting", label: "待处理" },
          { id: "done", label: "已完成" }
        ],
        tabs: [
          { label: "全部", value: "all" },
          { label: "我负责的", value: "mine" }
        ]
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "筛选" },
      { name: "treeData", label: "树数据", type: "json", description: "数组，元素形如 { id, label }" },
      { name: "tabs", label: "页签", type: "json", description: "数组，元素形如 { label, value }" },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      { name: "node-click", label: "节点点击", description: "参数：节点对象 { id, label }" },
      { name: "tab-change", label: "页签切换", description: "参数：页签 value" }
    ],
    methods: [{ name: "refresh", label: "刷新", description: "按当前页签触发一次 tab-change" }]
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "tree-filter-tabs",
  name: "树筛选页签",
  code: "tree-filter-tabs",
  description: "左树右内容 + 顶部页签 + 操作区，三具名插槽；可作为 TreeFilterTabs 的在线组件等价实现。",
  meta: TREE_FILTER_TABS_META,
  sourcePc: TREE_FILTER_TABS_SOURCE,
  sourceMobile: ""
};

export default example;
