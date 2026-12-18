<template>
  <el-drawer
    v-model="visible"
    title="在线组件使用说明"
    size="min(1024px, 92vw)"
    destroy-on-close
    :close-on-click-modal="false"
  >
    <div ref="bodyRef" class="guide-body" @scroll="onScroll">
      <aside class="guide-anchor">
        <div
          v-for="(section, index) in sections"
          :key="section.id"
          class="anchor-item"
          :class="{ active: activeId === section.id }"
          @click="jump(section.id)"
        >
          <span class="anchor-index">{{ pad(index) }}</span>
          <span class="anchor-text">{{ section.title }}</span>
        </div>
      </aside>

      <div class="guide-content">
        <div class="guide-lead">
          <div class="guide-lead__title">一句话理解在线组件</div>
          <div class="guide-lead__text">
            在线写 SFC，保存时编译成产物入库，运行时只求值产物，适合需要构建复杂组件但又不想重新打包前端源码的场景。
          </div>
        </div>

        <section v-for="(section, index) in sections" :id="section.id" :key="section.id" class="sec">
          <div class="sec-head">
            <span class="sec-index">{{ pad(index) }}</span>
            <h3 class="sec-title">{{ section.title }}</h3>
          </div>

          <div class="sec-body">
            <template v-for="(block, blockIndex) in section.blocks" :key="blockIndex">
              <p v-if="block.type === 'p'" class="sec-desc">
                <template v-for="(seg, segIndex) in segments(block.text)" :key="segIndex">
                  <code v-if="seg.code" class="inline-code">{{ seg.text }}</code>
                  <span v-else>{{ seg.text }}</span>
                </template>
              </p>

              <ul v-else-if="block.type === 'list'" class="sec-list">
                <li v-for="(item, itemIndex) in block.items" :key="itemIndex">
                  <template v-for="(seg, segIndex) in segments(item)" :key="segIndex">
                    <code v-if="seg.code" class="inline-code">{{ seg.text }}</code>
                    <span v-else>{{ seg.text }}</span>
                  </template>
                </li>
              </ul>

              <CodeBlock
                v-else-if="block.type === 'code'"
                class="guide-code"
                :title="block.title"
                :code="block.code"
                :language="block.language"
              />

              <div v-else-if="block.type === 'table'" class="guide-table">
                <table>
                  <thead>
                    <tr>
                      <th v-for="head in block.head" :key="head">{{ head }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(row, rowIndex) in block.rows" :key="rowIndex">
                      <td v-for="(cell, cellIndex) in row" :key="cellIndex">
                        <template v-for="(seg, segIndex) in segments(cell)" :key="segIndex">
                          <code v-if="seg.code" class="inline-code">{{ seg.text }}</code>
                          <span v-else>{{ seg.text }}</span>
                        </template>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div v-else-if="block.type === 'kv'" class="guide-kv">
                <div v-for="item in block.items" :key="item.label" class="guide-kv__item">
                  <span class="guide-kv__label" :style="{ width: block.labelWidth || '110px' }">{{ item.label }}</span>
                  <span class="guide-kv__value">
                    <template v-for="(seg, segIndex) in segments(item.value)" :key="segIndex">
                      <code v-if="seg.code" class="inline-code">{{ seg.text }}</code>
                      <span v-else>{{ seg.text }}</span>
                    </template>
                  </span>
                </div>
              </div>

              <div v-else class="tip" :class="block.level">
                <span class="tip-mark">{{ TIP_MARKS[block.level] }}</span>
                <span class="tip-text">
                  <template v-for="(seg, segIndex) in segments(block.text)" :key="segIndex">
                    <code v-if="seg.code" class="inline-code">{{ seg.text }}</code>
                    <span v-else>{{ seg.text }}</span>
                  </template>
                </span>
              </div>
            </template>
          </div>
        </section>
      </div>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { nextTick, ref } from "vue";
import CodeBlock from "./CodeBlock.vue";

defineOptions({ name: "OnlineCompGuideDrawer" });

interface TextSegment {
  text: string;
  code?: boolean;
}

type GuideBlock =
  | { type: "p"; text: string }
  | { type: "list"; items: string[] }
  | { type: "code"; title?: string; code: string; language?: "vue-sfc" | "json" | "text" }
  | { type: "tip"; level: "info" | "warn" | "success"; text: string }
  | { type: "table"; head: string[]; rows: string[][] }
  | { type: "kv"; labelWidth?: string; items: Array<{ label: string; value: string }> };

interface GuideSection {
  id: string;
  title: string;
  blocks: GuideBlock[];
}

const TIP_MARKS: Record<"info" | "warn" | "success", string> = {
  info: "i",
  warn: "!",
  success: "✓"
};

const visible = ref(false);
const bodyRef = ref<HTMLElement>();
const activeId = ref("sec-what");

const MINIMAL_SFC = `<template>
  <div class="my-box">
    <div class="my-box__title">{{ title }}</div>
    <slot></slot>
  </div>
</template>

<script setup>
defineProps({
  title: { type: String, default: "标题" },
  disabled: { type: Boolean, default: false }
});
<\/script>

<style scoped>
.my-box {
  padding: 12px;
  border: 1px solid #e4e7ed;
  border-radius: 6px;
}
.my-box__title {
  margin-bottom: 8px;
  font-weight: 600;
}
</style>`;

const META_JSON = `{
  "isContainer": true,
  "slots": [
    { "key": "default", "label": "内容区", "default": true }
  ],
  "defaultSchema": {
    "props": { "title": "标题" }
  },
  "propConfigs": [
    { "name": "title", "label": "标题", "type": "input", "defaultValue": "标题" }
  ],
  "eventConfigs": [],
  "methods": [],
  "respondsTo": ["disabled", "readonly", "loading"]
}`;

const FORM_SFC = `<template>
  <input
    class="online-input"
    :value="modelValue"
    :disabled="disabled || readonly"
    @input="onInput"
  />
</template>

<script setup>
const props = defineProps({
  modelValue: { type: String, default: "" },
  disabled: { type: Boolean, default: false },
  readonly: { type: Boolean, default: false }
});
const emit = defineEmits(["update:modelValue"]);
function onInput(event) {
  emit("update:modelValue", event.target.value);
}
<\/script>`;

const FORM_META = `{
  "isContainer": false,
  "respondsTo": ["disabled", "readonly", "loading"],
  "defaultSchema": { "input": true, "props": {} },
  "propConfigs": [],
  "eventConfigs": [],
  "methods": []
}`;

const SUB_TABLE_META = `{
  "isContainer": true,
  "ownedTable": true,
  "defaultSchema": {
    "props": {
      "columns": [
        { "field": "productName", "label": "商品" },
        { "field": "qty", "label": "数量" }
      ]
    }
  }
}`;

const SUB_TABLE_SFC = `<template>
  <div class="rows">
    <div v-for="(row, index) in modelValue" :key="row.id || index" class="rows__item">
      <input
        :value="row.productName"
        :disabled="sdk.perm.isRowLocked(props, row) || !sdk.perm.isColumnWritable(props, 'productName')"
        @input="update(index, 'productName', $event.target.value)"
      />
      <button v-if="sdk.perm.canDeleteRow(props)" @click="remove(index)">删除</button>
    </div>
    <button v-if="sdk.perm.canCreateRow(props)" @click="add">新增一行</button>
  </div>
</template>

<script setup>
import { onlineComponentSdk as sdk } from "@open-loom.com/sdk";

const props = defineProps({
  modelValue: { type: Array, default: () => [] }
});
const emit = defineEmits(["update:modelValue"]);

function update(index, field, value) {
  const rows = props.modelValue.map((row, i) => (i === index ? { ...row, [field]: value } : row));
  emit("update:modelValue", rows);
}
function add() {
  emit("update:modelValue", [...props.modelValue, {}]);
}
function remove(index) {
  emit("update:modelValue", props.modelValue.filter((_, i) => i !== index));
}
<\/script>`;

const PROP_TYPE_ROWS: string[][] = [
  ["input / textarea", "单行/多行文本", "placeholder、disabled"],
  ["number / slider", "数字/滑块", "min、max、step"],
  ["switch / color / year", "开关/颜色/年份", "defaultValue 为对应类型"],
  ["select / radio / checkbox", "选项类控件", "`options` 数组；函数形态无法 JSON 化"],
  ["json", "结构化值", "对话框内编辑 JSON"],
  ["icon", "图标选择", "存 `ep:xxx` 图标名，可配 iconLibraries"],
  ["column-config", "列配置表格", "`[{ field, label, width, align }]`"],
  ["string-list", "字符串列表", "每行一个值；可配 addLabel"],
  ["object-fields", "对象字段", "itemFields 声明字段，值为对象"],
  ["style-object", "样式键值对", "CSS 属性 → 值"],
  ["data-field", "数据字段/接口绑定", "依赖设计器接口上下文，元数据仅存静态值"],
  ["api-select / dict-select / biz-*", "接口/字典/业务选择", "依赖运行上下文，元数据仅存静态值"],
  ["code", "代码弹窗编辑", "codeTitle、codeSignature、codeExamples 等"],
  ["series-config / y-axis-limit", "图表系列/Y 轴界限", "图表类组件的专属控件"],
  ["biz-columns / biz-search-fields", "业务列/搜索字段选择", "依赖业务表上下文，仅存静态值"]
];

const catalogRows: string[][] = [
  ["基础", "`ElButton`、`ElInput`、`ElSelect`、`ElTable`、`ElForm`", "Element Plus 表单与表格"],
  ["布局", "`ElRow`、`ElCol`、`ElCard`、`ElTabs`", "常用 PC 布局"],
  ["业务", "`SelectDept`、`SelectUser`、`SelectRole`、`SelectPost`", "平台业务选择器，自带数据加载"],
  ["业务", "`ProTable`、`TreeFilter`、`Upload`、`RichTextEditor`", "高级组件，需自行提供完整属性"],
  ["图表", "`ECharts`", "传 `:option` 渲染 ECharts"],
  ["图标", "`<icon icon=\"ep:setting\" />`", "iconify 图标组件（双端可用）"],
  ["移动端", "`van-List`、`van-PullRefresh`、`van-Cell`、`van-Tag`、`van-Empty`", "Vant 全量组件"]
];

const EXAMPLE_ROWS: string[][] = [
  ["树筛选页签 tree-filter-tabs", "PC", "三具名插槽、容器、事件与方法"],
  ["插槽卡片容器 slot-card", "双端", "多插槽容器"],
  ["表单联动字段 form-linkage", "双端", "双向绑定、respondsTo 全响应"],
  ["指标卡片 stat-cards", "双端", "number/color/select/switch、icon 图标值"],
  ["查询表格 query-table", "PC", "sdk.http、column-config、data-field、code"],
  ["趋势图表 echarts-trend", "PC", "全局 ECharts、series-config、y-axis-limit"],
  ["部门选择字段 biz-dept-select", "PC", "全局 SelectDept、v-model、disabled/readonly"],
  ["属性控件矩阵 control-gallery", "PC", "36 种属性控件全矩阵（含业务上下文与列表配置）"],
  ["代码参数全览 code-lab", "PC", "code 控件全部参数：预检模式、多段示例、补全、诊断 owner"],
  ["数据配置全览 data-config-lab", "PC", "data-field 四参、column-config、list-items、toolbar-buttons、tabbar-items"],
  ["图表参数全览 chart-lab", "PC", "series-config 双轴/面积、y-axis-limit 三模式、json 结构化数据"],
  ["样式配置全览 style-config-lab", "双端", "styleConfigs 全类型、根元素自动注入 + designerStyle 内部注入"],
  ["双端差异化实现 platform-pair-lab", "双端", "PC/移动两套源码共用属性，platform 限定属性按端过滤"],
  ["移动端卡片列表 mobile-card-list", "移动", "Vant List/PullRefresh、platform 限定"],
  ["移动端组件全览 mobile-gallery", "移动", "Vant 公告栏/搜索/指标/进度/单元格/步进器/按钮"],
  ["明细表格容器 detail-grid", "PC", "ownedTable + columns + __rowPerm"],
  ["权限与接口演示 perm-demo", "双端", "sdk.perm 与 sdk.http 完整用法"]
];

const sections: GuideSection[] = [
  {
    id: "sec-what",
    title: "能做什么",
    blocks: [
      {
        type: "p",
        text: "在线组件用于实现平台内置物料无法覆盖的复杂界面（如左树右内容、多插槽卡片、表单联动字段）。编写的是标准 Vue 单文件组件，保存或发布时在浏览器端编译为产物 JSON 入库，正式页面只加载产物求值。"
      },
      {
        type: "list",
        items: [
          "仅平台级角色（超管）可进入在线组件库维护，与其他设计器物料一样拖入画布使用。",
          "同一组件编码在 PC 端与移动端各存一份源码与产物，运行时按当前设备取用。",
          "组件可声明多具名插槽，画布中会出现对应的拖放区。",
          "表单字段型组件会由平台自动套上标签、必填与校验（PC 用 el-form-item，移动端用 van-field）。"
        ]
      }
    ]
  },
  {
    id: "sec-first",
    title: "写第一个组件",
    blocks: [
      { type: "p", text: "新建时默认给出一份可直接保存的最小源码，把它改成自己的结构即可。以下是最小可用示例：" },
      { type: "code", title: "PC 端源码", code: MINIMAL_SFC },
      {
        type: "tip",
        level: "info",
        text: "组件编码只能由小写字母、数字和短横线组成，以字母开头，2–50 位；编码决定设计器中的类型 `x-online-{code}`，创建后不可修改。"
      }
    ]
  },
  {
    id: "sec-deps",
    title: "依赖与编译规则",
    blocks: [
      {
        type: "list",
        items: [
          'import 白名单仅限 `"vue"` 与 `"@open-loom.com/sdk"`，其余裸模块直接编译失败。',
          '只支持具名导入（`import { ref } from "vue"`）；默认导入、命名空间导入（`import * as`）与副作用导入（`import "x"`）都会报错。',
          "Element Plus 组件与 EP 图标在 PC 端模板中可直接使用（平台已全局注册）；移动端不注册 Element Plus，请只用原生元素或 Vant 组件。",
          "样式请写在 `<style scoped>` 中：平台按组件编码生成独立作用域，不同在线组件之间不会互相污染。",
          "编译错误会列出源码行号，点击错误条目可直接定位到编辑器对应行；输入时编辑器会在 800ms 后给出同样的行内波浪线。"
        ]
      }
    ]
  },
  {
    id: "sec-catalog",
    title: "可用组件清单",
    blocks: [
      {
        type: "p",
        text: "PC 端全局注册了 Element Plus 全量组件、`@element-plus/icons-vue` 图标与框架自带的业务组件；移动端全局注册 Vant 全量组件。编辑页右上角「可用组件」抽屉可搜索、查看常用属性并一键插入片段，源码编辑器输入 `<` 也会唤出组件补全。"
      },
      { type: "table", head: ["分类", "组件示例", "说明"], rows: catalogRows },
      {
        type: "tip",
        level: "warn",
        text: '`ProTable`、`WorkflowEditor` 等强上下文组件虽已全局注册，但依赖路由、权限或设计器上下文，在线组件内使用属高级用法，需自行提供完整属性并验证。'
      },
      {
        type: "tip",
        level: "info",
        text: '组件清单不收录图标组件：图标统一写 `<icon icon="ep:xxx" />`（iconify）或使用组件自身的 icon 属性，不要直接写 EP 图标组件名。'
      }
    ]
  },
  {
    id: "sec-meta",
    title: "元数据字段",
    blocks: [
      {
        type: "p",
        text: "元数据决定组件在设计器中的能力（属性面板、事件、插槽、默认 Schema），与源码一起保存。编辑页「元数据配置」抽屉提供可视化与高级 JSON 双视图。"
      },
      {
        type: "list",
        items: [
          "isContainer：是否容器。缺省按 slots 是否为空推断。",
          "slots：具名插槽声明，元素为 `{ key, label, default? }`；default 为 true 表示默认插槽。",
          "defaultSchema：拖入画布时的默认 Schema，可预置 props、input、columns 等。",
          "propConfigs / styleConfigs：属性面板与样式面板的配置项（name/label/type/defaultValue 等）。",
          "eventConfigs：事件面板配置；methods：暴露给页面事件调用的方法。",
          'platform：支持平台，缺省 `["pc", "mobile"]`；单端组件请显式限定。编辑页顶部「适用平台」是唯一编辑入口。',
          'respondsTo：运行时状态响应声明，表单类组件应含 `"disabled"`。',
          "ownedTable：设为 true 表示明细容器，平台会下发 `__rowPerm` / `__columnPerms`。"
        ]
      },
      { type: "code", title: "元数据示例", code: META_JSON, language: "json" }
    ]
  },
  {
    id: "sec-props",
    title: "属性控件速查",
    blocks: [
      {
        type: "p",
        text: "`propConfigs[].type` 支持 36 种控件。「元数据配置」抽屉会按控件类型动态展开专属字段（如 code*、dataField*、queryPlan*、itemFields），与设计器内置组件的属性面板配置同一套元数据模型。"
      },
      { type: "table", head: ["控件类型", "用途", "关键字段/说明"], rows: PROP_TYPE_ROWS },
      {
        type: "tip",
        level: "warn",
        text: "`options`、`min`、`max`、`validate`、`show` 等字段的函数形态无法用 JSON 表达：编辑页只接受静态数组/值，需要动态逻辑请在源码内实现。"
      },
      {
        type: "tip",
        level: "info",
        text: "`styleConfigs` 已接入设计器样式页签：配置项会追加为「组件自定义样式」分组，写入 `schema.style` 并对组件根元素生效。内部元素需要独立样式时，请在源码声明 `designerStyle` prop（`defineProps({ designerStyle: Object })`）并绑定到目标元素上；可继承属性（color / font-size / font-family / line-height）会自动传到内部，padding / background / border / border-radius / width / opacity 只作用于根元素。"
      }
    ]
  },
  {
    id: "sec-slot",
    title: "插槽与设计态",
    blocks: [
      {
        type: "list",
        items: [
          "画布中容器型在线组件显示为线框：每个声明的插槽一个拖放区，可拖入任意内置或在线组件。",
          "插槽内的组件支持选中、复制、删除、排序；排序会单独记录一步撤销。",
          "拖拽经过插槽时高亮当前槽，空槽会提示插槽名称。",
          "非容器型在线组件在设计态直接渲染草稿产物；尚无产物时显示灰框占位。"
        ]
      }
    ]
  },
  {
    id: "sec-perm",
    title: "字段权限响应",
    blocks: [
      {
        type: "p",
        text: "在线组件作为表单字段（`defaultSchema.input = true` 且绑定字段）时，会自动被表单包装器包住，标签、必填提示与校验由平台处理；组件内部需要消费 disabled / readonly / loading 三个运行时状态。"
      },
      { type: "code", title: "表单字段型源码", code: FORM_SFC },
      { type: "code", title: "对应元数据", code: FORM_META, language: "json" },
      {
        type: "tip",
        level: "warn",
        text: "四个权限档位的落点是：REQUIRED → 必填且可写；EDITABLE → 可写；READONLY → disabled=true；HIDDEN → 不渲染。声明了 respondsTo 就必须在组件里真正消费对应属性，否则只读会失效。"
      }
    ]
  },
  {
    id: "sec-subtable",
    title: "明细容器行列权限",
    blocks: [
      {
        type: "p",
        text: "明细容器需在元数据声明 `ownedTable: true`，并在 `defaultSchema.props.columns` 声明列字段（与内置明细容器同构），平台才会下发行权限 `__rowPerm` 与列权限 `__columnPerms`。"
      },
      { type: "code", title: "明细容器元数据", code: SUB_TABLE_META, language: "json" },
      { type: "code", title: "用 SDK 消费行列权限", code: SUB_TABLE_SFC },
      {
        type: "tip",
        level: "info",
        text: "`onlineComponentSdk.perm` 提供 row / canCreateRow / canDeleteRow / isRowLocked / isColumnWritable / isColumnHidden，口径与平台内置明细容器一致。"
      }
    ]
  },
  {
    id: "sec-publish",
    title: "保存与发布",
    blocks: [
      {
        type: "list",
        items: [
          "保存草稿：编译并入库存草稿，设计器与编辑页预览立即使用最新草稿产物；草稿不校验完整性，双端可暂时为空。",
          "发布：把当前草稿产物固化为正式版本，正式页面立即生效；发布时按平台校验——双端要求两端源码与产物齐全，单端只校验本端。",
          "平台：编辑页顶部「适用平台」为单一入口，支持双端 / 仅 PC / 仅移动端；单端页面不展示另一端的源码页签与预览。",
          "平台变更：未发布可自由切换；已发布只能放宽（单端 → 双端），不能收窄（双端 → 单端），避免另一端已引用页面失效。",
          "编辑页预览读取草稿产物；正式页面只读已发布产物。非平台级角色不会请求草稿接口。",
          "版本对比：差异计数、上一处/下一处跳转、忽略空白、折叠未变区域、并排/行内切换全部可用。",
          "删除或停用组件前请确认没有页面仍在使用，否则页面将无法渲染该组件。"
        ]
      }
    ]
  },
  {
    id: "sec-example",
    title: "内置示例",
    blocks: [
      { type: "table", head: ["示例", "平台", "演示要点"], rows: EXAMPLE_ROWS },
      { type: "p", text: "编辑页「示例模板」可把示例插入当前编辑内容；列表页「从示例创建」可一键生成草稿并进入编辑。" }
    ]
  },
  {
    id: "sec-errors",
    title: "常见错误",
    blocks: [
      {
        type: "list",
        items: [
          "「未知组件」或页面不渲染：组件未发布，或已停用/删除；正式页面只认已发布产物。",
          "保存后正式页面没变化：保存的是草稿，需要点击发布。",
          '编译报「仅支持白名单模块」：检查 import 来源，只允许 `vue` 与 `@open-loom.com/sdk`。',
          "编译报「不支持默认导入」：把 `import Xxx from` 改成具名导入。",
          "设计器里看不到组件：确认组件状态为已发布且启用，再重新进入设计器。",
          "属性面板没有新属性：确认 propConfigs 的 name 与源码 props 一致，且组件已重新发布。",
          "只读不生效：组件没消费 disabled / readonly，或在元数据里漏了 respondsTo。"
        ]
      }
    ]
  }
];

/** 行内反引号 → code chip 的轻量切分（不使用 v-html） */
function segments(text: string): TextSegment[] {
  return String(text)
    .split("`")
    .map((part, index) => ({ text: part, code: index % 2 === 1 }))
    .filter(part => part.text !== "");
}

function pad(index: number): string {
  return String(index + 1).padStart(2, "0");
}

function open() {
  visible.value = true;
  activeId.value = sections[0].id;
  nextTick(() => bodyRef.value?.scrollTo({ top: 0 }));
}

function jump(id: string) {
  activeId.value = id;
  const target = bodyRef.value?.querySelector<HTMLElement>(`#${id}`);
  target?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function onScroll() {
  const container = bodyRef.value;
  if (!container) return;
  let current = sections[0].id;
  for (const section of sections) {
    const el = container.querySelector<HTMLElement>(`#${section.id}`);
    if (el && el.offsetTop - container.offsetTop <= container.scrollTop + 24) current = section.id;
  }
  activeId.value = current;
}

defineExpose({ open });
</script>

<style scoped lang="scss">
.guide-body {
  display: flex;
  gap: 20px;
  height: 100%;
  overflow-y: auto;
  padding: 0 4px 24px 0;
  scroll-behavior: smooth;
}

.guide-anchor {
  position: sticky;
  top: 0;
  align-self: flex-start;
  width: 176px;
  flex-shrink: 0;
  padding: 4px 0;
  border-right: 1px solid var(--el-border-color-lighter);
}

.anchor-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  border-right: 2px solid transparent;
  transition: background 0.2s, color 0.2s;

  &:hover {
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }

  &.active {
    color: var(--el-color-primary);
    border-right-color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    font-weight: 600;
  }
}

.anchor-index {
  width: 18px;
  flex-shrink: 0;
  font-size: 11px;
  opacity: 0.7;
  font-variant-numeric: tabular-nums;
}

.anchor-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.guide-content {
  flex: 1;
  min-width: 0;
}

.guide-lead {
  margin-bottom: 18px;
  padding: 12px 14px;
  border: 1px solid var(--el-color-primary-light-7);
  border-radius: 8px;
  background: linear-gradient(135deg, var(--el-color-primary-light-9), var(--el-bg-color));
}

.guide-lead__title {
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-color-primary);
}

.guide-lead__text {
  font-size: 13px;
  line-height: 1.75;
  color: var(--el-text-color-regular);
}

.sec {
  margin-bottom: 18px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-bg-color);
  overflow: hidden;
}

.sec-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-lighter);
}

.sec-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  background: var(--el-color-primary);
  font-size: 11px;
  font-weight: 600;
  color: #fff;
  font-variant-numeric: tabular-nums;
}

.sec-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.sec-body {
  padding: 12px 14px 4px;
}

.sec-desc {
  margin: 0 0 10px;
  font-size: 13px;
  line-height: 1.8;
  color: var(--el-text-color-regular);
}

.sec-list {
  margin: 0 0 10px;
  padding-left: 18px;

  li {
    margin-bottom: 5px;
    font-size: 13px;
    line-height: 1.8;
    color: var(--el-text-color-regular);
  }
}

.inline-code {
  padding: 1px 5px;
  border-radius: 3px;
  background: var(--el-fill-color-light);
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  color: var(--el-color-primary);
}

.guide-code {
  margin-bottom: 10px;
}

.guide-table {
  margin-bottom: 10px;
  overflow-x: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
  }

  th,
  td {
    padding: 7px 10px;
    border-bottom: 1px solid var(--el-border-color-lighter);
    text-align: left;
    vertical-align: top;
    line-height: 1.7;
    color: var(--el-text-color-regular);
  }

  th {
    background: var(--el-fill-color-lighter);
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  tbody tr:last-child td {
    border-bottom: none;
  }

  tbody tr:hover td {
    background: var(--el-fill-color-lighter);
  }
}

.guide-kv {
  margin-bottom: 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  overflow: hidden;

  &__item {
    display: flex;
    gap: 12px;
    padding: 7px 10px;
    border-bottom: 1px solid var(--el-border-color-lighter);
    font-size: 12px;
    line-height: 1.7;

    &:last-child {
      border-bottom: none;
    }
  }

  &__label {
    flex-shrink: 0;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__value {
    flex: 1;
    min-width: 0;
    color: var(--el-text-color-regular);
    word-break: break-all;
  }
}

.tip {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
  padding: 8px 10px;
  border-radius: 6px;
  border-left: 3px solid transparent;
  font-size: 12px;
  line-height: 1.75;

  &.info {
    border-left-color: var(--el-color-info);
    background: var(--el-color-info-light-9);
    color: var(--el-text-color-regular);
  }

  &.warn {
    border-left-color: var(--el-color-warning);
    background: var(--el-color-warning-light-9);
    color: var(--el-color-warning-dark-2);
  }

  &.success {
    border-left-color: var(--el-color-success);
    background: var(--el-color-success-light-9);
    color: var(--el-color-success-dark-2);
  }
}

.tip-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  margin-top: 2px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.06);
  font-size: 11px;
  font-weight: 700;
  color: inherit;
}

.tip-text {
  min-width: 0;
}
</style>
