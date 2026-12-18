<template>
  <div class="m-flow-records">
    <van-list v-model:loading="loading" :finished="finished" finished-text="没有更多了" @load="onLoad">
      <div v-for="item in items" :key="item.id" class="m-record">
        <div class="m-record__head">
          <MobileUserAvatar :size="32" :user-id="item.operatorId" :name="item.userName" />
          <span class="m-record__user"><MobileUserLink :user-id="item.operatorId" :name="item.userName" /></span>
          <span v-if="item.operatorDept" class="m-record__dept">{{ item.operatorDept }}</span>
          <span class="m-record__time">{{ item.time }}</span>
        </div>
        <div
          v-if="item.commentHtml"
          class="m-record__comment"
          :class="{ 'is-plain': !item.richComment }"
          v-html="item.commentHtml"
        ></div>
        <div v-if="item.targets.length" class="m-record__targets">
          接收人：
          <template v-for="(t, ti) in item.targets" :key="`${t.id || t.name}-${ti}`">
            <span v-if="ti > 0" class="targets-sep">、</span>
            <MobileUserLink :user-id="t.id" :name="t.name" />
          </template>
        </div>
        <div v-if="item.tagText || item.duration" class="m-record__meta">
          <span v-if="item.tagText" class="m-record__tag">[{{ item.tagText }}]</span>
          <span v-if="item.duration" class="m-record__duration">待办停留{{ item.duration }}</span>
        </div>
      </div>
      <van-empty v-if="!loading && !items.length" description="暂无处理意见" />
    </van-list>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { flowApi } from "@/api/modules/system/flow";
import { toFlowRecordItem, type FlowRecordItem } from "@/utils/flowRecord";
import MobileUserAvatar from "./MobileUserAvatar.vue";
import MobileUserLink from "./MobileUserLink.vue";

defineOptions({ name: "MobileFlowRecords" });

const props = defineProps<{
  /** 流程实例ID（数据源） */
  instanceId: string;
  /** 外部刷新信号：办理页完成操作/重载后自增，回到第 1 页重拉 */
  refreshToken?: number;
}>();

/** 每页记录条数（与 PC 一致） */
const PAGE_SIZE = 10;

const items = ref<FlowRecordItem[]>([]);
const loading = ref(false);
const finished = ref(false);
const page = ref(0);
/** 请求序号：实例切换/连续刷新时丢弃过期响应 */
let loadSeq = 0;

/** 触底加载下一页 */
async function onLoad() {
  if (!props.instanceId) {
    finished.value = true;
    loading.value = false;
    return;
  }
  const seq = ++loadSeq;
  const next = page.value + 1;
  try {
    const { data } = await flowApi().recordPage({
      instanceId: props.instanceId,
      pageNum: next,
      pageSize: PAGE_SIZE
    });
    if (seq !== loadSeq) return;
    const rows = (data?.data ?? []).map(toFlowRecordItem);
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

/** 重拉第一页（实例切换 / 外部刷新） */
function reset() {
  loadSeq++;
  items.value = [];
  page.value = 0;
  finished.value = false;
  loading.value = true;
  void onLoad();
}

watch(() => [props.instanceId, props.refreshToken] as const, reset, { immediate: true });
</script>

<style scoped lang="scss">
.m-flow-records {
  padding: 4px 12px calc(12px + env(safe-area-inset-bottom));
  background: var(--van-background, #f7f8fa);
}

.m-record {
  padding: 12px 0;

  &:not(:last-child) {
    border-bottom: 1px dashed var(--van-border-color, #ebedf0);
  }

  &__head {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  &__user {
    flex: none;
    max-width: 40%;
    overflow: hidden;
    font-size: 14px;
    font-weight: 500;
    color: var(--van-primary-color, #1989fa);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__dept {
    flex: none;
    max-width: 34%;
    overflow: hidden;
    font-size: 12px;
    color: var(--van-text-color-2, #969799);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__time {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-size: 12px;
    color: var(--van-text-color-2, #969799);
    text-align: right;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__comment {
    margin-top: 8px;
    font-size: 13px;
    line-height: 1.6;
    color: var(--van-text-color, #323233);
    word-break: break-all;

    // 存量纯文本意见：保留原始换行
    &.is-plain {
      white-space: pre-wrap;
    }

    :deep(p) {
      margin: 0;
    }

    :deep(img) {
      max-width: 100%;
    }

    :deep(table) {
      max-width: 100%;
    }
  }

  &__targets {
    margin-top: 6px;
    font-size: 12px;
    color: var(--van-text-color-2, #969799);
    word-break: break-all;
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    margin-top: 6px;
    font-size: 12px;
    color: var(--van-text-color-3, #c8c9cc);
  }
}
</style>
