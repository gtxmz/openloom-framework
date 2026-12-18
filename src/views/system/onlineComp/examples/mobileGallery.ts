import type { OnlineCompExample } from "./types";

const MOBILE_GALLERY_SOURCE = `<template>
  <div class="mg" :class="{ 'mg--dense': dense }">
    <van-notice-bar v-if="showNotice" :text="noticeText" left-icon="volume-o" :scrollable="true" />

    <van-search
      v-if="searchable"
      v-model="innerKeyword"
      :placeholder="searchPlaceholder"
      shape="round"
      @update:model-value="onSearch"
    />

    <div class="mg__head">
      <span class="mg__title">{{ title }}</span>
      <span class="mg__badge">仅移动端</span>
    </div>

    <div class="mg__metrics">
      <div v-for="item in metrics" :key="item.label" class="mg__metric">
        <span class="mg__metric-value" :style="{ color: item.color || themeColor }">{{ item.value }}</span>
        <span class="mg__metric-label">{{ item.label }}<em v-if="item.unit">{{ item.unit }}</em></span>
      </div>
    </div>

    <div class="mg__progress">
      <van-progress :percentage="progress" :color="themeColor" stroke-width="6" />
      <span class="mg__progress-text">{{ progress }}%</span>
    </div>

    <van-cell-group inset title="快捷入口">
      <van-cell
        v-for="item in shortcuts"
        :key="item.key"
        :title="item.label"
        is-link
        @click="onShortcut(item)"
      >
        <template #icon>
          <van-icon :name="item.icon || 'apps-o'" :color="item.color || themeColor" class="mg__cell-icon" />
        </template>
      </van-cell>
      <van-empty v-if="!shortcuts.length" description="未配置快捷入口" image-size="60" />
    </van-cell-group>

    <van-cell-group inset title="数量与开关">
      <van-cell title="提醒数量">
        <template #value>
          <van-stepper v-model="stepValue" :theme-color="themeColor" integer min="0" max="99" />
        </template>
      </van-cell>
      <van-cell v-for="(tag, index) in tags" :key="tag" :title="'标签 ' + (index + 1)">
        <template #value>
          <van-tag :color="themeColor" plain>{{ tag }}</van-tag>
        </template>
      </van-cell>
    </van-cell-group>

    <van-divider v-if="actions.length" content-position="left">操作</van-divider>
    <div class="mg__actions">
      <van-button
        v-for="item in actions"
        :key="item.key"
        size="small"
        :type="item.type || 'default'"
        :disabled="item.disabled"
        round
        block
        @click="onAction(item)"
      >
        {{ item.label }}
      </van-button>
    </div>
  </div>
</template>

<script setup>
import { ref } from "vue";

const props = defineProps({
  title: { type: String, default: "移动端组件全览" },
  showNotice: { type: Boolean, default: true },
  noticeText: { type: String, default: "这是一条可滚动的公告栏，由属性面板控制显隐" },
  searchable: { type: Boolean, default: true },
  searchPlaceholder: { type: String, default: "搜索订单 / 客户" },
  metrics: { type: Array, default: () => [] },
  shortcuts: { type: Array, default: () => [] },
  tags: { type: Array, default: () => [] },
  actions: { type: Array, default: () => [] },
  progress: { type: Number, default: 60 },
  stepValue: { type: Number, default: 2 },
  dense: { type: Boolean, default: false },
  themeColor: { type: String, default: "#1989fa" },
  designerStyle: { type: Object, default: () => ({}) }
});

const emit = defineEmits(["search-change", "shortcut-click", "action-click"]);

const innerKeyword = ref("");
const stepValue = ref(props.stepValue);

function onSearch(value) {
  emit("search-change", value);
}

function onShortcut(item) {
  emit("shortcut-click", item);
}

function onAction(item) {
  emit("action-click", item);
}
<\/script>

<style scoped>
.mg {
  padding-bottom: 12px;
  background: #f7f8fa;
}
.mg--dense {
  font-size: 12px;
}
.mg__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px 6px;
}
.mg__title {
  font-size: 16px;
  font-weight: 600;
  color: #323233;
}
.mg__badge {
  padding: 2px 8px;
  border-radius: 10px;
  background: #e8f3ff;
  font-size: 12px;
  color: #1989fa;
}
.mg__metrics {
  display: flex;
  gap: 10px;
  padding: 0 16px;
}
.mg__metric {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #fff;
}
.mg__metric-value {
  font-size: 20px;
  font-weight: 600;
}
.mg__metric-label {
  font-size: 12px;
  color: #969799;
}
.mg__metric-label em {
  margin-left: 2px;
  font-style: normal;
}
.mg__progress {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
}
.mg__progress :deep(.van-progress) {
  flex: 1;
}
.mg__progress-text {
  font-size: 12px;
  color: #969799;
}
.mg__cell-icon {
  margin-right: 8px;
  font-size: 18px;
  align-self: center;
}
.mg__actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0 16px;
}
</style>
`;

const MOBILE_GALLERY_META = JSON.stringify(
  {
    platform: ["mobile"],
    defaultSchema: {
      props: {
        title: "移动端组件全览",
        showNotice: true,
        noticeText: "这是一条可滚动的公告栏，由属性面板控制显隐",
        searchable: true,
        searchPlaceholder: "搜索订单 / 客户",
        progress: 60,
        stepValue: 2,
        dense: false,
        themeColor: "#1989fa",
        metrics: [
          { label: "待办", value: "12", unit: "条", color: "#1989fa" },
          { label: "已完成", value: "86", unit: "条", color: "#07c160" },
          { label: "超时", value: "3", unit: "条", color: "#ee0a24" }
        ],
        shortcuts: [
          { key: "order", label: "订单查询", icon: "orders-o", color: "#1989fa" },
          { key: "customer", label: "客户管理", icon: "friends-o", color: "#07c160" },
          { key: "report", label: "数据报表", icon: "chart-trending-o", color: "#ff976a" }
        ],
        tags: ["加急", "零售", "线上"],
        actions: [
          { key: "submit", label: "提交", type: "primary", disabled: false },
          { key: "cancel", label: "取消", type: "default", disabled: false },
          { key: "archive", label: "归档（不可用）", type: "default", disabled: true }
        ]
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "移动端组件全览" },
      { name: "themeColor", label: "主题色", type: "color", defaultValue: "#1989fa", tips: "进度条 / 按钮 / 标签统一跟随" },
      { name: "showNotice", label: "显示公告栏", type: "switch", defaultValue: true },
      { name: "noticeText", label: "公告文字", type: "input", defaultValue: "这是一条可滚动的公告栏，由属性面板控制显隐" },
      { name: "searchable", label: "显示搜索框", type: "switch", defaultValue: true },
      { name: "searchPlaceholder", label: "搜索占位", type: "input", defaultValue: "搜索订单 / 客户" },
      { name: "progress", label: "进度", type: "slider", defaultValue: 60, min: 0, max: 100, step: 5 },
      { name: "stepValue", label: "初始数量", type: "number", defaultValue: 2, min: 0, max: 99, step: 1 },
      { name: "dense", label: "紧凑模式", type: "switch", defaultValue: false },
      {
        name: "metrics",
        label: "指标",
        type: "list-items",
        addLabel: "+ 添加指标",
        itemFields: [
          { name: "label", placeholder: "名称", type: "input" },
          { name: "value", placeholder: "数值", type: "input" },
          { name: "unit", placeholder: "单位", type: "input" },
          { name: "color", placeholder: "颜色", type: "color", defaultValue: "#1989fa" }
        ]
      },
      {
        name: "shortcuts",
        label: "快捷入口",
        type: "list-items",
        addLabel: "+ 添加入口",
        itemFields: [
          { name: "key", placeholder: "标识", type: "input" },
          { name: "label", placeholder: "名称", type: "input" },
          { name: "icon", placeholder: "图标", type: "icon", iconLibraries: ["vant"] },
          { name: "color", placeholder: "颜色", type: "color", defaultValue: "#1989fa" }
        ],
        tips: "移动端图标建议使用 Vant 图标名（如 orders-o）"
      },
      {
        name: "tags",
        label: "标签",
        type: "string-list",
        addLabel: "+ 添加标签",
        placeholder: "输入标签文字"
      },
      {
        name: "actions",
        label: "底部操作",
        type: "list-items",
        addLabel: "+ 添加操作",
        itemFields: [
          { name: "key", placeholder: "标识", type: "input" },
          { name: "label", placeholder: "按钮文字", type: "input" },
          {
            name: "type",
            placeholder: "按钮类型",
            type: "select",
            defaultValue: "default",
            options: [
              { label: "默认", value: "default" },
              { label: "主要", value: "primary" },
              { label: "成功", value: "success" },
              { label: "警告", value: "warning" },
              { label: "危险", value: "danger" }
            ]
          },
          { name: "disabled", placeholder: "禁用", type: "switch", defaultValue: false }
        ]
      }
    ],
    eventConfigs: [
      {
        name: "search-change",
        label: "搜索变化",
        description: "搜索框内容变化时触发",
        params: [{ name: "value", type: "string", description: "搜索关键字" }]
      },
      {
        name: "shortcut-click",
        label: "快捷入口点击",
        description: "点击快捷入口时触发",
        params: [{ name: "item", type: "object", description: "入口配置" }]
      },
      {
        name: "action-click",
        label: "操作按钮点击",
        description: "点击底部操作时触发",
        params: [{ name: "item", type: "object", description: "按钮配置" }]
      }
    ],
    methods: [{ name: "resetSearch", label: "清空搜索", description: "清空搜索框内容" }]
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "mobile-gallery",
  name: "移动端组件全览",
  code: "mobile-gallery",
  description:
    "仅移动端（platform: ['mobile']）：Vant 公告栏 / 搜索 / 指标卡 / 进度 / 单元格 / 步进器 / 标签 / 按钮 / 空状态，含图标库限定与平台单端限制。",
  meta: MOBILE_GALLERY_META,
  sourcePc: "",
  sourceMobile: MOBILE_GALLERY_SOURCE
};

export default example;
