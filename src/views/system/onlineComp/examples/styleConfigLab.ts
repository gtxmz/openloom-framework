import type { OnlineCompExample } from "./types";

const STYLE_CONFIG_LAB_SOURCE = `<template>
  <div class="scl">
    <div class="scl__head" :style="headStyle">
      <span class="scl__title">{{ title }}</span>
      <span class="scl__badge">{{ badge }}</span>
    </div>
    <p class="scl__desc">{{ intro }}</p>
    <div class="scl__cards">
      <div v-for="item in items" :key="item.label" class="scl__card" :style="cardStyle">
        <span class="scl__card-label">{{ item.label }}</span>
        <span class="scl__card-value">{{ item.value }}</span>
      </div>
    </div>
    <div class="scl__foot">
      根元素接收全部设计器样式；内部卡片只取背景/边框/圆角/阴影/透明度，头部只取文字属性，均由 designerStyle 显式绑定。
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";

const props = defineProps({
  title: { type: String, default: "样式配置演示" },
  badge: { type: String, default: "根元素 + 内部元素" },
  intro: { type: String, default: "" },
  items: { type: Array, default: () => [] },
  designerStyle: { type: Object, default: () => ({}) }
});

// 设计器样式副本：只有声明该 prop 的组件才会收到，按需取子集
const cardStyle = computed(() => {
  const style = props.designerStyle || {};
  return {
    background: style.background,
    borderColor: style.borderColor,
    borderWidth: style.borderWidth,
    borderStyle: style.borderStyle,
    borderRadius: style.borderRadius,
    boxShadow: style.boxShadow,
    opacity: style.opacity
  };
});

// 内部头部只消费可继承的文字样式
const headStyle = computed(() => {
  const style = props.designerStyle || {};
  return {
    color: style.color,
    fontSize: style.fontSize,
    fontWeight: style.fontWeight,
    letterSpacing: style.letterSpacing
  };
});
<\/script>

<style scoped>
.scl {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: 8px;
  background: #fff;
}
.scl__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.scl__title {
  font-weight: 600;
}
.scl__badge {
  padding: 2px 8px;
  border-radius: 10px;
  background: #f0f2f5;
}
.scl__desc {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: #909399;
}
.scl__cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.scl__card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 6px;
  background: #f5f7fa;
}
.scl__card-label {
  font-size: 12px;
  color: #606266;
}
.scl__card-value {
  font-size: 14px;
  font-weight: 600;
}
.scl__foot {
  font-size: 12px;
  line-height: 1.6;
  color: #a8abb2;
}
</style>
`;

const STYLE_CONFIG_LAB_META = JSON.stringify(
  {
    platform: ["pc", "mobile"],
    defaultSchema: {
      props: {
        title: "样式配置演示",
        badge: "根元素 + 内部元素",
        intro:
          "右侧「样式」页签底部的「组件自定义样式」分组由本组件元数据的 styleConfigs 生成；修改后根元素自动生效，内部卡片通过 designerStyle 同步。",
        items: [
          { label: "内边距", value: "padding" },
          { label: "圆角", value: "borderRadius" },
          { label: "字号", value: "fontSize" },
          { label: "主色", value: "color" }
        ]
      }
    },
    styleConfigs: [
      {
        name: "padding",
        label: "内边距",
        type: "number",
        defaultValue: 12,
        min: 0,
        max: 64,
        step: 2,
        styleUnit: "px",
        tips: "数字写入时自动拼接 px 单位",
        description: "仅作用于根元素；本示例内部卡片未承接 padding，避免双重内边距"
      },
      {
        name: "background",
        label: "背景色",
        type: "color",
        defaultValue: "#ffffff",
        tips: "color 控件：写入十六进制色值",
        description: "根元素生效；本示例内部卡片通过 designerStyle 同步背景"
      },
      {
        name: "borderRadius",
        label: "圆角",
        type: "number",
        defaultValue: 8,
        min: 0,
        max: 48,
        step: 1,
        styleUnit: "px",
        tips: "自动补 px；borderRadius 属于样式框架识别的长度键",
        description: "根元素生效；本示例内部卡片通过 designerStyle 同步圆角"
      },
      {
        name: "borderWidth",
        label: "边框宽度",
        type: "number",
        defaultValue: 1,
        min: 0,
        max: 8,
        step: 1,
        styleUnit: "px",
        tips: "配合下方「边框样式」一起设置才可见",
        description: "根元素与内部卡片同步（designerStyle）"
      },
      {
        name: "borderStyle",
        label: "边框样式",
        type: "select",
        defaultValue: "solid",
        options: [
          { label: "实线", value: "solid" },
          { label: "虚线", value: "dashed" },
          { label: "点线", value: "dotted" },
          { label: "无", value: "none" }
        ]
      },
      {
        name: "borderColor",
        label: "边框颜色",
        type: "color",
        defaultValue: "#dcdfe6"
      },
      {
        name: "fontSize",
        label: "字号",
        type: "number",
        defaultValue: 14,
        min: 12,
        max: 32,
        step: 1,
        styleUnit: "px",
        tips: "可继承属性：会传递到内部文本，同时同步到 header（designerStyle）",
        description: "可继承属性"
      },
      {
        name: "color",
        label: "文字颜色",
        type: "color",
        defaultValue: "#303133",
        description: "可继承属性"
      },
      {
        name: "fontWeight",
        label: "字重",
        type: "select",
        defaultValue: "400",
        options: [
          { label: "常规 400", value: "400" },
          { label: "中等 500", value: "500" },
          { label: "加粗 600", value: "600" }
        ]
      },
      {
        name: "letterSpacing",
        label: "字间距",
        type: "number",
        defaultValue: 0,
        min: 0,
        max: 8,
        step: 0.5,
        styleUnit: "px"
      },
      {
        name: "opacity",
        label: "不透明度",
        type: "slider",
        defaultValue: 1,
        min: 0,
        max: 1,
        step: 0.05,
        tips: "slider 控件：取值范围 0~1",
        description: "根元素生效；本示例内部卡片通过 designerStyle 同步透明度"
      },
      {
        name: "textAlign",
        label: "文本对齐",
        type: "radio",
        defaultValue: "left",
        options: [
          { label: "左", value: "left" },
          { label: "中", value: "center" },
          { label: "右", value: "right" }
        ]
      },
      {
        name: "boxShadow",
        label: "阴影",
        type: "input",
        defaultValue: "0 2px 8px rgba(0, 0, 0, 0.08)",
        placeholder: "如 0 2px 8px rgba(0, 0, 0, 0.08)",
        tips: "复合长度值会自动补单位",
        description: "根元素生效；本示例内部卡片通过 designerStyle 同步阴影"
      },
      {
        name: "width",
        label: "宽度",
        type: "input",
        defaultValue: "100%",
        placeholder: "如 100% / 320px",
        tips: "可填百分比、px 或 auto",
        description: "仅作用于根元素；内部元素宽度由自身布局决定"
      },
      {
        name: "gap",
        label: "卡片间距",
        type: "number",
        defaultValue: 8,
        min: 0,
        max: 32,
        step: 1,
        styleUnit: "px",
        tips: "非标准长度键必须声明 styleUnit",
        description: "仅对根元素生效（gap 依赖容器布局）"
      },
      {
        name: "batchStyle",
        label: "批量样式（对象）",
        type: "style-object",
        defaultValue: {},
        tips: "整份样式对象批量写入，会整体替换上面逐项设置的值",
        description: "style-object：适合一次性粘贴一批 CSS 键值对"
      }
    ],
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "样式配置演示" },
      { name: "badge", label: "角标", type: "input", defaultValue: "根元素 + 内部元素" },
      { name: "intro", label: "说明", type: "textarea", defaultValue: "" },
      {
        name: "items",
        label: "展示项",
        type: "list-items",
        addLabel: "+ 添加展示项",
        itemFields: [
          { name: "label", placeholder: "名称", type: "input" },
          { name: "value", placeholder: "内容", type: "input" }
        ]
      }
    ],
    eventConfigs: [],
    methods: []
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "style-config-lab",
  name: "样式配置全览",
  code: "style-config-lab",
  description:
    "styleConfigs 全类型：数字带单位（padding/borderRadius/fontSize/gap）、颜色、下拉、单选、滑块、文本、批量样式对象；演示根元素自动注入 + designerStyle 内部注入两条通道。",
  meta: STYLE_CONFIG_LAB_META,
  sourcePc: STYLE_CONFIG_LAB_SOURCE,
  sourceMobile: STYLE_CONFIG_LAB_SOURCE
};

export default example;
