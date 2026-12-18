import type { OnlineCompExample } from "./types";

const DATA_CONFIG_LAB_SOURCE = `<template>
  <div class="dcl">
    <div class="dcl__head">
      <div class="dcl__title">{{ title }}</div>
      <div class="dcl__actions">
        <el-button
          v-for="btn in toolbarButtons"
          :key="btn.id"
          size="small"
          :type="btn.type || 'default'"
          :disabled="btn.enabledCode === 'false'"
          @click="runButton(btn)"
        >
          <icon v-if="btn.icon" :icon="btn.icon" width="14" />
          <span>{{ btn.tooltip || btn.id }}</span>
        </el-button>
      </div>
    </div>

    <div class="dcl__source">
      <div class="dcl__source-item">
        <span class="dcl__label">API 管理模式</span>
        <code>{{ apiId || "未绑定接口 ID" }}</code>
      </div>
      <div class="dcl__source-item">
        <span class="dcl__label">直连模式</span>
        <code>{{ apiMethod || "POST" }} {{ apiUrl || "未填写接口地址" }}</code>
      </div>
      <div class="dcl__source-item">
        <span class="dcl__label">请求参数</span>
        <code>{{ apiParamsText }}</code>
      </div>
    </div>

    <div class="dcl__section">
      <div class="dcl__section-title">列配置（column-config：标题 / 字段 / 列宽 / 对齐）</div>
      <el-table :data="columns" size="small" border>
        <el-table-column prop="label" label="标题" />
        <el-table-column prop="field" label="字段" />
        <el-table-column prop="width" label="列宽" width="90" />
        <el-table-column prop="align" label="对齐" width="90" />
      </el-table>
    </div>

    <div class="dcl__section">
      <div class="dcl__section-title">快捷指标（list-items：input / number / switch / select / radio / color / icon / textarea / code）</div>
      <div class="dcl__metrics">
        <div v-for="item in metrics" :key="item.id" class="dcl__metric">
          <icon v-if="item.icon" :icon="item.icon" width="16" />
          <div class="dcl__metric-main">
            <span class="dcl__metric-label">{{ item.label }}</span>
            <span class="dcl__metric-value" :style="{ color: item.color }">{{ formatMetric(item) }}</span>
          </div>
          <el-tag v-if="item.enabled" size="small" :type="item.mode === 'success' ? 'success' : 'info'">
            {{ item.mode === 'success' ? '启用' : '停用' }}
          </el-tag>
        </div>
      </div>
      <div v-if="metricNote" class="dcl__note">{{ metricNote }}</div>
    </div>

    <div class="dcl__grid">
      <div class="dcl__cell">
        <div class="dcl__section-title">字符串列表（string-list：input）</div>
        <div class="dcl__chips">
          <el-tag v-for="alias in aliases" :key="alias" size="small">{{ alias }}</el-tag>
          <span v-if="!aliases.length" class="dcl__empty">暂无别名</span>
        </div>
      </div>
      <div class="dcl__cell">
        <div class="dcl__section-title">颜色板（string-list：color）</div>
        <div class="dcl__colors">
          <span v-for="color in palette" :key="color" class="dcl__color" :style="{ background: color }" :title="color" />
          <span v-if="!palette.length" class="dcl__empty">暂无颜色</span>
        </div>
      </div>
    </div>

    <div class="dcl__section">
      <div class="dcl__section-title">联系人（object-fields：多字段对象）</div>
      <div class="dcl__owner">
        <span>{{ contact.name || "未填写姓名" }}</span>
        <span class="dcl__owner-sub">{{ contact.title || "未填写职务" }}</span>
        <span class="dcl__owner-sub">{{ contact.phone || "未填写电话" }}</span>
      </div>
    </div>

    <div class="dcl__section">
      <div class="dcl__section-title">导出列（biz-columns：仅字段模式）</div>
      <el-tag v-for="col in exportFields" :key="col.field" size="small" type="info" class="dcl__chip">
        {{ col.label || col.field }}
      </el-tag>
    </div>

    <div class="dcl__tabbar">
      <div
        v-for="tab in tabbarItems"
        :key="tab.text"
        class="dcl__tab"
        :class="{ 'dcl__tab--active': tab.text === activeTab }"
        @click="activeTab = tab.text"
      >
        <icon v-if="tab.icon" :icon="tab.icon" width="16" />
        <span>{{ tab.text }}</span>
      </div>
      <span v-if="!tabbarItems.length" class="dcl__empty">暂无标签项</span>
    </div>
    <div class="dcl__tab-body">当前标签：{{ activeTab || "-" }}（route 字段：{{ activeTabRoute || "未配置" }}）</div>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";

const props = defineProps({
  title: { type: String, default: "数据配置全览" },
  apiId: { type: String, default: "" },
  apiUrl: { type: String, default: "" },
  apiMethod: { type: String, default: "POST" },
  apiParams: { type: Object, default: () => ({}) },
  columns: { type: Array, default: () => [] },
  metrics: { type: Array, default: () => [] },
  metricNote: { type: String, default: "" },
  aliases: { type: Array, default: () => [] },
  palette: { type: Array, default: () => [] },
  contact: { type: Object, default: () => ({}) },
  exportFields: { type: Array, default: () => [] },
  toolbarButtons: { type: Array, default: () => [] },
  tabbarItems: { type: Array, default: () => [] }
});

const emit = defineEmits(["button-click", "tab-change"]);

const activeTab = ref(props.tabbarItems[0]?.text || "");

const apiParamsText = computed(() => {
  const keys = Object.keys(props.apiParams || {});
  if (!keys.length) return "{}";
  return keys.map(key => key + "=" + props.apiParams[key]).join("&");
});

const activeTabRoute = computed(() => props.tabbarItems.find(item => item.text === activeTab.value)?.route || "");

function formatMetric(item) {
  if (item.mode === "percent") return item.value + "%";
  if (item.mode === "money") return "¥" + Number(item.value || 0).toLocaleString();
  return item.value;
}

function runButton(btn) {
  emit("button-click", btn);
}
<\/script>

<style scoped>
.dcl {
  padding: 12px;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  background: #fff;
}
.dcl__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}
.dcl__title {
  font-size: 15px;
  font-weight: 600;
  color: #303133;
}
.dcl__actions {
  display: flex;
  gap: 6px;
}
.dcl__source {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 8px;
  border-radius: 6px;
  background: #f5f7fa;
}
.dcl__source-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.dcl__label {
  font-size: 12px;
  color: #909399;
}
.dcl__source-item code {
  font-size: 12px;
  color: #303133;
  word-break: break-all;
}
.dcl__section {
  margin-top: 12px;
}
.dcl__section-title {
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 600;
  color: #606266;
}
.dcl__metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.dcl__metric {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
}
.dcl__metric-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.dcl__metric-label {
  font-size: 12px;
  color: #909399;
}
.dcl__metric-value {
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}
.dcl__note {
  margin-top: 6px;
  font-size: 12px;
  color: #a8abb2;
}
.dcl__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 12px;
}
.dcl__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.dcl__colors {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.dcl__color {
  width: 24px;
  height: 24px;
  border: 1px solid #ebeef5;
  border-radius: 4px;
}
.dcl__empty {
  font-size: 12px;
  color: #c0c4cc;
}
.dcl__owner {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 13px;
  color: #303133;
}
.dcl__owner-sub {
  font-size: 12px;
  color: #909399;
}
.dcl__chip {
  margin: 0 6px 6px 0;
}
.dcl__tabbar {
  display: flex;
  gap: 4px;
  margin-top: 12px;
  padding: 4px;
  border-radius: 6px;
  background: #f5f7fa;
}
.dcl__tab {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border-radius: 4px;
  font-size: 12px;
  color: #606266;
  cursor: pointer;
}
.dcl__tab--active {
  background: #fff;
  color: #409eff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}
.dcl__tab-body {
  margin-top: 6px;
  font-size: 12px;
  color: #909399;
}
</style>
`;

const DATA_CONFIG_LAB_META = JSON.stringify(
  {
    platform: ["pc"],
    defaultSchema: {
      props: {
        title: "数据配置全览",
        apiId: "",
        apiUrl: "/api/demo/metrics",
        apiMethod: "POST",
        apiParams: { pageNum: 1, pageSize: 20, scene: "dashboard" },
        columns: [
          { label: "指标", field: "name", width: 160, align: "left" },
          { label: "当前值", field: "value", width: 120, align: "right" },
          { label: "更新时间", field: "updateTime", width: 180, align: "center" }
        ],
        metrics: [
          { id: "m1", label: "今日订单", icon: "ep:list", color: "#409eff", value: 1280, mode: "money", enabled: true },
          { id: "m2", label: "完成率", icon: "ep:circle-check", color: "#67c23a", value: 92, mode: "percent", enabled: true },
          { id: "m3", label: "异常数", icon: "ep:warning", color: "#f56c6c", value: 6, mode: "default", enabled: false }
        ],
        metricNote: "指标条目由 list-items 控件维护，包含 id / label / icon / color / value / mode / enabled 七个字段。",
        aliases: ["核心指标", "实时看板", "运营监控"],
        palette: ["#409eff", "#67c23a", "#e6a23c", "#f56c6c"],
        contact: { name: "张三", title: "产品经理", phone: "13800000000" },
        exportFields: [
          { field: "name", label: "指标" },
          { field: "value", label: "当前值" }
        ],
        toolbarButtons: [
          { id: "refresh", icon: "ep:refresh", tooltip: "刷新", type: "primary", code: "", enabledCode: "" },
          { id: "export", icon: "ep:download", tooltip: "导出", type: "", code: "", enabledCode: "" }
        ],
        tabbarItems: [
          { text: "概览", icon: "ep:data-line", route: "/dashboard/overview" },
          { text: "明细", icon: "ep:document", route: "/dashboard/detail" }
        ]
      }
    },
    propConfigs: [
      {
        name: "title",
        label: "标题",
        type: "input",
        defaultValue: "数据配置全览",
        placeholder: "组件标题",
        tips: "input 控件：单行文本",
        description: "最简单的文本属性"
      },
      {
        name: "apiId",
        label: "接口（API 管理模式）",
        type: "data-field",
        dataFieldApiIdProp: "apiId",
        placeholder: "选择接口后读取字段路径",
        tips: "接口管理中定义过的接口以 ID 引用，改地址不影响已引用组件",
        description: "data-field 管理模式：只保存接口 ID 与字段路径"
      },
      {
        name: "apiUrl",
        label: "接口地址（直连模式）",
        type: "data-field",
        dataFieldApiUrlProp: "apiUrl",
        dataFieldApiMethodProp: "apiMethod",
        dataFieldApiParamsProp: "apiParams",
        placeholder: "如 data.list",
        tips: "直连模式：同时读取「请求方法」「请求参数」三个兄弟属性",
        description: "data-field 直连模式：apiUrl / apiMethod / apiParams 三参联动"
      },
      {
        name: "apiMethod",
        label: "请求方法",
        type: "select",
        defaultValue: "POST",
        options: [
          { label: "GET", value: "GET" },
          { label: "POST", value: "POST" },
          { label: "PUT", value: "PUT" },
          { label: "DELETE", value: "DELETE" }
        ],
        tips: "被 data-field 的 dataFieldApiMethodProp 读取"
      },
      {
        name: "apiParams",
        label: "请求参数",
        type: "json",
        defaultValue: { pageNum: 1, pageSize: 20, scene: "dashboard" },
        tips: "被 data-field 的 dataFieldApiParamsProp 读取",
        description: "json 控件：结构化对象"
      },
      {
        name: "columns",
        label: "列配置",
        type: "column-config",
        defaultValue: [
          { label: "指标", field: "name", width: 160, align: "left" },
          { label: "当前值", field: "value", width: 120, align: "right" },
          { label: "更新时间", field: "updateTime", width: 180, align: "center" }
        ],
        tips: "每列四个属性：标题 / 字段名 / 列宽 / 对齐",
        description: "column-config 全列属性"
      },
      {
        name: "metrics",
        label: "快捷指标",
        type: "list-items",
        addLabel: "+ 添加指标",
        itemFields: [
          { name: "id", placeholder: "唯一标识", type: "input", defaultValue: "m" },
          { name: "label", placeholder: "指标名称", type: "input" },
          { name: "icon", placeholder: "指标图标", type: "icon" },
          { name: "color", placeholder: "数值颜色", type: "color", defaultValue: "#409eff" },
          { name: "value", placeholder: "当前值", type: "number", defaultValue: 0 },
          {
            name: "mode",
            placeholder: "展示格式",
            type: "select",
            defaultValue: "default",
            options: [
              { label: "原样", value: "default" },
              { label: "百分比", value: "percent" },
              { label: "金额", value: "money" },
              { label: "成功态", value: "success" }
            ]
          },
          { name: "enabled", placeholder: "启用状态", type: "switch", defaultValue: true },
          {
            name: "note",
            placeholder: "备注（多行）",
            type: "textarea",
            defaultValue: ""
          }
        ],
        tips: "list-items 覆盖全部 9 种子字段类型中的常用 7 种",
        description: "list-items：字段由 itemFields 逐项声明"
      },
      {
        name: "metricNote",
        label: "指标脚注",
        type: "code",
        defaultValue: "指标条目由 list-items 控件维护。",
        codeTitle: "指标脚注",
        codeSignature: "（仅保存字符串）",
        tips: "list-items 子字段也可以声明 code 类型，这里用独立 code 属性对照"
      },
      {
        name: "aliases",
        label: "别名列表",
        type: "string-list",
        listItemType: "input",
        addLabel: "+ 添加别名",
        placeholder: "输入别名",
        tips: "string-list + listItemType=input",
        description: "字符串数组（单行输入）"
      },
      {
        name: "palette",
        label: "颜色板",
        type: "string-list",
        listItemType: "color",
        addLabel: "+ 添加颜色",
        tips: "string-list + listItemType=color：每项是颜色选择器",
        description: "字符串数组（颜色）"
      },
      {
        name: "contact",
        label: "联系人",
        type: "object-fields",
        itemFields: [
          { name: "name", type: "input", placeholder: "姓名" },
          { name: "title", type: "input", placeholder: "职务" },
          { name: "phone", type: "input", placeholder: "联系电话" }
        ],
        tips: "object-fields：整个属性是一个对象，子字段平铺编辑",
        description: "固定结构对象"
      },
      {
        name: "exportFields",
        label: "导出列",
        type: "biz-columns",
        fieldOnly: true,
        addLabel: "+ 添加导出列",
        tips: "fieldOnly=true：只填字段名与标题，不展示列宽/渲染函数",
        description: "biz-columns 仅字段模式"
      },
      {
        name: "toolbarButtons",
        label: "工具栏按钮",
        type: "toolbar-buttons",
        tips: "按钮由 id / 图标 / 提示 / 类型 / 点击脚本 / 可用条件 六项组成",
        description: "toolbar-buttons：点击逻辑与可用条件各有一个代码弹窗"
      },
      {
        name: "tabbarItems",
        label: "标签栏",
        type: "tabbar-items",
        tips: "每项三个字段：标题 / 图标 / 跳转路由",
        description: "tabbar-items：移动端标签栏同款编辑器"
      }
    ],
    eventConfigs: [
      {
        name: "button-click",
        label: "工具栏按钮点击",
        description: "点击自定义工具栏按钮时触发",
        params: [{ name: "btn", type: "object", description: "按钮配置对象" }]
      },
      {
        name: "tab-change",
        label: "标签切换",
        description: "点击标签栏标签时触发",
        params: [{ name: "text", type: "string", description: "标签文字" }]
      }
    ],
    methods: [
      { name: "getApis", label: "读取接口配置", description: "返回四个接口属性" },
      { name: "getActiveTab", label: "读取当前标签", description: "返回当前激活标签" }
    ]
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "data-config-lab",
  name: "数据配置参数全览",
  code: "data-config-lab",
  description:
    "data-field 四参（ApiId/Url/Method/Params 两种模式）、column-config 全列属性、list-items 全子字段类型、object-fields、string-list（input/color）、biz-columns、toolbar-buttons、tabbar-items。",
  meta: DATA_CONFIG_LAB_META,
  sourcePc: DATA_CONFIG_LAB_SOURCE,
  sourceMobile: ""
};

export default example;
