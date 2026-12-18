import type { OnlineCompExample } from "./types";

const PLATFORM_PAIR_PC_SOURCE = `<template>
  <div class="pp-pc">
    <el-card shadow="never">
      <template #header>
        <div class="pp-pc__head">
          <span class="pp-pc__title">{{ title }}</span>
          <el-tag size="small" type="success">{{ pcBadge }}</el-tag>
        </div>
      </template>
      <div v-if="subtitle" class="pp-pc__sub">{{ subtitle }}</div>
      <el-descriptions :column="2" border size="small" class="pp-pc__desc">
        <el-descriptions-item v-for="item in items" :key="item.key" :label="item.label">
          {{ item.value }}
        </el-descriptions-item>
      </el-descriptions>
      <div v-if="showFooter" class="pp-pc__foot">{{ footerText }}</div>
    </el-card>
  </div>
</template>

<script setup>
defineProps({
  title: { type: String, default: "双端组件" },
  subtitle: { type: String, default: "" },
  items: { type: Array, default: () => [] },
  pcBadge: { type: String, default: "PC 端实现" },
  mobileBadge: { type: String, default: "移动端实现" },
  showFooter: { type: Boolean, default: true },
  footerText: { type: String, default: "" },
  dense: { type: Boolean, default: false },
  designerStyle: { type: Object, default: () => ({}) }
});
<\/script>

<style scoped>
.pp-pc {
  padding: 4px;
}
.pp-pc__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.pp-pc__title {
  font-weight: 600;
  color: #303133;
}
.pp-pc__sub {
  margin-bottom: 8px;
  font-size: 12px;
  color: #909399;
}
.pp-pc__foot {
  margin-top: 8px;
  font-size: 12px;
  color: #909399;
}
</style>
`;

const PLATFORM_PAIR_MOBILE_SOURCE = `<template>
  <div class="pp-mb">
    <div class="pp-mb__head">
      <span class="pp-mb__title">{{ title }}</span>
      <span class="pp-mb__badge">{{ mobileBadge }}</span>
    </div>
    <div v-if="subtitle" class="pp-mb__sub">{{ subtitle }}</div>
    <van-cell-group inset>
      <van-cell v-for="item in items" :key="item.key" :title="item.label" :value="item.value" :size="dense ? 'small' : 'normal'" />
    </van-cell-group>
    <div v-if="showFooter" class="pp-mb__foot">{{ footerText }}</div>
  </div>
</template>

<script setup>
defineProps({
  title: { type: String, default: "双端组件" },
  subtitle: { type: String, default: "" },
  items: { type: Array, default: () => [] },
  pcBadge: { type: String, default: "PC 端实现" },
  mobileBadge: { type: String, default: "移动端实现" },
  showFooter: { type: Boolean, default: true },
  footerText: { type: String, default: "" },
  dense: { type: Boolean, default: false },
  designerStyle: { type: Object, default: () => ({}) }
});
<\/script>

<style scoped>
.pp-mb {
  padding: 12px 0;
  background: #f7f8fa;
}
.pp-mb__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px 8px;
}
.pp-mb__title {
  font-size: 16px;
  font-weight: 600;
  color: #323233;
}
.pp-mb__badge {
  padding: 2px 8px;
  border-radius: 10px;
  background: #e8f3ff;
  font-size: 12px;
  color: #1989fa;
}
.pp-mb__sub {
  padding: 0 16px 8px;
  font-size: 12px;
  color: #969799;
}
.pp-mb__foot {
  padding: 10px 16px 0;
  font-size: 12px;
  color: #969799;
}
</style>
`;

const PLATFORM_PAIR_META = JSON.stringify(
  {
    platform: ["pc", "mobile"],
    defaultSchema: {
      props: {
        title: "双端差异化实现",
        subtitle: "同一份元数据与属性，两端各自渲染",
        items: [
          { key: "owner", label: "负责人", value: "张三" },
          { key: "dept", label: "所属部门", value: "平台组" },
          { key: "level", label: "等级", value: "A" }
        ],
        pcBadge: "PC 端实现（Element Plus）",
        mobileBadge: "移动端实现（Vant）",
        showFooter: true,
        footerText: "页脚由属性面板控制显隐",
        dense: false
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "双端差异化实现" },
      { name: "subtitle", label: "副标题", type: "input", defaultValue: "" },
      {
        name: "items",
        label: "展示项",
        type: "list-items",
        addLabel: "+ 添加展示项",
        itemFields: [
          { name: "key", placeholder: "键", type: "input" },
          { name: "label", placeholder: "名称", type: "input" },
          { name: "value", placeholder: "内容", type: "input" }
        ]
      },
      {
        name: "pcBadge",
        label: "PC 角标",
        type: "input",
        defaultValue: "PC 端实现（Element Plus）",
        platform: ["pc"],
        tips: "platform: ['pc'] — 仅在 PC 设计器的属性面板出现"
      },
      {
        name: "mobileBadge",
        label: "移动端角标",
        type: "input",
        defaultValue: "移动端实现（Vant）",
        platform: ["mobile"],
        tips: "platform: ['mobile'] — 仅在移动端设计器的属性面板出现"
      },
      {
        name: "dense",
        label: "紧凑模式",
        type: "switch",
        defaultValue: false,
        platform: ["mobile"],
        description: "移动端专属属性：控制单元格尺寸"
      },
      { name: "showFooter", label: "显示页脚", type: "switch", defaultValue: true },
      { name: "footerText", label: "页脚文字", type: "input", defaultValue: "页脚由属性面板控制显隐" }
    ],
    eventConfigs: [
      {
        name: "item-click",
        label: "展示项点击",
        description: "两端均会触发，事件只声明一次",
        params: [{ name: "item", type: "object", description: "被点击的展示项" }]
      }
    ],
    methods: []
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "platform-pair-lab",
  name: "双端差异化实现",
  code: "platform-pair-lab",
  description:
    "同一组件 PC 与移动端各写一份源码（Element Plus / Vant），共用一份属性与事件；演示 platform 限定属性项的按端过滤与双端预览切换。",
  meta: PLATFORM_PAIR_META,
  sourcePc: PLATFORM_PAIR_PC_SOURCE,
  sourceMobile: PLATFORM_PAIR_MOBILE_SOURCE
};

export default example;
