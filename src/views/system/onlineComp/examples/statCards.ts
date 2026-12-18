import type { OnlineCompExample } from "./types";

const STAT_CARDS_SOURCE = `<template>
  <div class="stat-cards">
    <div v-if="title" class="stat-cards__header">
      <span class="stat-cards__title">{{ title }}</span>
      <span class="stat-cards__hint">{{ showTrend ? "含环比趋势" : "仅展示数值" }}</span>
    </div>
    <div class="stat-cards__grid" :style="{ gridTemplateColumns: 'repeat(' + perRow + ', minmax(0, 1fr))' }">
      <div
        v-for="(item, index) in cards"
        :key="item.label || index"
        class="stat-card"
        :style="{ borderTopColor: item.color || accentColor }"
        @click="handleClick(item)"
      >
        <div class="stat-card__label">
          <icon v-if="item.icon" :icon="item.icon" width="16" />
          <span>{{ item.label }}</span>
        </div>
        <div class="stat-card__value" :style="{ color: item.color || accentColor }">{{ formatValue(item.value) }}</div>
        <div
          v-if="showTrend && item.trend !== undefined"
          class="stat-card__trend"
          :class="item.trend >= 0 ? 'is-up' : 'is-down'"
        >
          {{ item.trend >= 0 ? "↑" : "↓" }} {{ Math.abs(item.trend) }}%
        </div>
      </div>
    </div>
    <div v-if="!cards.length" class="stat-cards__empty">暂无统计数据</div>
  </div>
</template>

<script setup>
const props = defineProps({
  title: { type: String, default: "关键指标" },
  cards: { type: Array, default: () => [] },
  accentColor: { type: String, default: "#409eff" },
  perRow: { type: Number, default: 2 },
  showTrend: { type: Boolean, default: true },
  currency: { type: String, default: "none" }
});

const emit = defineEmits(["card-click", "refresh"]);

function formatValue(value) {
  if (value === null || value === undefined || value === "") return "-";
  const num = Number(value);
  const text = Number.isNaN(num) ? String(value) : num.toLocaleString("zh-CN");
  if (props.currency === "yuan") return "¥" + text;
  if (props.currency === "wan") return (Number.isNaN(num) ? text : (num / 10000).toFixed(2) + " 万");
  if (props.currency === "percent") return text + "%";
  return text;
}

function handleClick(item) {
  emit("card-click", item);
}

function refresh() {
  emit("refresh");
}

defineExpose({ refresh });
<\/script>

<style scoped>
.stat-cards {
  padding: 4px;
}
.stat-cards__header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 10px;
}
.stat-cards__title {
  font-size: 15px;
  font-weight: 600;
  color: #303133;
}
.stat-cards__hint {
  font-size: 12px;
  color: #909399;
}
.stat-cards__grid {
  display: grid;
  gap: 10px;
}
.stat-card {
  padding: 12px;
  border: 1px solid #ebeef5;
  border-top: 3px solid #409eff;
  border-radius: 6px;
  background: #fff;
  cursor: pointer;
  transition: box-shadow 0.2s;
}
.stat-card:hover {
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
}
.stat-card__label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #909399;
}
.stat-card__value {
  margin-top: 8px;
  font-size: 22px;
  font-weight: 600;
  line-height: 1.2;
}
.stat-card__trend {
  margin-top: 6px;
  font-size: 12px;
}
.stat-card__trend.is-up {
  color: #f56c6c;
}
.stat-card__trend.is-down {
  color: #67c23a;
}
.stat-cards__empty {
  padding: 24px 0;
  font-size: 13px;
  color: #a8abb2;
  text-align: center;
}
</style>
`;

const STAT_CARDS_META = JSON.stringify(
  {
    isContainer: false,
    defaultSchema: {
      props: {
        title: "关键指标",
        accentColor: "#409eff",
        perRow: 2,
        showTrend: true,
        currency: "none",
        cards: [
          { label: "本月订单", value: 1280, trend: 12.5, icon: "ep:document" },
          { label: "销售额", value: 386000, trend: -3.2, icon: "ep:money", color: "#67c23a" },
          { label: "新增客户", value: 86, trend: 8.1, icon: "ep:user" },
          { label: "待处理", value: 23, trend: 0, icon: "ep:bell", color: "#e6a23c" }
        ]
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "关键指标" },
      {
        name: "cards",
        label: "指标数据",
        type: "json",
        description: "数组，元素形如 { label, value, trend, icon, color }"
      },
      { name: "accentColor", label: "主题色", type: "color", defaultValue: "#409eff" },
      { name: "perRow", label: "每行卡片数", type: "number", defaultValue: 2, min: 1, max: 4, step: 1 },
      { name: "showTrend", label: "显示趋势", type: "switch", defaultValue: true },
      {
        name: "currency",
        label: "数值格式",
        type: "select",
        defaultValue: "none",
        options: [
          { label: "无", value: "none" },
          { label: "金额（元）", value: "yuan" },
          { label: "金额（万元）", value: "wan" },
          { label: "百分比", value: "percent" }
        ]
      }
    ],
    eventConfigs: [
      {
        name: "card-click",
        label: "卡片点击",
        description: "点击指标卡片时触发",
        params: [{ name: "card", type: "object", description: "被点击的指标数据" }]
      },
      { name: "refresh", label: "刷新", description: "外部调用 refresh() 时触发" }
    ],
    methods: [{ name: "refresh", label: "刷新", description: "触发 refresh 事件，由使用方重新取数" }]
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "stat-cards",
  name: "指标卡片",
  code: "stat-cards",
  description: "双端指标卡：number / color / select / switch 控件、icon 图标值、事件与方法。",
  meta: STAT_CARDS_META,
  sourcePc: STAT_CARDS_SOURCE,
  sourceMobile: STAT_CARDS_SOURCE
};

export default example;
