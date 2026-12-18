import type { OnlineCompExample } from "./types";

const PERM_DEMO_SOURCE = `<template>
  <div class="perm-demo" :class="{ 'is-locked': effectiveDisabled }">
    <div class="perm-demo__bar">
      <span class="perm-demo__title">{{ title }}</span>
      <div class="perm-demo__actions">
        <button class="perm-demo__btn" :disabled="effectiveDisabled || !canCreate" @click="handleCreate">新增</button>
        <button class="perm-demo__btn" :disabled="effectiveDisabled || !apiUrl" @click="loadDetail">加载详情</button>
      </div>
    </div>
    <div class="perm-demo__flags">
      <span class="perm-demo__flag" :class="rowPerm.create ? 'is-on' : 'is-off'">新增 {{ rowPerm.create ? "允许" : "禁止" }}</span>
      <span class="perm-demo__flag" :class="rowPerm.update ? 'is-on' : 'is-off'">修改 {{ rowPerm.update ? "允许" : "禁止" }}</span>
      <span class="perm-demo__flag" :class="rowPerm.delete ? 'is-on' : 'is-off'">删除 {{ rowPerm.delete ? "允许" : "禁止" }}</span>
    </div>
    <table class="perm-demo__table">
      <thead>
        <tr>
          <th>字段</th>
          <th>标签</th>
          <th>权限档位</th>
          <th>可写</th>
          <th>隐藏</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="field in fields" :key="field.name">
          <td>{{ field.name }}</td>
          <td>{{ field.label || field.name }}</td>
          <td>{{ permOf(field.name) }}</td>
          <td>{{ sdk.perm.isColumnWritable(props, field.name) ? "是" : "否" }}</td>
          <td>{{ sdk.perm.isColumnHidden(props, field.name) ? "是" : "否" }}</td>
        </tr>
        <tr v-if="!fields.length">
          <td colspan="5" class="perm-demo__empty">暂无字段配置</td>
        </tr>
      </tbody>
    </table>
    <div v-if="detail" class="perm-demo__detail">
      <div class="perm-demo__detail-title">接口返回</div>
      <pre>{{ prettyDetail }}</pre>
    </div>
    <div v-if="errorText" class="perm-demo__error">{{ errorText }}</div>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";
import { onlineComponentSdk as sdk } from "@open-loom.com/sdk";

const props = defineProps({
  title: { type: String, default: "权限演示" },
  fields: { type: Array, default: () => [] },
  apiUrl: { type: String, default: "" },
  disabled: { type: Boolean, default: false },
  readonly: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  __rowPerm: { type: Object, default: null },
  __columnPerms: { type: Object, default: null }
});

const emit = defineEmits(["create", "loaded"]);

const detail = ref(null);
const errorText = ref("");

const effectiveDisabled = computed(() => props.disabled || props.readonly || props.loading);
const rowPerm = computed(() => sdk.perm.row(props));
const canCreate = computed(() => rowPerm.value.create);
const prettyDetail = computed(() => JSON.stringify(detail.value, null, 2));

function permOf(field) {
  const item = props.__columnPerms && props.__columnPerms[field];
  return (item && item.perm) || "未下发（按可写）";
}

function handleCreate() {
  if (effectiveDisabled.value || !canCreate.value) return;
  emit("create");
}

async function loadDetail() {
  if (!props.apiUrl) {
    errorText.value = "请先配置 apiUrl（可绑定业务详情接口）";
    return;
  }
  errorText.value = "";
  try {
    const res = await sdk.http.get(props.apiUrl);
    detail.value = res.data;
    emit("loaded", res.data);
  } catch (e) {
    errorText.value = e && e.message ? e.message : "加载失败";
  }
}

defineExpose({ loadDetail });
<\/script>

<style scoped>
.perm-demo {
  padding: 8px;
}
.perm-demo.is-locked {
  opacity: 0.8;
}
.perm-demo__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.perm-demo__title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
.perm-demo__actions {
  display: flex;
  gap: 8px;
}
.perm-demo__btn {
  padding: 4px 12px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  background: #fff;
  font-size: 12px;
  color: #606266;
  cursor: pointer;
}
.perm-demo__btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}
.perm-demo__flags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}
.perm-demo__flag {
  padding: 2px 8px;
  border-radius: 10px;
  font-size: 12px;
}
.perm-demo__flag.is-on {
  background: #f0f9eb;
  color: #67c23a;
}
.perm-demo__flag.is-off {
  background: #fef0f0;
  color: #f56c6c;
}
.perm-demo__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
.perm-demo__table th,
.perm-demo__table td {
  padding: 6px 8px;
  border: 1px solid #ebeef5;
  text-align: left;
  color: #606266;
}
.perm-demo__table th {
  background: #fafafa;
  font-weight: 600;
  color: #303133;
}
.perm-demo__empty {
  text-align: center;
  color: #a8abb2;
}
.perm-demo__detail {
  margin-top: 10px;
}
.perm-demo__detail-title {
  margin-bottom: 4px;
  font-size: 12px;
  font-weight: 600;
  color: #606266;
}
.perm-demo__detail pre {
  margin: 0;
  padding: 8px;
  max-height: 180px;
  overflow: auto;
  border-radius: 4px;
  background: #f5f7fa;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
}
.perm-demo__error {
  margin-top: 8px;
  font-size: 12px;
  color: #f56c6c;
}
</style>
`;

const PERM_DEMO_META = JSON.stringify(
  {
    respondsTo: ["disabled", "readonly", "loading"],
    defaultSchema: {
      props: {
        title: "权限演示",
        apiUrl: "",
        fields: [
          { name: "name", label: "名称" },
          { name: "amount", label: "金额" },
          { name: "remark", label: "备注" }
        ]
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "权限演示" },
      {
        name: "fields",
        label: "字段清单",
        type: "json",
        description: "数组，元素形如 { name, label }；用于展示四档权限结果"
      },
      { name: "apiUrl", label: "详情接口", type: "data-field", dataFieldApiUrlProp: "apiUrl", description: "可选，调用 sdk.http.get 拉取详情" }
    ],
    eventConfigs: [
      { name: "create", label: "新增", description: "新增按钮被点击且行权限允许时触发" },
      {
        name: "loaded",
        label: "加载完成",
        description: "详情接口返回后触发",
        params: [{ name: "data", type: "object", description: "接口返回数据" }]
      }
    ],
    methods: [{ name: "loadDetail", label: "加载详情", description: "调用配置的详情接口并更新展示" }]
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "perm-demo",
  name: "权限与接口演示",
  code: "perm-demo",
  description: "双端演示 sdk.perm 行权限与四档列权限，配合 sdk.http 拉取详情。",
  meta: PERM_DEMO_META,
  sourcePc: PERM_DEMO_SOURCE,
  sourceMobile: PERM_DEMO_SOURCE
};

export default example;
