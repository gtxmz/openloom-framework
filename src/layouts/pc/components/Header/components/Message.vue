<template>
  <div class="message">
    <el-popover ref="popoverRef" placement="bottom" :width="310" trigger="click" @show="handleShow">
      <template #reference>
        <el-badge :value="noticeStore.totalCount" :max="99" :hidden="noticeStore.totalCount === 0" class="item">
          <i :class="'iconfont icon-xiaoxi'" class="toolBar-icon" />
        </el-badge>
      </template>
      <div class="notice-panel">
        <!-- 公告/消息分组：各自独立列表、未读徽标与加载状态 -->
        <el-tabs v-model="activeTab" class="notice-tabs">
          <el-tab-pane name="ANNOUNCEMENT">
            <template #label>
              <span class="tab-label">
                公告
                <el-badge :value="announcementUnread" :max="99" :hidden="announcementUnread === 0" class="tab-badge" />
              </span>
            </template>
          </el-tab-pane>
          <el-tab-pane name="MESSAGE">
            <template #label>
              <span class="tab-label">
                消息
                <el-badge :value="messageUnread" :max="99" :hidden="messageUnread === 0" class="tab-badge" />
              </span>
            </template>
          </el-tab-pane>
        </el-tabs>
        <div class="message-list" v-loading="loadingState[activeTab]">
          <!-- 首次加载无缓存数据：占位容器提供稳定高度，避免容器塌缩导致 loading 遮罩异常 -->
          <div v-if="loadingState[activeTab] && currentList.length === 0" class="message-loading-placeholder" />
          <template v-else>
            <div v-for="item in currentList" :key="item.id" class="message-item" @click="handleDetail(item)">
              <div class="message-content">
                <div class="message-title-row">
                  <el-icon v-if="item.top" class="top-icon"><Top /></el-icon>
                  <span v-if="item.read === false" class="unread-dot" />
                  <span class="message-title" :class="{ unread: item.read === false }" :title="item.title">{{ item.title }}</span>
                  <el-tag v-if="isUrgentActive(item)" type="danger" size="small">紧急</el-tag>
                </div>
                <span class="message-date">{{
                  item.user ? `${item.user} · ${formatRelativeTime(item.time)}` : formatRelativeTime(item.time)
                }}</span>
              </div>
            </div>
            <!-- 三态：加载中（v-loading 遮罩）/ 失败（可重试）/ 空态 -->
            <template v-if="!loadingState[activeTab]">
              <div v-if="errorState[activeTab]" class="message-empty">
                <el-icon class="error-icon"><WarningFilled /></el-icon>
                <div>加载失败，请重试</div>
                <el-button text type="primary" @click="loadType(activeTab)">重新加载</el-button>
              </div>
              <div v-else-if="!currentList.length" class="message-empty">
                <img src="@/assets/images/notData.png" alt="notData" />
                <div>{{ activeTab === "ANNOUNCEMENT" ? "暂无公告" : "暂无消息" }}</div>
              </div>
            </template>
          </template>
        </div>
        <div class="notice-footer">
          <el-button text type="primary" :disabled="currentUnread === 0" :loading="markAllLoading" @click="handleMarkAllRead">
            全部已读
          </el-button>
          <el-button text type="primary" @click="handleViewAll">查看全部</el-button>
        </div>
      </div>
    </el-popover>

    <el-drawer v-model="drawerVisible" title="通知详情" size="1000px" @close="handleDrawerClose">
      <div v-loading="detailLoading" class="notice-detail" element-loading-text="加载中...">
        <template v-if="detail">
          <div class="detail-header">
            <div class="detail-title-row">
              <h3 class="detail-title">{{ detail.title }}</h3>
              <el-tag v-if="isUrgentActive(detail)" type="danger" size="small">紧急</el-tag>
            </div>
            <span class="detail-time">
              <template v-if="detail.user">发布人：{{ detail.user }}&ensp;</template>{{ detail.time }}
            </span>
          </div>
          <div class="notice-content" v-html="sanitizeHtml(detail.content)" />
          <el-button v-if="detail.routePath" type="primary" class="detail-btn" @click="handleGoRoute">前往查看</el-button>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import dayjs from "dayjs";
import { ElMessage } from "element-plus";
import { Top, WarningFilled } from "@element-plus/icons-vue";
import { useNoticeStore } from "@/stores/modules/notice";
import { noticeApi } from "@/api/modules/platform/notice";
import { openNoticeRoute } from "@/utils/flowRoute";
import { sanitizeHtml } from "@/utils/sanitizeHtml";

// read 字段由并行任务补充到 Notice 类型，此处局部扩展避免类型缺失（read 缺失按已读降级）
type NoticeItem = NoticeVO & { read?: boolean };

const router = useRouter();
const noticeStore = useNoticeStore();

const popoverRef = ref();
const drawerVisible = ref(false);
const detail = ref<NoticeVO>();
// 详情请求中（抽屉内容区局部 loading）
const detailLoading = ref(false);
const currentDetailId = ref("");
// 当前分组 Tab：公告 / 消息
type NoticeType = "ANNOUNCEMENT" | "MESSAGE";
const activeTab = ref<NoticeType>("ANNOUNCEMENT");
// 各类型独立的加载/失败状态（三态：加载中 / 空态 / 失败）
const loadingState = reactive<Record<NoticeType, boolean>>({ ANNOUNCEMENT: false, MESSAGE: false });
const errorState = reactive<Record<NoticeType, boolean>>({ ANNOUNCEMENT: false, MESSAGE: false });
// 全部已读按钮 loading（防连点）
const markAllLoading = ref(false);

// 公告/消息分类型列表（混合列表已废弃，铃铛内按类型分组展示）
const latestAnnouncements = computed<NoticeItem[]>(() => noticeStore.latestAnnouncements as NoticeItem[]);
const latestMessages = computed<NoticeItem[]>(() => noticeStore.latestMessages as NoticeItem[]);
const currentList = computed(() => (activeTab.value === "ANNOUNCEMENT" ? latestAnnouncements.value : latestMessages.value));

// 各类型未读数（后端返回字符串，转 Number）
const announcementUnread = computed(() => Number(noticeStore.unreadCount.announcementCount) || 0);
const messageUnread = computed(() => Number(noticeStore.unreadCount.messageCount) || 0);
const currentUnread = computed(() => (activeTab.value === "ANNOUNCEMENT" ? announcementUnread.value : messageUnread.value));

// popover 每次展开都重新拉取两类列表与未读数（read 状态会变化）
const handleShow = () => {
  noticeStore.fetchUnreadCount();
  loadType("ANNOUNCEMENT");
  loadType("MESSAGE");
};

// 拉取单类型列表：面板局部 loading；无旧数据失败时显示失败态，有旧数据失败时保留旧数据，均给出提示
const loadType = async (type: NoticeType) => {
  loadingState[type] = true;
  const ok = await noticeStore.fetchLatest(type, 5);
  if (!ok) {
    const list = type === "ANNOUNCEMENT" ? latestAnnouncements.value : latestMessages.value;
    errorState[type] = list.length === 0;
    ElMessage.error(type === "ANNOUNCEMENT" ? "获取公告列表失败" : "获取消息列表失败");
  } else {
    errorState[type] = false;
  }
  loadingState[type] = false;
};

// 点击条目：有 routePath 直接跳转并关闭下拉；无则 getDetail 打开详情（自动标已读）
const handleDetail = async (item: NoticeItem) => {
  popoverRef.value?.hide();
  if (item.routePath) {
    // fire-and-forget 标已读：不 await 阻塞跳转，成功后本地标记并刷新未读数
    if (item.read === false) {
      noticeApi()
        .setAsRead(item.id)
        .then(() => {
          item.read = true;
          noticeStore.fetchUnreadCount();
        })
        .catch(() => {
          // 标已读失败静默，不阻塞跳转
        });
    }
    openNoticeRoute(router, item.routePath);
    return;
  }
  currentDetailId.value = item.id;
  detail.value = undefined;
  detailLoading.value = true;
  drawerVisible.value = true;
  try {
    const { data } = await noticeApi().getDetail(item.id);
    // 防竞态：请求期间用户已点击其他条目，丢弃旧响应
    if (currentDetailId.value !== item.id) return;
    detail.value = data;
    noticeStore.fetchUnreadCount();
  } catch {
    // 仅当前请求仍有效时才提示并关闭，避免误伤新请求的抽屉
    if (currentDetailId.value === item.id) {
      ElMessage.error("获取通知详情失败");
      drawerVisible.value = false;
    }
  } finally {
    // 仅当仍是最新请求时才复位 loading，避免旧响应提前关掉新请求的 loading
    if (currentDetailId.value === item.id) {
      detailLoading.value = false;
    }
  }
};

// 详情关闭后本地将该条 read 置 true（仅详情加载成功时，失败/加载中不标，避免误标）
// 条目可能来自公告或消息列表，两列表均查找
const handleDrawerClose = () => {
  if (detail.value?.id === currentDetailId.value) {
    const item = [...latestAnnouncements.value, ...latestMessages.value].find(i => i.id === currentDetailId.value);
    if (item) item.read = true;
  }
  currentDetailId.value = "";
};

// 详情页"前往查看"
const handleGoRoute = () => {
  if (detail.value?.routePath) {
    drawerVisible.value = false;
    openNoticeRoute(router, detail.value.routePath);
  }
};

// 紧急标签：urgent=true 且未过期（urgentExp 缺失视为未过期）
const isUrgentActive = (item: NoticeItem) => {
  if (!item.urgent) return false;
  const isExpired = !!item.urgentExp && new Date(item.urgentExp).getTime() < Date.now();
  return !isExpired;
};

// 全部已读：仅标记当前 Tab 对应类型，成功后刷新该类型列表与未读数
const handleMarkAllRead = async () => {
  if (markAllLoading.value) return;
  markAllLoading.value = true;
  try {
    await noticeStore.markAllRead(activeTab.value);
    noticeStore.fetchUnreadCount();
    noticeStore.fetchLatest(activeTab.value, 5);
    ElMessage.success("已全部标记为已读");
  } catch {
    ElMessage.error("操作失败，请重试");
  } finally {
    markAllLoading.value = false;
  }
};

// 查看全部：关闭下拉后按当前 Tab 跳转对应独立查看页
const handleViewAll = () => {
  popoverRef.value?.hide();
  router.push(activeTab.value === "ANNOUNCEMENT" ? "/notice/announcement" : "/notice/message");
};

// 相对时间格式化：刚刚 / x 分钟前 / x 小时前 / x 天前，超过 30 天显示日期
const formatRelativeTime = (time?: string) => {
  if (!time) return "";
  const date = dayjs(time);
  if (!date.isValid()) return time;
  const diff = Date.now() - date.valueOf();
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return "刚刚";
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
  if (diff < 30 * day) return `${Math.floor(diff / day)} 天前`;
  return date.format("YYYY-MM-DD");
};

onMounted(() => {
  noticeStore.fetchLatest("ANNOUNCEMENT", 5);
  noticeStore.fetchLatest("MESSAGE", 5);
  noticeStore.startPolling();
});

onBeforeUnmount(() => {
  noticeStore.stopPolling();
});
</script>

<style scoped lang="scss">
.message-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 220px;
  line-height: 40px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  img {
    width: 64px;
    height: 64px;
  }
  .error-icon {
    font-size: 40px;
    color: var(--el-color-danger);
  }
}
.message-list {
  max-height: 280px;
  overflow-y: auto;
  // 首次加载占位容器：撑起列表高度，保证 v-loading 遮罩正常显示（高度与空态图一致）
  .message-loading-placeholder {
    min-height: 220px;
  }
  .message-item {
    display: flex;
    align-items: center;
    padding: 12px 8px;
    border-bottom: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    cursor: pointer;
    transition: background-color 0.2s ease;
    &:hover {
      background: var(--el-fill-color-light);
    }
    &:last-child {
      border: none;
    }
    .message-content {
      display: flex;
      flex-direction: column;
      width: 100%;
      min-width: 0;
      .message-title-row {
        display: flex;
        align-items: center;
        width: 100%;
        margin-bottom: 6px;
        .top-icon {
          flex-shrink: 0;
          margin-right: 4px;
          color: var(--el-color-warning);
          font-size: 14px;
        }
        .unread-dot {
          flex-shrink: 0;
          width: 6px;
          height: 6px;
          margin-right: 6px;
          border-radius: 50%;
          background: var(--el-color-danger);
        }
        .message-title {
          flex: 1;
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: 13px;
          color: var(--el-text-color-primary);
          &.unread {
            font-weight: 600;
            color: var(--el-text-color-primary);
          }
        }
        :deep(.el-tag) {
          flex-shrink: 0;
          margin-left: 6px;
        }
      }
      .message-date {
        font-size: 12px;
        color: var(--el-text-color-secondary);
      }
    }
  }
}
.notice-panel {
  .notice-tabs {
    margin-bottom: 4px;
    :deep(.el-tabs__header) {
      margin-bottom: 0;
    }
    .tab-label {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      // 未读徽标上移，避免默认贴顶被 Tab 容器裁剪
      .tab-badge {
        :deep(.el-badge__content) {
          top: 2px;
        }
      }
    }
  }
  .notice-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 4px 0;
    border-top: 1px solid var(--el-border-color-lighter);
  }
}
.notice-detail {
  .detail-header {
    padding-bottom: 16px;
    margin-bottom: 16px;
    border-bottom: 1px solid var(--el-border-color-lighter);
    .detail-title-row {
      display: flex;
      align-items: center;
      gap: 8px;
      .detail-title {
        margin: 0;
        font-size: 18px;
        font-weight: 600;
        line-height: 1.4;
        color: var(--el-text-color-primary);
        word-break: break-all;
      }
    }
    .detail-time {
      display: inline-block;
      margin-top: 10px;
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }
  }
  .detail-btn {
    width: 100%;
    margin-top: 24px;
  }
  // 富文本内容样式还原（思路参考 RichTextDisplayRenderer.vue）
  .notice-content {
    overflow: hidden;
    word-break: break-word;
    line-height: 1.6;
    font-size: 14px;
    color: var(--el-text-color-primary);
    :deep(h1),
    :deep(h2),
    :deep(h3),
    :deep(h4),
    :deep(h5),
    :deep(h6) {
      margin-top: 0.5em;
      margin-bottom: 0.3em;
      font-weight: bold;
      line-height: 1.3;
    }
    :deep(h1) {
      font-size: 2em;
    }
    :deep(h2) {
      font-size: 1.5em;
    }
    :deep(h3) {
      font-size: 1.25em;
    }
    :deep(h4) {
      font-size: 1.1em;
    }
    :deep(h5) {
      font-size: 1em;
    }
    :deep(h6) {
      font-size: 0.9em;
    }
    :deep(p) {
      margin-top: 0;
      margin-bottom: 0.6em;
    }
    :deep(ul),
    :deep(ol) {
      padding-left: 1.5em;
      margin-top: 0;
      margin-bottom: 0.6em;
    }
    :deep(li) {
      margin-bottom: 0.2em;
    }
    :deep(blockquote) {
      margin: 0.5em 0;
      padding: 0.4em 1em;
      border-left: 4px solid var(--el-border-color);
      color: var(--el-text-color-secondary);
      background: var(--el-fill-color-light);
    }
    :deep(table) {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 0.6em;
    }
    :deep(th),
    :deep(td) {
      border: 1px solid var(--el-border-color);
      padding: 6px 10px;
      text-align: left;
    }
    :deep(th) {
      background: var(--el-fill-color-light);
      font-weight: bold;
    }
    :deep(a) {
      color: var(--el-color-primary);
      text-decoration: none;
    }
    :deep(a:hover) {
      text-decoration: underline;
    }
    :deep(img) {
      max-width: 100%;
      height: auto;
      vertical-align: middle;
    }
    :deep(pre) {
      margin: 0.5em 0;
      padding: 0.8em 1em;
      background: var(--el-fill-color-light);
      border-radius: 4px;
      overflow-x: auto;
      font-family: monospace;
      font-size: 0.9em;
      line-height: 1.5;
    }
    :deep(code) {
      padding: 0.1em 0.4em;
      background: var(--el-fill-color-light);
      border-radius: 3px;
      font-family: monospace;
      font-size: 0.9em;
    }
    :deep(pre code) {
      padding: 0;
      background: none;
      white-space: pre;
    }
    :deep(hr) {
      border: none;
      border-top: 1px solid var(--el-border-color);
      margin: 0.8em 0;
    }
  }
}
</style>
