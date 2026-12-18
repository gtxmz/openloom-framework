import type { OnlineCompExample } from "./types";

const MOBILE_CARD_LIST_SOURCE = `<template>
  <van-pull-refresh v-model="refreshing" @refresh="onRefresh">
    <div class="m-card-list">
      <div v-if="title" class="m-card-list__title">{{ title }}</div>
      <van-list v-model:loading="loading" :finished="finished" finished-text="没有更多了" @load="onLoad">
        <div v-for="item in visibleItems" :key="item.id" class="m-card" @click="handleClick(item)">
          <div class="m-card__main">
            <div class="m-card__name">{{ item.name }}</div>
            <div class="m-card__desc">{{ item.desc }}</div>
          </div>
          <van-tag :type="item.done ? 'success' : 'warning'">{{ item.done ? "已完成" : "进行中" }}</van-tag>
        </div>
        <van-empty v-if="!items.length" description="暂无数据" />
      </van-list>
    </div>
  </van-pull-refresh>
</template>

<script setup>
import { computed, ref } from "vue";

const props = defineProps({
  title: { type: String, default: "待办列表" },
  items: { type: Array, default: () => [] },
  pageSize: { type: Number, default: 4 },
  disabled: { type: Boolean, default: false },
  readonly: { type: Boolean, default: false },
  loadingState: { type: Boolean, default: false }
});

const emit = defineEmits(["item-click", "load-more"]);

const limit = ref(props.pageSize);
const loading = ref(false);
const finished = ref(false);
const refreshing = ref(false);

const disabledAll = computed(() => props.disabled || props.readonly);
const visibleItems = computed(() => props.items.slice(0, limit.value));

function syncFinished() {
  finished.value = limit.value >= props.items.length;
}

syncFinished();

function onLoad() {
  loading.value = true;
  setTimeout(() => {
    limit.value += props.pageSize;
    syncFinished();
    loading.value = false;
    emit("load-more", visibleItems.value);
  }, 200);
}

function onRefresh() {
  limit.value = props.pageSize;
  finished.value = false;
  refreshing.value = false;
  syncFinished();
}

function handleClick(item) {
  if (disabledAll.value) return;
  emit("item-click", item);
}
<\/script>

<style scoped>
.m-card-list {
  padding: 8px;
}
.m-card-list__title {
  margin-bottom: 8px;
  font-size: 15px;
  font-weight: 600;
  color: #323233;
}
.m-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px;
  margin-bottom: 8px;
  border-radius: 8px;
  background: #fff;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}
.m-card__name {
  font-size: 14px;
  color: #323233;
}
.m-card__desc {
  margin-top: 2px;
  font-size: 12px;
  color: #969799;
}
</style>
`;

const MOBILE_CARD_LIST_META = JSON.stringify(
  {
    platform: ["mobile"],
    respondsTo: ["disabled", "readonly", "loading"],
    defaultSchema: {
      props: {
        title: "待办列表",
        pageSize: 4,
        items: [
          { id: 1, name: "采购申请审批", desc: "发起人：李四", done: false },
          { id: 2, name: "报销单确认", desc: "发起人：王五", done: false },
          { id: 3, name: "合同用印", desc: "发起人：赵六", done: true },
          { id: 4, name: "设备领用", desc: "发起人：孙七", done: true },
          { id: 5, name: "请假申请", desc: "发起人：周八", done: false }
        ]
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "待办列表" },
      { name: "items", label: "列表数据", type: "json", description: "数组，元素形如 { id, name, desc, done }" },
      { name: "pageSize", label: "每次加载条数", type: "number", defaultValue: 4, min: 1, max: 20, step: 1 }
    ],
    eventConfigs: [
      {
        name: "item-click",
        label: "条目点击",
        description: "点击卡片时触发",
        params: [{ name: "item", type: "object", description: "条目数据" }]
      },
      {
        name: "load-more",
        label: "加载更多",
        description: "触底加载更多后触发",
        params: [{ name: "items", type: "array", description: "当前可见条目" }]
      }
    ],
    methods: []
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "mobile-card-list",
  name: "移动端卡片列表",
  code: "mobile-card-list",
  description: "移动端专用：Vant List / PullRefresh / Tag / Empty，触底加载与下拉刷新。",
  meta: MOBILE_CARD_LIST_META,
  sourcePc: "",
  sourceMobile: MOBILE_CARD_LIST_SOURCE
};

export default example;
