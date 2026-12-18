import type { OnlineCompExample } from "./types";

const CONTROL_GALLERY_SOURCE = `<template>
  <div class="gallery" :style="cardStyle">
    <div class="gallery__header">
      <h4 class="gallery__title">
        <icon v-if="iconName" :icon="iconName" width="18" />
        <span>{{ text }}</span>
      </h4>
      <el-tag size="small" :type="enabled ? 'success' : 'info'">{{ enabled ? "启用" : "停用" }}</el-tag>
    </div>
    <p class="gallery__desc">{{ note }}</p>

    <div class="gallery__block-title">基础标量（input / textarea / number / switch / select / radio / checkbox / slider / color / icon / year）</div>
    <ul class="gallery__kv">
      <li><span>数量（number）</span><b>{{ count }}</b></li>
      <li><span>等级（select）</span><b>{{ level }}</b></li>
      <li><span>状态（radio）</span><b>{{ status }}</b></li>
      <li><span>标签（checkbox）</span><b>{{ tags.length ? tags.join(" / ") : "-" }}</b></li>
      <li><span>进度（slider）</span><b>{{ ratio }}%</b></li>
      <li><span>主题色（color）</span><b :style="{ color: themeColor }">{{ themeColor }}</b></li>
      <li><span>图标（icon）</span><b>{{ iconName || "-" }}</b></li>
      <li><span>年份（year）</span><b>{{ year }}</b></li>
    </ul>

    <div class="gallery__block-title">结构类（json / object-fields / string-list / style-object / code / column-config / data-field）</div>
    <div class="gallery__grid">
      <div class="gallery__item">
        <div class="gallery__item-title">扩展配置（json）</div>
        <pre class="gallery__pre">{{ prettyMeta }}</pre>
      </div>
      <div class="gallery__item">
        <div class="gallery__item-title">负责人（object-fields）</div>
        <pre class="gallery__pre">{{ prettyOwner }}</pre>
      </div>
      <div class="gallery__item">
        <div class="gallery__item-title">别名（string-list）</div>
        <pre class="gallery__pre">{{ aliases.join("、") || "-" }}</pre>
      </div>
      <div class="gallery__item">
        <div class="gallery__item-title">卡片样式（style-object）</div>
        <pre class="gallery__pre">{{ prettyCardStyle }}</pre>
      </div>
      <div class="gallery__item">
        <div class="gallery__item-title">代码片段（code）</div>
        <pre class="gallery__pre">{{ snippet || "-" }}</pre>
      </div>
      <div class="gallery__item">
        <div class="gallery__item-title">数据源（data-field）</div>
        <pre class="gallery__pre">{{ dataSource || "未绑定" }}</pre>
      </div>
    </div>
    <div class="gallery__block-title">列配置（column-config）</div>
    <el-table :data="columns" size="small" border>
      <el-table-column prop="label" label="标题" />
      <el-table-column prop="field" label="字段" />
      <el-table-column prop="width" label="列宽" width="90" />
      <el-table-column prop="align" label="对齐" width="90" />
    </el-table>

    <div class="gallery__block-title">业务上下文（api-select / dict-select / biz-select / biz-model-select / biz-workflow-select / biz-view-select / biz-query-plan-select / selectDept / selectPost）</div>
    <ul class="gallery__kv">
      <li><span>接口 ID</span><b>{{ apiId || "未选择" }}</b></li>
      <li><span>字典 ID</span><b>{{ dictValue || "未选择" }}</b></li>
      <li><span>业务 ID</span><b>{{ businessId || "未选择" }}</b></li>
      <li><span>数据模型 ID</span><b>{{ bizModelId || "未选择" }}</b></li>
      <li><span>工作流 ID</span><b>{{ workflowId || "未选择" }}</b></li>
      <li><span>视图 ID</span><b>{{ viewId || "未选择" }}</b></li>
      <li><span>查询方案 ID</span><b>{{ queryPlanId || "未选择" }}</b></li>
      <li><span>部门</span><b>{{ deptText }}</b></li>
      <li><span>岗位</span><b>{{ postId || "未选择" }}</b></li>
    </ul>

    <div class="gallery__block-title">列表配置（field-config / biz-columns / biz-search-fields / biz-create-form-title / list-items / toolbar-buttons / tabbar-items）</div>
    <div class="gallery__grid">
      <div class="gallery__item">
        <div class="gallery__item-title">字段配置（field-config）</div>
        <pre class="gallery__pre">{{ prettyFieldConfig }}</pre>
      </div>
      <div class="gallery__item">
        <div class="gallery__item-title">业务列（biz-columns）</div>
        <pre class="gallery__pre">{{ prettyBizColumns }}</pre>
      </div>
      <div class="gallery__item">
        <div class="gallery__item-title">查询字段（biz-search-fields）</div>
        <pre class="gallery__pre">{{ prettySearchFields }}</pre>
      </div>
      <div class="gallery__item">
        <div class="gallery__item-title">新建标题（biz-create-form-title）</div>
        <pre class="gallery__pre">{{ formTitle || "未配置" }}</pre>
      </div>
      <div class="gallery__item">
        <div class="gallery__item-title">条目（list-items）</div>
        <pre class="gallery__pre">{{ prettyListItems }}</pre>
      </div>
      <div class="gallery__item">
        <div class="gallery__item-title">工具栏按钮（toolbar-buttons）</div>
        <pre class="gallery__pre">{{ prettyToolbar }}</pre>
      </div>
      <div class="gallery__item">
        <div class="gallery__item-title">页签项（tabbar-items）</div>
        <pre class="gallery__pre">{{ prettyTabbar }}</pre>
      </div>
    </div>

    <div class="gallery__block-title">图表（series-config / y-axis-limit）</div>
    <div class="gallery__grid">
      <div class="gallery__item">
        <div class="gallery__item-title">数据系列（series-config）</div>
        <pre class="gallery__pre">{{ prettySeries }}</pre>
      </div>
      <div class="gallery__item">
        <div class="gallery__item-title">Y 轴上限（y-axis-limit）</div>
        <pre class="gallery__pre">{{ prettyAxisLimit }}</pre>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";

const props = defineProps({
  text: { type: String, default: "控件演示" },
  note: { type: String, default: "" },
  count: { type: Number, default: 0 },
  enabled: { type: Boolean, default: true },
  level: { type: String, default: "基础" },
  status: { type: String, default: "草稿" },
  tags: { type: Array, default: () => [] },
  ratio: { type: Number, default: 0 },
  themeColor: { type: String, default: "#409eff" },
  iconName: { type: String, default: "" },
  year: { type: [Number, String], default: 2026 },
  meta: { type: Object, default: () => ({}) },
  aliases: { type: Array, default: () => [] },
  owner: { type: Object, default: () => ({}) },
  cardStyle: { type: Object, default: () => ({}) },
  snippet: { type: String, default: "" },
  dataSource: { type: String, default: "" },
  columns: { type: Array, default: () => [] },
  apiId: { type: String, default: "" },
  dictValue: { type: String, default: "" },
  businessId: { type: String, default: "" },
  bizModelId: { type: String, default: "" },
  workflowId: { type: String, default: "" },
  viewId: { type: String, default: "" },
  queryPlanId: { type: String, default: "" },
  deptId: { type: [String, Array], default: "" },
  postId: { type: String, default: "" },
  fieldConfig: { type: Array, default: () => [] },
  bizColumns: { type: Array, default: () => [] },
  searchFields: { type: Array, default: () => [] },
  formTitle: { type: String, default: "" },
  listItems: { type: Array, default: () => [] },
  toolbarButtons: { type: Array, default: () => [] },
  tabbarItems: { type: Array, default: () => [] },
  series: { type: [Array, String], default: () => [] },
  axisLimit: { type: Object, default: () => ({}) }
});

const prettyMeta = computed(() => JSON.stringify(props.meta, null, 2));
const prettyOwner = computed(() => JSON.stringify(props.owner, null, 2));
const prettyCardStyle = computed(() => JSON.stringify(props.cardStyle, null, 2));
const prettyFieldConfig = computed(() => JSON.stringify(props.fieldConfig, null, 2));
const prettyBizColumns = computed(() => JSON.stringify(props.bizColumns, null, 2));
const prettySearchFields = computed(() => JSON.stringify(props.searchFields, null, 2));
const prettyListItems = computed(() => JSON.stringify(props.listItems, null, 2));
const prettyToolbar = computed(() => JSON.stringify(props.toolbarButtons, null, 2));
const prettyTabbar = computed(() => JSON.stringify(props.tabbarItems, null, 2));
const prettySeries = computed(() => {
  if (typeof props.series === "string") return props.series;
  return JSON.stringify(props.series, null, 2);
});
const prettyAxisLimit = computed(() => JSON.stringify(props.axisLimit, null, 2));
const deptText = computed(() => {
  if (Array.isArray(props.deptId)) return props.deptId.length ? props.deptId.join(", ") : "未选择";
  return props.deptId || "未选择";
});
<\/script>

<style scoped>
.gallery {
  padding: 12px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
  background: #fff;
}
.gallery__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.gallery__title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: 15px;
  color: #303133;
}
.gallery__desc {
  margin: 6px 0 10px;
  font-size: 12px;
  line-height: 1.6;
  color: #909399;
}
.gallery__block-title {
  margin: 12px 0 6px;
  font-size: 12px;
  font-weight: 600;
  color: #606266;
}
.gallery__kv {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.gallery__kv li {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 0;
  border-bottom: 1px dashed #f0f2f5;
  font-size: 12px;
  color: #606266;
}
.gallery__kv b {
  font-weight: 500;
  color: #303133;
  word-break: break-all;
}
.gallery__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.gallery__item-title {
  margin-bottom: 4px;
  font-size: 12px;
  color: #909399;
}
.gallery__pre {
  margin: 0;
  padding: 8px;
  max-height: 160px;
  overflow: auto;
  border-radius: 4px;
  background: #f5f7fa;
  font-size: 12px;
  line-height: 1.5;
  color: #303133;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
`;

const CONTROL_GALLERY_META = JSON.stringify(
  {
    platform: ["pc"],
    defaultSchema: {
      props: {
        text: "控件演示",
        note: "本组件只负责展示取值；右侧属性面板按元数据 propConfigs 生成 36 种控件，这里逐类给出完整参数。",
        count: 12,
        enabled: true,
        level: "基础",
        status: "草稿",
        tags: ["前端", "测试"],
        ratio: 60,
        themeColor: "#409eff",
        iconName: "ep:setting",
        year: 2026,
        meta: { owner: "平台组", version: 1, features: ["a", "b"] },
        aliases: ["别名一", "别名二"],
        owner: { name: "张三", title: "产品经理" },
        cardStyle: { padding: "16px", background: "#fff" },
        snippet: "// 这里演示 code 控件保存的字符串内容",
        dataSource: "/api/demo/list",
        columns: [
          { label: "名称", field: "name", width: 160, align: "left" },
          { label: "金额", field: "amount", width: 120, align: "right" }
        ],
        apiId: "",
        dictValue: "",
        businessId: "",
        bizModelId: "",
        workflowId: "",
        viewId: "",
        queryPlanId: "",
        deptId: "",
        postId: "",
        fieldConfig: [{ label: "名称", field: "name" }],
        bizColumns: [{ field: "name", label: "名称" }],
        searchFields: [{ field: "name", label: "名称", type: "input" }],
        formTitle: "{businessName} - 新建",
        listItems: [
          {
            label: "标题",
            count: 3,
            enabled: true,
            level: "high",
            mode: "a",
            color: "#67c23a",
            icon: "ep:star",
            note: "多行文本",
            script: "return 1;"
          }
        ],
        toolbarButtons: [
          { id: "refresh", icon: "ep:refresh", tooltip: "刷新", type: "primary", code: "", enabledCode: "" }
        ],
        tabbarItems: [{ text: "概览", icon: "ep:data-line", route: "/overview" }],
        series: [
          { name: "系列 A", type: "line", data: [1, 2, 3] },
          { name: "系列 B", type: "bar", data: [3, 2, 1] }
        ],
        axisLimit: { type: "fixed", value: 100, code: "" }
      }
    },
    propConfigs: [
      { name: "text", label: "标题文本", type: "input", defaultValue: "控件演示", placeholder: "输入标题", tips: "input：单行文本", description: "最基础的文本属性" },
      { name: "note", label: "描述", type: "textarea", defaultValue: "", placeholder: "支持多行输入", tips: "textarea：多行文本" },
      { name: "count", label: "数量", type: "number", defaultValue: 12, min: 0, max: 999, step: 1, tips: "number：min/max/step" },
      { name: "enabled", label: "启用", type: "switch", defaultValue: true, tips: "switch：布尔值" },
      {
        name: "level",
        label: "等级",
        type: "select",
        defaultValue: "基础",
        placeholder: "请选择等级",
        options: [
          { label: "基础", value: "基础" },
          { label: "高级", value: "高级" }
        ],
        tips: "select：options 数组"
      },
      {
        name: "status",
        label: "状态",
        type: "radio",
        defaultValue: "草稿",
        options: [
          { label: "草稿", value: "草稿" },
          { label: "已发布", value: "已发布" }
        ],
        tips: "radio：单选按钮组"
      },
      {
        name: "tags",
        label: "标签",
        type: "checkbox",
        defaultValue: ["前端"],
        options: [
          { label: "前端", value: "前端" },
          { label: "后端", value: "后端" },
          { label: "测试", value: "测试" }
        ],
        tips: "checkbox：多选，值为数组"
      },
      { name: "ratio", label: "进度", type: "slider", defaultValue: 60, min: 0, max: 100, step: 5, tips: "slider：滑块" },
      { name: "themeColor", label: "主题色", type: "color", defaultValue: "#409eff", tips: "color：颜色选择器" },
      { name: "iconName", label: "图标", type: "icon", defaultValue: "ep:setting", tips: "icon：图标选择器", description: "移动端可限定 iconLibraries 为 vant" },
      { name: "year", label: "年份", type: "year", defaultValue: 2026, tips: "year：年份选择" },
      { name: "meta", label: "扩展配置", type: "json", defaultValue: { owner: "平台组", version: 1 }, tips: "json：对象或数组" },
      { name: "aliases", label: "别名列表", type: "string-list", addLabel: "+ 添加别名", placeholder: "输入别名", tips: "string-list：字符串数组" },
      {
        name: "owner",
        label: "负责人",
        type: "object-fields",
        itemFields: [
          { name: "name", type: "input", placeholder: "姓名" },
          { name: "title", type: "input", placeholder: "职务" }
        ],
        tips: "object-fields：固定结构对象"
      },
      {
        name: "cardStyle",
        label: "卡片样式",
        type: "style-object",
        defaultValue: { padding: "16px", background: "#fff" },
        tips: "style-object：批量 CSS 键值对"
      },
      {
        name: "snippet",
        label: "代码片段",
        type: "code",
        defaultValue: "// 这里演示 code 控件保存的字符串内容",
        codeTitle: "代码片段",
        codeSignature: "（仅保存字符串，不参与执行）"
      },
      {
        name: "dataSource",
        label: "数据源地址",
        type: "data-field",
        dataFieldApiUrlProp: "dataSource",
        placeholder: "如 data.list",
        tips: "data-field：直连模式"
      },
      {
        name: "columns",
        label: "字段列",
        type: "column-config",
        defaultValue: [{ label: "名称", field: "name", width: 160, align: "left" }],
        tips: "column-config：标题/字段/列宽/对齐"
      },
      { name: "apiId", label: "接口选择", type: "api-select", placeholder: "选择接口管理中的接口", tips: "api-select：来自页面接口定义" },
      { name: "dictValue", label: "字典选择", type: "dict-select", placeholder: "选择数据字典", tips: "dict-select：可配 dictShape 限定形态" },
      { name: "businessId", label: "业务选择", type: "biz-select", placeholder: "选择业务", tips: "biz-select：先模块后业务" },
      { name: "bizModelId", label: "数据模型", type: "biz-model-select", placeholder: "先选择业务", tips: "biz-model-select：随 businessId 联动" },
      { name: "workflowId", label: "工作流", type: "biz-workflow-select", placeholder: "选择工作流", tips: "biz-workflow-select" },
      { name: "viewId", label: "业务视图", type: "biz-view-select", placeholder: "选择视图", tips: "biz-view-select" },
      {
        name: "queryPlanId",
        label: "查询方案",
        type: "biz-query-plan-select",
        placeholder: "选择查询方案",
        queryPlanScene: "LIST",
        multiple: false,
        tips: "biz-query-plan-select：queryPlanScene 限定场景"
      },
      { name: "deptId", label: "部门", type: "selectDept", placeholder: "选择部门", selectMultiple: true, tips: "selectDept：selectMultiple 控制多选" },
      { name: "postId", label: "岗位", type: "selectPost", placeholder: "选择岗位", selectMultiple: false, tips: "selectPost" },
      {
        name: "fieldConfig",
        label: "字段配置",
        type: "field-config",
        defaultValue: [{ label: "名称", field: "name" }],
        fieldSource: "bizTable",
        tips: "field-config：fieldSource 决定字段候选来源"
      },
      {
        name: "bizColumns",
        label: "业务列",
        type: "biz-columns",
        defaultValue: [{ field: "name", label: "名称" }],
        fieldOnly: false,
        addLabel: "+ 添加列",
        tips: "biz-columns：fieldOnly=true 时只填字段"
      },
      { name: "searchFields", label: "查询字段", type: "biz-search-fields", tips: "biz-search-fields：字段+标签+控件+算子" },
      { name: "formTitle", label: "新建标题", type: "biz-create-form-title", defaultValue: "{businessName} - 新建", tips: "biz-create-form-title：变量化标题模板" },
      {
        name: "listItems",
        label: "条目列表",
        type: "list-items",
        addLabel: "+ 添加条目",
        listItemAutoId: true,
        itemFields: [
          { name: "label", type: "input", placeholder: "名称" },
          { name: "count", type: "number", placeholder: "数量", defaultValue: 0 },
          { name: "enabled", type: "switch", placeholder: "启用", defaultValue: true },
          {
            name: "level",
            type: "select",
            placeholder: "级别",
            defaultValue: "normal",
            options: [
              { label: "普通", value: "normal" },
              { label: "重要", value: "high" }
            ]
          },
          {
            name: "mode",
            type: "radio",
            placeholder: "模式",
            defaultValue: "a",
            options: [
              { label: "模式 A", value: "a" },
              { label: "模式 B", value: "b" }
            ]
          },
          { name: "color", type: "color", placeholder: "颜色", defaultValue: "#409eff" },
          { name: "icon", type: "icon", placeholder: "图标" },
          { name: "note", type: "textarea", placeholder: "备注" },
          { name: "script", type: "code", placeholder: "脚本" }
        ],
        tips: "list-items：子字段支持 input/number/switch/select/radio/color/icon/textarea/code 九种"
      },
      {
        name: "toolbarButtons",
        label: "工具栏按钮",
        type: "toolbar-buttons",
        tips: "toolbar-buttons：图标/类型/提示/点击脚本/可用条件"
      },
      { name: "tabbarItems", label: "页签项", type: "tabbar-items", tips: "tabbar-items：标题/图标/路由" },
      {
        name: "series",
        label: "图表系列",
        type: "series-config",
        defaultValue: [{ name: "系列 A", type: "line", data: [1, 2, 3] }],
        tips: "series-config：name/type/data/area/stack"
      },
      {
        name: "axisLimit",
        label: "Y 轴界限",
        type: "y-axis-limit",
        axisIndex: 0,
        limitType: "max",
        axisName: "数值",
        defaultValue: { type: "fixed", value: 100, code: "" },
        tips: "y-axis-limit：自动/固定值/函数"
      }
    ],
    eventConfigs: [],
    methods: []
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "control-gallery",
  name: "属性控件矩阵",
  code: "control-gallery",
  description:
    "36 种内置属性控件全矩阵：基础标量、结构类、业务上下文、列表配置、图表配置，每类都带完整参数（options/min/max/step/placeholder/tips/description/platform 等）。",
  meta: CONTROL_GALLERY_META,
  sourcePc: CONTROL_GALLERY_SOURCE,
  sourceMobile: ""
};

export default example;
