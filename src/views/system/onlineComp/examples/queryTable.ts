import type { OnlineCompExample } from "./types";

const QUERY_TABLE_SOURCE = `<template>
  <div class="query-table">
    <div class="query-table__bar">
      <span class="query-table__title">{{ title }}</span>
      <SchemaCellRenderer
        v-for="(item, index) in headerChildren"
        :key="'header-' + index"
        :schema="item"
        :mode="host.mode"
      />
      <span class="query-table__spacer" />
      <template v-if="!headerChildren.length">
        <el-input
          v-model="keyword"
          size="small"
          clearable
          placeholder="输入关键字后回车"
          style="width: 200px"
          @keyup.enter="load"
        />
        <el-button size="small" :loading="innerLoading" :disabled="disabled" @click="load">查询</el-button>
      </template>
      <SchemaCellRenderer
        v-for="(item, index) in headerRightChildren"
        :key="'header-right-' + index"
        :schema="item"
        :mode="host.mode"
      />
    </div>
    <el-table
      v-loading="innerLoading || loading"
      :data="pageRows"
      :stripe="stripe"
      :border="border"
      size="small"
      @row-click="handleRowClick"
    >
      <el-table-column type="index" width="50" label="#" />
      <el-table-column v-for="col in effectiveColumns" :key="col.field" :prop="col.field" :label="col.label" :width="col.width || ''">
        <template #default="{ row }">
          <el-tag v-if="col.field === 'status'" size="small" :type="row.status === '已完成' ? 'success' : 'warning'">
            {{ row.status }}
          </el-tag>
          <span v-else>{{ row[col.field] }}</span>
        </template>
      </el-table-column>
      <el-table-column v-if="columns.length === 0" label="提示" prop="code" />
    </el-table>
    <div class="query-table__footer">
      <span class="query-table__note">{{ cellNote }}</span>
      <el-pagination
        v-model:current-page="page"
        :page-size="pageSize"
        :total="total"
        layout="total, prev, pager, next"
        size="small"
        background
      />
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";
import { onlineComponentSdk as sdk } from "@open-loom.com/sdk";

const props = defineProps({
  title: { type: String, default: "明细列表" },
  apiUrl: { type: String, default: "" },
  columns: { type: Array, default: () => [] },
  pageSize: { type: Number, default: 5 },
  stripe: { type: Boolean, default: true },
  border: { type: Boolean, default: false },
  cellNote: { type: String, default: "" },
  disabled: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  __host: { type: Object, default: () => ({}) }
});

const emit = defineEmits(["row-click", "loaded"]);

const host = computed(() => props.__host || {});
const headerChildren = computed(() => host.value.headerChildren || []);
const headerRightChildren = computed(() => host.value.headerRightChildren || []);

const demoRows = [
  { id: 1, code: "SO-1001", name: "服务器采购", qty: 2, amount: 23800, status: "已完成" },
  { id: 2, code: "SO-1002", name: "办公桌椅", qty: 12, amount: 9600, status: "进行中" },
  { id: 3, code: "SO-1003", name: "网络设备", qty: 5, amount: 15800, status: "已完成" },
  { id: 4, code: "SO-1004", name: "打印耗材", qty: 30, amount: 2400, status: "进行中" }
];

const defaultColumns = [
  { field: "code", label: "单号", width: 110 },
  { field: "name", label: "名称" },
  { field: "qty", label: "数量", width: 80 },
  { field: "amount", label: "金额", width: 100 },
  { field: "status", label: "状态", width: 90 }
];

const rows = ref(demoRows.slice());
const page = ref(1);
const total = ref(rows.value.length);
const keyword = ref("");
const innerLoading = ref(false);

const effectiveColumns = computed(() => (props.columns.length ? props.columns : defaultColumns));
const pageRows = computed(() => rows.value.slice((page.value - 1) * props.pageSize, page.value * props.pageSize));

async function load() {
  if (!props.apiUrl) {
    emit("loaded", rows.value);
    return;
  }
  innerLoading.value = true;
  try {
    const res = await sdk.http.post(props.apiUrl, {
      pageNum: page.value,
      pageSize: props.pageSize,
      keyword: keyword.value
    });
    const data = res.data || {};
    rows.value = data.records || data.rows || data.list || [];
    total.value = data.total ?? rows.value.length;
    emit("loaded", rows.value);
  } catch (e) {
    rows.value = [];
    total.value = 0;
  } finally {
    innerLoading.value = false;
  }
}

function handleRowClick(row) {
  emit("row-click", row);
}

function refresh() {
  page.value = 1;
  return load();
}

defineExpose({ load, refresh });
<\/script>

<style scoped>
.query-table {
  padding: 4px;
}
.query-table__bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}
.query-table__title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
.query-table__spacer {
  flex: 1;
}
.query-table__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 10px;
}
.query-table__note {
  font-size: 12px;
  color: #909399;
}
</style>
`;

const QUERY_TABLE_META = JSON.stringify(
  {
    platform: ["pc"],
    defaultSchema: {
      props: {
        title: "明细列表",
        apiUrl: "",
        pageSize: 5,
        stripe: true,
        border: false,
        cellNote: "数据来自默认演示行；配置 apiUrl 后由 sdk.http.post 拉取"
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "明细列表" },
      {
        name: "apiUrl",
        label: "数据接口",
        type: "data-field",
        dataFieldApiUrlProp: "apiUrl",
        description: "接口返回 { records, total }；留空时不发请求，展示示例数据"
      },
      {
        name: "columns",
        label: "列配置",
        type: "column-config",
        defaultValue: [
          { field: "code", label: "单号", width: 110 },
          { field: "name", label: "名称", width: "" },
          { field: "qty", label: "数量", width: 80 },
          { field: "amount", label: "金额", width: 100 },
          { field: "status", label: "状态", width: 90 }
        ],
        tips: "留空时使用内置的演示列"
      },
      { name: "pageSize", label: "每页条数", type: "number", defaultValue: 5, min: 1, max: 100, step: 1 },
      { name: "stripe", label: "斑马纹", type: "switch", defaultValue: true },
      { name: "border", label: "显示边框", type: "switch", defaultValue: false },
      {
        name: "cellNote",
        label: "表格脚注",
        type: "code",
        defaultValue: "// 由 code 控件保存的说明文本，SFC 内直接展示",
        codeTitle: "表格脚注",
        codeSignature: "（说明文本，不参与执行）"
      }
    ],
    eventConfigs: [
      {
        name: "row-click",
        label: "行点击",
        description: "点击表格行时触发",
        params: [{ name: "row", type: "object", description: "行数据" }]
      },
      {
        name: "loaded",
        label: "数据加载完成",
        description: "接口或本地数据就绪后触发",
        params: [{ name: "rows", type: "array", description: "当前页数据" }]
      }
    ],
    methods: [
      { name: "load", label: "加载数据", description: "按当前页码与关键字请求数据" },
      { name: "refresh", label: "刷新", description: "重置到第一页并重新加载" }
    ]
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "query-table",
  name: "查询表格",
  code: "query-table",
  description:
    "PC 明细列表：sdk.http 取数、column-config 列配置、data-field 接口绑定与 code 控件；工具栏优先渲染宿主下发的 headerChildren / headerRightChildren 子组件。",
  meta: QUERY_TABLE_META,
  sourcePc: QUERY_TABLE_SOURCE,
  sourceMobile: ""
};

export default example;
