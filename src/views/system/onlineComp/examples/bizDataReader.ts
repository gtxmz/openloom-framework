import type { OnlineCompExample } from "./types";

const PC_SOURCE = `<template>
  <div class="biz-reader">
    <el-alert
      v-if="!modelId"
      type="warning"
      :closable="false"
      show-icon
      title="请在属性面板选择业务数据模型"
    />
    <div class="biz-reader__bar">
      <el-input
        v-model="keyword"
        size="small"
        clearable
        :disabled="!keywordField"
        :placeholder="keywordField ? '按 ' + keywordField + ' 搜索' : '未配置搜索字段'"
        style="width: 200px"
        @keyup.enter="search"
      />
      <el-button size="small" :loading="loading" @click="search">查询</el-button>
      <el-button size="small" :disabled="!optionsField" :loading="optionsLoading" @click="loadOptions">取字段候选</el-button>
      <span class="biz-reader__total">共 {{ total }} 条</span>
    </div>
    <el-alert
      v-if="options.length"
      type="info"
      :closable="false"
      :title="'字段候选（' + optionsField + '，上限 500）：' + options.join('、')"
    />
    <el-table v-loading="loading" :data="rows" size="small" border @row-click="openDetail">
      <el-table-column v-for="col in columns" :key="col" :prop="col" :label="col" min-width="120" show-overflow-tooltip />
      <el-table-column label="操作" width="80">
        <template #default="{ row }">
          <el-button link type="primary" size="small" @click.stop="openDetail(row)">详情</el-button>
        </template>
      </el-table-column>
    </el-table>
    <div class="biz-reader__footer">
      <el-pagination
        v-model:current-page="pageNum"
        :page-size="pageSize"
        :total="total"
        layout="prev, pager, next"
        size="small"
        background
        @current-change="load"
      />
    </div>
    <el-dialog v-model="detailVisible" title="数据详情" width="560px" append-to-body>
      <el-descriptions v-if="detailKeys.length" :column="1" border size="small">
        <el-descriptions-item v-for="key in detailKeys" :key="key" :label="key">
          {{ formatValue(detail[key]) }}
        </el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无详情" :image-size="50" />
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { onlineComponentSdk as sdk } from "@open-loom.com/sdk";

interface OnlineHost {
  formDisabled?: boolean;
}

const props = withDefaults(
  defineProps<{
    modelId?: string;
    keywordField?: string;
    optionsField?: string;
    pageSize?: number;
    __host?: OnlineHost;
  }>(),
  {
    modelId: "",
    keywordField: "",
    optionsField: "",
    pageSize: 10,
    __host: () => ({})
  }
);

const rows = ref<Record<string, any>[]>([]);
const total = ref(0);
const loading = ref(false);
const optionsLoading = ref(false);
const pageNum = ref(1);
const keyword = ref("");
const options = ref<string[]>([]);
const detail = ref<Record<string, any>>({});
const detailVisible = ref(false);

const columns = computed(() => {
  const first = rows.value[0];
  return first ? Object.keys(first).slice(0, 6) : [];
});
const detailKeys = computed(() => Object.keys(detail.value));

async function load() {
  if (!props.modelId) return;
  loading.value = true;
  try {
    const filters =
      keyword.value.trim() && props.keywordField
        ? [{ field: props.keywordField, op: "like" as const, value: keyword.value.trim() }]
        : [];
    const result = await sdk.biz.query({
      modelId: props.modelId,
      pageNum: pageNum.value,
      pageSize: props.pageSize,
      filters
    });
    rows.value = result.data ?? [];
    total.value = Number(result.total ?? 0);
  } catch (error) {
    rows.value = [];
    total.value = 0;
    sdk.ui.error((error as Error).message);
  } finally {
    loading.value = false;
  }
}

function search() {
  pageNum.value = 1;
  void load();
}

async function loadOptions() {
  if (!props.modelId || !props.optionsField) return;
  optionsLoading.value = true;
  try {
    options.value = await sdk.biz.options({ modelId: props.modelId, field: props.optionsField });
  } finally {
    optionsLoading.value = false;
  }
}

async function openDetail(row: Record<string, any>) {
  const id = row?.id ?? row?.["ID"];
  if (!id) return;
  detail.value = await sdk.biz.detail({ modelId: props.modelId, id: String(id) });
  detailVisible.value = true;
}

function formatValue(value: any): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

onMounted(() => {
  void load();
});
<\/script>

<style scoped>
.biz-reader {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}
.biz-reader__bar {
  display: flex;
  align-items: center;
  gap: 8px;
}
.biz-reader__total {
  margin-left: auto;
  font-size: 12px;
  color: #909399;
}
.biz-reader__footer {
  display: flex;
  justify-content: flex-end;
}
</style>
`;

const MOBILE_SOURCE = `<template>
  <div class="biz-reader">
    <van-notice-bar v-if="!modelId" left-icon="info-o" text="请在属性面板选择业务数据模型" />
    <div class="biz-reader__bar">
      <van-field
        v-model="keyword"
        :disabled="!keywordField"
        :placeholder="keywordField ? '按 ' + keywordField + ' 搜索' : '未配置搜索字段'"
      />
      <van-button size="small" type="primary" :loading="loading" @click="search">查询</van-button>
    </div>
    <div class="biz-reader__total">共 {{ total }} 条</div>
    <van-cell
      v-for="(row, index) in rows"
      :key="row.id ?? index"
      :title="cellTitle(row)"
      :label="cellLabel(row)"
      is-link
      @click="openDetail(row)"
    />
    <van-empty v-if="!rows.length && !loading" description="暂无数据" image-size="60" />
    <van-popup v-model:show="detailVisible" position="bottom" round style="max-height: 70%">
      <div class="biz-reader__detail">
        <div v-for="key in detailKeys" :key="key" class="biz-reader__row">
          <span class="biz-reader__label">{{ key }}</span>
          <span class="biz-reader__value">{{ formatValue(detail[key]) }}</span>
        </div>
        <div v-if="!detailKeys.length" class="biz-reader__empty">暂无详情</div>
      </div>
    </van-popup>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { onlineComponentSdk as sdk } from "@open-loom.com/sdk";

interface OnlineHost {
  formDisabled?: boolean;
}

const props = withDefaults(
  defineProps<{
    modelId?: string;
    keywordField?: string;
    pageSize?: number;
    __host?: OnlineHost;
  }>(),
  {
    modelId: "",
    keywordField: "",
    pageSize: 10,
    __host: () => ({})
  }
);

const rows = ref<Record<string, any>[]>([]);
const total = ref(0);
const loading = ref(false);
const pageNum = ref(1);
const keyword = ref("");
const detail = ref<Record<string, any>>({});
const detailVisible = ref(false);

const detailKeys = computed(() => Object.keys(detail.value));

async function load() {
  if (!props.modelId) return;
  loading.value = true;
  try {
    const filters =
      keyword.value.trim() && props.keywordField
        ? [{ field: props.keywordField, op: "like" as const, value: keyword.value.trim() }]
        : [];
    const result = await sdk.biz.query({
      modelId: props.modelId,
      pageNum: pageNum.value,
      pageSize: props.pageSize,
      filters
    });
    rows.value = result.data ?? [];
    total.value = Number(result.total ?? 0);
  } catch (error) {
    rows.value = [];
    total.value = 0;
    sdk.ui.error((error as Error).message);
  } finally {
    loading.value = false;
  }
}

function search() {
  pageNum.value = 1;
  void load();
}

async function openDetail(row: Record<string, any>) {
  const id = row?.id ?? row?.["ID"];
  if (!id) return;
  detail.value = await sdk.biz.detail({ modelId: props.modelId, id: String(id) });
  detailVisible.value = true;
}

function cellTitle(row: Record<string, any>): string {
  const keys = Object.keys(row);
  return keys.length ? formatValue(row[keys[0]]) : "未命名";
}

function cellLabel(row: Record<string, any>): string {
  const keys = Object.keys(row);
  return keys.length > 1 ? formatValue(row[keys[1]]) : "";
}

function formatValue(value: any): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

onMounted(() => {
  void load();
});
<\/script>

<style scoped>
.biz-reader {
  display: flex;
  flex-direction: column;
  width: 100%;
  background: #f7f8fa;
}
.biz-reader__bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: #fff;
}
.biz-reader__total {
  padding: 6px 12px;
  font-size: 12px;
  color: #969799;
}
.biz-reader__detail {
  padding: 16px;
}
.biz-reader__row {
  display: flex;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid #f2f3f5;
  font-size: 14px;
}
.biz-reader__label {
  width: 120px;
  flex: none;
  color: #969799;
}
.biz-reader__value {
  flex: 1;
  min-width: 0;
  word-break: break-all;
  color: #323233;
}
.biz-reader__empty {
  padding: 20px 0;
  text-align: center;
  color: #969799;
}
</style>
`;

const META = JSON.stringify(
  {
    isContainer: false,
    respondsTo: [],
    slots: [],
    defaultSchema: { props: { modelId: "", keywordField: "", optionsField: "", pageSize: 10 } },
    propConfigs: [
      { name: "modelId", label: "数据模型", type: "biz-model-select", placeholder: "选择业务数据模型" },
      { name: "keywordField", label: "搜索字段", type: "input", placeholder: "数据库字段名，如 name" },
      { name: "optionsField", label: "候选字段", type: "input", placeholder: "取库内去重值的字段名" },
      { name: "pageSize", label: "每页条数", type: "number", defaultValue: 10 }
    ],
    eventConfigs: [],
    methods: []
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "biz-data-reader",
  name: "业务数据读写",
  code: "biz-data-reader",
  description:
    "业务数据能力：sdk.biz.query 分页查询（filters 白名单字段）、detail 取详情、options 取字段候选；新增/编辑/删除需工作流 ID，见属性说明。",
  meta: META,
  sourcePc: PC_SOURCE,
  sourceMobile: MOBILE_SOURCE
};

export default example;
