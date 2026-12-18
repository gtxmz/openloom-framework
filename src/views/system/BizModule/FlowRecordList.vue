<template>
  <div v-loading="loading" class="flow-record-list">
    <div class="flow-record-list__scroll">
      <template v-if="items.length">
        <div class="flow-records">
          <div v-for="item in items" :key="item.id" class="flow-record">
            <UserAvatar class="flow-record__avatar" :user-id="item.operatorId" :name="item.userName" :size="40" />
            <div class="flow-record__user">
              <div class="user-name"><FlowUserLink :user-id="item.operatorId" :name="item.userName" /></div>
              <div v-if="item.operatorDept" class="user-dept">{{ item.operatorDept }}</div>
            </div>
            <div class="flow-record__body">
              <div v-if="item.commentHtml" class="flow-record__comment" :class="{ 'is-plain': !item.richComment }" v-html="item.commentHtml"></div>
              <div v-if="item.targets.length" class="flow-record__targets">
                接收人：
                <template v-for="(t, ti) in item.targets" :key="ti">
                  <span v-if="ti > 0" class="targets-sep">|</span>
                  <FlowUserLink :user-id="t.id" :name="t.name" />
                </template>
              </div>
              <div class="flow-record__meta">
                <span class="record-time">{{ item.time }}</span>
                <span v-if="item.tagText" class="record-tag">[{{ item.tagText }}]</span>
                <span v-if="item.duration" class="record-duration">待办停留{{ item.duration }}</span>
              </div>
            </div>
          </div>
        </div>
      </template>
      <el-empty v-else-if="!loading" description="暂无处理意见" :image-size="60" />
    </div>
    <div v-if="total > 0" class="flow-record-list__pager">
      <el-pagination
        :current-page="page"
        :page-size="pageSize"
        :total="total"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next, jumper"
        background
        size="small"
        @current-change="onPageChange"
        @size-change="onSizeChange"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { flowApi } from "@/api/modules/system/flow";
import { toFlowRecordItem, type FlowRecordItem } from "@/utils/flowRecord";
import UserAvatar from "@/components/UserAvatar.vue";
import FlowUserLink from "./FlowUserLink.vue";

defineOptions({ name: "FlowRecordList" });

const props = defineProps<{
  /** 流程实例ID（数据源） */
  instanceId: string;
  /** 外部刷新信号：父级完成流程操作/重载页面后自增，列表回到第 1 页重新拉取 */
  refreshToken?: number;
}>();

const items = ref<FlowRecordItem[]>([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(20);
const loading = ref(false);
/** 请求序号：实例切换/连续刷新时丢弃过期响应，避免旧数据覆盖新数据 */
let loadSeq = 0;

async function load() {
  if (!props.instanceId) {
    items.value = [];
    total.value = 0;
    return;
  }
  const seq = ++loadSeq;
  loading.value = true;
  try {
    const params: ReqFlowRecordPageParams = {
      instanceId: props.instanceId,
      pageNum: page.value,
      pageSize: pageSize.value,
    };
    const { data } = await flowApi().recordPage(params);
    if (seq !== loadSeq) return;
    // 后端 Long 序列化为字符串（如 "6"），el-pagination 的 total 需数字类型（非 number 会被判为"未设置"而整体不渲染）
    total.value = Number(data?.total ?? 0);
    items.value = (data?.data ?? []).map(toFlowRecordItem);
  } finally {
    if (seq === loadSeq) loading.value = false;
  }
}

/**
 * 翻页：页码未变（EP 连带触发）时忽略。
 *
 * @param p 目标页码
 */
function onPageChange(p: number) {
  if (p === page.value) return;
  page.value = p;
  load();
}

/**
 * 每页行数变化：回到第 1 页重新拉取。
 *
 * @param size 新的每页行数
 */
function onSizeChange(size: number) {
  pageSize.value = size;
  page.value = 1;
  load();
}

//实例切换或外部刷新信号（父级完成流程操作/重载页面）时回到第 1 页重新拉取
watch(
  () => [props.instanceId, props.refreshToken] as const,
  () => {
    page.value = 1;
    load();
  },
  { immediate: true }
);
</script>

<style scoped lang="scss">
.flow-record-list {
  display: flex;
  flex: 1;
  flex-direction: column;
  height: 100%;
  min-height: 0;

  &__scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  &__pager {
    display: flex;
    flex-shrink: 0;
    justify-content: flex-end;
    padding-top: 12px;
    margin-top: 4px;
    border-top: 1px solid var(--el-border-color-lighter);

    :deep(.el-pagination) {
      flex-wrap: wrap;
      justify-content: flex-end;
      row-gap: 8px;
    }
  }
}

// ==================== 处理意见流转记录（OA 风格，与泛微版式对齐） ====================
.flow-records {
  display: flex;
  flex-direction: column;
}

.flow-record {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 8px;
  border-radius: 6px;
  transition: background 0.15s ease;

  &:hover {
    background: var(--el-fill-color-lighter);
  }

  &:not(:last-child) {
    border-bottom: 1px dashed var(--el-border-color-light);
  }

  //列2：名字与部门上下两行，固定宽度不挤占列3
  &__user {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 4px;
    width: 120px;
    font-size: 14px;

    .user-name {
      font-weight: 500;
      color: var(--el-color-primary);
    }

    .user-dept {
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }
  }

  &__body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  &__targets {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    word-break: break-all;

    .targets-sep {
      margin: 0 6px;
      color: var(--el-text-color-secondary);
    }
  }

  &__meta {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 8px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--el-text-color-secondary);

    .record-tag,
    .record-duration {
      color: var(--el-color-info);
    }
  }

  &__comment {
    overflow: hidden;
    font-size: 13px;
    line-height: 1.6;
    color: var(--el-text-color-primary);
    word-break: break-all;

    //存量纯文本意见：保留原始换行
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
}
</style>
