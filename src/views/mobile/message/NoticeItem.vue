<template>
  <div class="notice-item" @click="emit('click')">
    <div class="notice-item__head">
      <!-- 固定槽位：有无未读点时标题起始位置一致 -->
      <span class="notice-item__dot-slot">
        <span v-if="unread" class="notice-item__dot" />
      </span>
      <span class="notice-item__title" :class="{ 'is-unread': unread }">{{ row.title }}</span>
      <van-icon name="arrow" class="notice-item__arrow" />
    </div>
    <div class="notice-item__meta">
      <van-tag v-if="urgentActive" plain type="danger">紧急</van-tag>
      <van-tag v-if="row.top" plain type="primary">置顶</van-tag>
      <span v-if="row.user" class="notice-item__user">{{ row.user }}</span>
      <span class="notice-item__time">{{ row.time }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 移动端通知列表项（公告 / 消息共用）
 */
import { computed } from "vue";

defineOptions({ name: "NoticeItem" });

const props = defineProps<{
  /** 通知列表行 */
  row: NoticeVO;
}>();

const emit = defineEmits<{ click: [] }>();

/** read 缺失按已读降级，与 PC 端口径一致 */
const unread = computed(() => props.row.read === false);

/** 紧急且在有效期内才展示（urgentExp 缺失视为永久紧急） */
const urgentActive = computed(
  () => !!props.row.urgent && !(!!props.row.urgentExp && new Date(props.row.urgentExp).getTime() < Date.now())
);
</script>

<style scoped lang="scss">
.notice-item {
  padding: 14px 16px;
  background: #fff;
  transition: background-color 0.15s;

  &:not(:last-child) {
    border-bottom: 1px solid var(--van-border-color, #ebedf0);
  }

  &:active {
    background: var(--van-active-color, #f2f3f5);
  }
}

.notice-item__head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.notice-item__dot-slot {
  display: flex;
  flex: none;
  align-items: center;
  width: 6px;
}

.notice-item__dot {
  width: 6px;
  height: 6px;
  background: var(--van-danger-color, #ee0a24);
  border-radius: 50%;
}

.notice-item__title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 15px;
  color: var(--van-text-color, #323233);
  text-overflow: ellipsis;
  white-space: nowrap;

  &.is-unread {
    font-weight: 600;
  }
}

.notice-item__arrow {
  flex: none;
  font-size: 14px;
  color: var(--van-gray-5, #c8c9cc);
}

.notice-item__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  align-items: center;
  margin-top: 6px;
  padding-left: 12px;
  font-size: 12px;
  color: var(--van-text-color-2, #969799);
}

.notice-item__time {
  flex: none;
}
</style>