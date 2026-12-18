<!-- 同步记录详情：摘要 + 明细（同步类复用好预检结果表，导出/清零展示 JSON 结构） -->
<template>
  <el-dialog v-model="show" :close-on-click-modal="false" destroy-on-close draggable title="同步记录详情" width="960px">
    <div v-loading="loading" class="record-detail">
      <el-descriptions :column="3" border size="small">
        <el-descriptions-item label="记录时间">{{ orDash(log?.createTime) }}</el-descriptions-item>
        <el-descriptions-item label="动作">{{ orDash(log?.actionLabel) }}</el-descriptions-item>
        <el-descriptions-item label="结果">
          <el-tag :type="log?.success ? 'success' : 'danger'" effect="light">{{ log?.success ? "成功" : "失败" }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="发起人">{{ orDash(log?.operatorName) }}</el-descriptions-item>
        <el-descriptions-item label="认证账号">{{ orDash(log?.targetAccount) }}</el-descriptions-item>
        <el-descriptions-item label="耗时">{{ log?.costMs == null ? "--" : `${log.costMs} ms` }}</el-descriptions-item>
        <el-descriptions-item label="来源环境">{{ orDash(log?.sourceName) }}</el-descriptions-item>
        <el-descriptions-item label="目标环境">{{ orDash(log?.targetName) }}</el-descriptions-item>
        <el-descriptions-item label="包生成时间">{{ orDash(log?.syncTime) }}</el-descriptions-item>
        <el-descriptions-item label="执行时间" :span="2">{{ timeRange }}</el-descriptions-item>
        <el-descriptions-item label="对象行数">{{ log?.objectCount ?? "--" }}</el-descriptions-item>
        <el-descriptions-item label="结果说明" :span="3">{{ orDash(log?.message) }}</el-descriptions-item>
      </el-descriptions>

      <el-alert v-if="warnings.length" :closable="false" show-icon type="warning">
        <template #title>提示项（{{ warnings.length }}）</template>
        <div v-for="(warning, index) in warnings" :key="index" class="warning-line">{{ warning }}</div>
      </el-alert>

      <div v-if="truncated" class="truncate-tip">明细超过 {{ MAX_DETAIL_ROWS }} 行，仅保留前 {{ MAX_DETAIL_ROWS }} 行，完整规模见上方对象行数。</div>

      <PreviewTable v-if="hasPreview" :items="previewItems" :max-height="360" />

      <div v-else-if="hasJson" class="json-box">
        <VueJsonPretty :data="jsonPayload" :deep="4" showIcon showLength showLine showLineNumber />
      </div>

      <el-empty v-else-if="!loading" description="本次执行没有产生对象明细" />
    </div>
  </el-dialog>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import VueJsonPretty from "vue-json-pretty";
import "vue-json-pretty/lib/styles.css";
import PreviewTable from "./previewTable.vue";
import { configSyncApi } from "@/api/modules/system/configSync";

/** 与后端 SyncLogPayload.MAX_DETAIL_ROWS 一致：超出部分只计入统计 */
const MAX_DETAIL_ROWS = 2000;

const show = ref(false);
const loading = ref(false);
const log = ref<ConfigSyncLog>();

/** 同步类动作：明细是逐行同步结论，复用预检结果表渲染 */
const hasPreview = computed(() => ["EXECUTE", "RECEIVE", "IMPORT"].includes(log.value?.action ?? ""));
/** 导出与清零：明细是结构化对象，直接展示 JSON */
const hasJson = computed(() => log.value?.action === "EXPORT" || log.value?.action === "RESET");
const payload = computed(() => parseJson<ConfigSyncLogDetailPayload>((log.value as ConfigSyncLogDetail | undefined)?.detail));
/** VueJsonPretty 只接受带索引签名的对象，展示前转成普通记录 */
const jsonPayload = computed<Record<string, any>>(() => payload.value as unknown as Record<string, any>);
const warnings = computed<string[]>(() => {
  const list = parseJson<string[]>((log.value as ConfigSyncLogDetail | undefined)?.warnings);
  return Array.isArray(list) ? list : [];
});
const previewItems = computed<ConfigSyncPreviewItem[]>(() => (payload.value.items ?? []) as ConfigSyncPreviewItem[]);
const truncated = computed(() => payload.value.truncated === true);
const timeRange = computed(() => {
  if (!log.value?.startTime && !log.value?.endTime) return "--";
  return `${orDash(log.value?.startTime)} ~ ${orDash(log.value?.endTime)}`;
});

/** 空值显示占位 */
function orDash(v?: string | null): string {
  return v == null || v === "" ? "--" : String(v);
}

/**
 * 解析日志里的 JSON 字符串字段（历史记录结构可能缺失，解析失败按无数据处理）
 *
 * @param text JSON 字符串
 * @returns 解析结果
 */
function parseJson<T>(text?: string): T {
  if (!text) return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return {} as T;
  }
}

/**
 * 打开详情：先用列表行渲染摘要，再拉取明细
 *
 * @param row 记录列表行
 */
const acceptParams = async (row: ConfigSyncLog) => {
  show.value = true;
  log.value = row;
  loading.value = true;
  try {
    const { data } = await configSyncApi().logDetail(row.id);
    if (data) log.value = { ...row, ...data };
  } finally {
    loading.value = false;
  }
};

defineExpose({ acceptParams });
</script>

<style lang="scss" scoped>
.record-detail {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.warning-line {
  line-height: 1.6;
  word-break: break-word;
  white-space: normal;
}

.truncate-tip {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.json-box {
  max-height: 360px;
  padding: 8px;
  overflow: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}
</style>
