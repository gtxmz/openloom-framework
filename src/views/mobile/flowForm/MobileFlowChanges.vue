<template>
  <div class="m-flow-changes">
    <van-list v-model:loading="loading" :finished="finished" finished-text="没有更多了" @load="onLoad">
      <div v-for="change in items" :key="change.id" class="m-change" @click="openDetail(change)">
        <div class="m-change__head">
          <span class="m-change__user">{{ change.operatorName || "系统" }}</span>
          <span class="m-change__time">{{ change.createTime || "" }}</span>
        </div>
        <div class="m-change__source">
          <span class="m-change__title">{{ change.instanceTitle || "直接修改" }}</span>
          <van-tag v-if="isCurrentInstance(change)" type="primary" plain>当前</van-tag>
          <van-icon name="arrow" class="m-change__arrow" />
        </div>
        <div class="m-change__summary">{{ summaryOf(change) }}</div>
      </div>
      <van-empty v-if="!loading && !items.length" description="暂无数据变更" />
    </van-list>

    <!-- 字段差异弹层：字段/原值/新值 + 子表 JSON 对照 -->
    <van-popup v-model:show="detailVisible" position="bottom" round :style="{ height: '80%' }">
      <div class="m-change-detail">
        <van-nav-bar :title="detailTitle" left-arrow @click-left="detailVisible = false" />
        <div class="m-change-detail__body">
          <template v-if="activeChange">
            <div v-for="(item, index) in activeChange.items" :key="index" class="m-diff">
              <div class="m-diff__label">{{ item.fieldName || item.fieldKey || item.kind }}</div>
              <template v-if="item.kind === 'field'">
                <div class="m-diff__row">
                  <span class="m-diff__tag">原值</span>
                  <span class="m-diff__value">{{ formatValue(item.oldValue) }}</span>
                </div>
                <div class="m-diff__row">
                  <span class="m-diff__tag is-new">新值</span>
                  <span class="m-diff__value">{{ formatValue(item.newValue) }}</span>
                </div>
              </template>
              <template v-else>
                <div class="m-diff__json-title">原明细</div>
                <pre class="m-diff__json">{{ formatJson(item.oldValue) }}</pre>
                <div class="m-diff__json-title">新明细</div>
                <pre class="m-diff__json">{{ formatJson(item.newValue) }}</pre>
              </template>
            </div>
            <van-empty v-if="!activeChange.items.length" description="无差异明细" />
          </template>
        </div>
      </div>
    </van-popup>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { bizDataApi } from "@/api/modules/system/bizData";

defineOptions({ name: "MobileFlowChanges" });

const props = defineProps<{
  /** 业务数据模型ID（数据源） */
  modelId: string;
  /** 业务数据行ID（数据源） */
  dataId: string;
  /** 当前流程实例ID（来源流程标「当前」） */
  instanceId?: string;
  /** 外部刷新信号：办理页完成操作/重载后自增，回到第 1 页重拉 */
  refreshToken?: number;
}>();

/** 每页变更记录条数（与 PC 一致） */
const PAGE_SIZE = 20;

const items = ref<FlowDataChange[]>([]);
const loading = ref(false);
const finished = ref(false);
const page = ref(0);
/** 请求序号：数据源切换/连续刷新时丢弃过期响应 */
let loadSeq = 0;

const detailVisible = ref(false);
const activeChange = ref<FlowDataChange | null>(null);

const detailTitle = computed(() => {
  const change = activeChange.value;
  if (!change) return "变更详情";
  return [change.operatorName || "系统", change.createTime].filter(Boolean).join(" · ");
});

/** 是否为当前实例产生的变更 */
function isCurrentInstance(change: FlowDataChange): boolean {
  return !!props.instanceId && change.instanceId === props.instanceId;
}

/** 行摘要：变更字段名清单（最多 3 个） */
function summaryOf(change: FlowDataChange): string {
  const names = (change.items ?? []).map(item => item.fieldName || item.fieldKey || "明细").filter(Boolean);
  if (!names.length) return "无差异明细";
  return names.length > 3 ? `${names.slice(0, 3).join("、")} 等 ${names.length} 项` : names.join("、");
}

/** 值文本化：空值/布尔/对象分别处理 */
function formatValue(value: any): string {
  if (value === null || value === undefined || value === "") return "（空）";
  if (typeof value === "boolean") return value ? "是" : "否";
  if (typeof value === "object") return formatJson(value);
  return String(value);
}

/** 子表等对象值：格式化 JSON（无法解析时原样输出） */
function formatJson(value: any): string {
  if (value === null || value === undefined || value === "") return "（空）";
  try {
    return JSON.stringify(typeof value === "string" ? JSON.parse(value) : value, null, 2);
  } catch {
    return String(value);
  }
}

function openDetail(change: FlowDataChange) {
  activeChange.value = change;
  detailVisible.value = true;
}

/** 触底加载下一页 */
async function onLoad() {
  if (!props.modelId || !props.dataId) {
    finished.value = true;
    loading.value = false;
    return;
  }
  const seq = ++loadSeq;
  const next = page.value + 1;
  try {
    const { data } = await bizDataApi().changes({
      modelId: String(props.modelId),
      dataId: String(props.dataId),
      pageNum: next,
      pageSize: PAGE_SIZE
    });
    if (seq !== loadSeq) return;
    const rows = data?.data ?? [];
    items.value = next === 1 ? rows : [...items.value, ...rows];
    page.value = next;
    const total = Number(data?.total ?? 0);
    finished.value = items.value.length >= total || rows.length < PAGE_SIZE;
  } catch {
    // 失败已由全局拦截提示，结束加载避免无限重试
    finished.value = true;
  } finally {
    if (seq === loadSeq) loading.value = false;
  }
}

/** 重拉第一页（数据源切换 / 外部刷新） */
function reset() {
  loadSeq++;
  items.value = [];
  page.value = 0;
  finished.value = false;
  loading.value = true;
  void onLoad();
}

watch(() => [props.modelId, props.dataId, props.refreshToken] as const, reset, { immediate: true });
</script>

<style scoped lang="scss">
.m-flow-changes {
  padding: 4px 12px calc(12px + env(safe-area-inset-bottom));
  background: var(--van-background, #f7f8fa);
}

.m-change {
  padding: 12px 0;

  &:not(:last-child) {
    border-bottom: 1px dashed var(--van-border-color, #ebedf0);
  }

  &__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }

  &__user {
    font-size: 14px;
    font-weight: 500;
    color: var(--van-text-color, #323233);
  }

  &__time {
    font-size: 12px;
    color: var(--van-text-color-2, #969799);
  }

  &__source {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 6px;
    min-width: 0;
  }

  &__title {
    overflow: hidden;
    font-size: 13px;
    color: var(--van-text-color, #323233);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__arrow {
    margin-left: auto;
    color: var(--van-text-color-3, #c8c9cc);
  }

  &__summary {
    margin-top: 4px;
    font-size: 12px;
    color: var(--van-text-color-2, #969799);
    word-break: break-all;
  }
}

.m-change-detail {
  display: flex;
  flex-direction: column;
  height: 100%;

  &__body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 8px 16px calc(16px + env(safe-area-inset-bottom));
  }
}

.m-diff {
  padding: 12px 0;

  &:not(:last-child) {
    border-bottom: 1px solid var(--van-border-color, #ebedf0);
  }

  &__label {
    margin-bottom: 8px;
    font-size: 14px;
    font-weight: 500;
    color: var(--van-text-color, #323233);
  }

  &__row {
    display: flex;
    gap: 8px;
    margin-top: 4px;
    font-size: 13px;
    line-height: 1.5;
  }

  &__tag {
    flex: none;
    min-width: 34px;
    color: var(--van-text-color-2, #969799);

    &.is-new {
      color: var(--van-success-color, #07c160);
    }
  }

  &__value {
    flex: 1;
    min-width: 0;
    color: var(--van-text-color, #323233);
    word-break: break-all;
  }

  &__json-title {
    margin-top: 8px;
    font-size: 12px;
    color: var(--van-text-color-2, #969799);
  }

  &__json {
    max-height: 220px;
    padding: 8px;
    margin: 4px 0 0;
    overflow: auto;
    font-size: 12px;
    line-height: 1.5;
    color: var(--van-text-color, #323233);
    background: var(--van-background-2, #f7f8fa);
    border-radius: 6px;
    white-space: pre-wrap;
    word-break: break-all;
  }
}
</style>
