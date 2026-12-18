import type { OnlineCompExample } from "./types";

const SLOT_CARD_SOURCE = `<template>
  <div class="slot-card" :class="{ 'is-locked': disabled || readonly }">
    <header class="slot-card__header">
      <slot name="header">
        <span class="slot-card__title">{{ title }}</span>
      </slot>
    </header>
    <div class="slot-card__body">
      <slot></slot>
    </div>
    <footer v-if="$slots.footer" class="slot-card__footer">
      <slot name="footer"></slot>
    </footer>
  </div>
</template>

<script setup>
defineProps({
  title: { type: String, default: "卡片标题" },
  disabled: { type: Boolean, default: false },
  readonly: { type: Boolean, default: false }
});
<\/script>

<style scoped>
.slot-card {
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  background: #fff;
  overflow: hidden;
}
.slot-card.is-locked {
  opacity: 0.75;
}
.slot-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid #ebeef5;
  background: #fafafa;
}
.slot-card__title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
.slot-card__body {
  padding: 12px;
  min-height: 60px;
}
.slot-card__footer {
  padding: 8px 12px;
  border-top: 1px solid #ebeef5;
  background: #fafafa;
}
</style>
`;

const SLOT_CARD_META = JSON.stringify(
  {
    isContainer: true,
    slots: [
      { key: "header", label: "卡片头部" },
      { key: "default", label: "卡片内容", default: true },
      { key: "footer", label: "卡片底部" }
    ],
    defaultSchema: { props: { title: "卡片标题" } },
    propConfigs: [{ name: "title", label: "标题", type: "input", defaultValue: "卡片标题" }],
    eventConfigs: [],
    methods: []
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "slot-card",
  name: "插槽卡片容器",
  code: "slot-card",
  description: "header / default / footer 三插槽的基础容器，演示多具名插槽与设计态拖放。",
  meta: SLOT_CARD_META,
  sourcePc: SLOT_CARD_SOURCE,
  sourceMobile: SLOT_CARD_SOURCE
};

export default example;
