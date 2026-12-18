<template>
  <div class="mobile-message">
    <van-tabs v-model:active="activeType" class="msg-tabs" line-width="40px" line-height="3px">
      <van-tab
        v-for="tab in TABS"
        :key="tab.type"
        :name="tab.type"
        :title="tab.title"
        :badge="badgeOf(tab.type)"
        :show-zero-badge="false"
      />
    </van-tabs>

    <div class="msg-body">
      <template v-for="tab in TABS" :key="tab.type">
        <!-- 只渲染激活分类：隐藏的 van-list 会在不可见的滚动容器里反复触发触底加载 -->
        <div v-if="activeType === tab.type" class="msg-pane">
          <!-- 工具条常驻：已读筛选 + 全部已读（仅当前分类，后端按类型分别标记） -->
          <div class="msg-toolbar">
            <div class="msg-toolbar__filters">
              <button type="button" class="msg-chip" :class="{ 'is-active': !onlyUnread }" @click="onlyUnread = false">
                全部
              </button>
              <button type="button" class="msg-chip" :class="{ 'is-active': onlyUnread }" @click="onlyUnread = true">
                只看未读
              </button>
            </div>
            <van-button
              size="mini"
              plain
              type="primary"
              :disabled="!unreadOf(tab.type)"
              :loading="allReadLoading"
              @click="onAllRead(tab.type)"
            >
              全部已读
            </van-button>
          </div>

          <van-pull-refresh v-model="refreshing[tab.type]" class="msg-pull" @refresh="onPullRefresh(tab.type)">
            <van-list
              v-model:loading="panels[tab.type].loading"
              :finished="panels[tab.type].finished"
              :finished-text="panels[tab.type].rows.length ? '没有更多了' : ''"
              @load="onLoad(tab.type)"
            >
              <NoticeItem v-for="row in panels[tab.type].rows" :key="row.id" :row="row" @click="onOpenRow(row)" />
            </van-list>

            <van-empty v-if="isEmpty(tab.type)" :description="emptyTextOf(tab.type)" />
            <div v-else-if="isFailed(tab.type)" class="msg-error">
              <van-empty image="error" description="加载失败" />
              <van-button size="small" plain type="primary" @click="onRetry(tab.type)">重新加载</van-button>
            </div>
          </van-pull-refresh>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 移动端「消息」页：查看公告与消息（列表 / 详情 / 已读）
 *
 * <p>数据与已读口径复用 PC 端通知能力：/notice/* 接口、noticeStore 未读数、sanitizeHtml 渲染；
 * 详情页打开即由后端标记已读，返回列表时通过页面激活信号重取，不在本地做计数加减。
 * 已读筛选与「全部已读」放在当前分类的列表工具条上：后端按类型分别标记，位置与实际作用域一致。</p>
 */
import { onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { showConfirmDialog, showToast } from "vant";
import NoticeItem from "./NoticeItem.vue";
import { useNoticeList, type NoticeKind } from "./useNoticeList";
import { resolveMobileNoticeRoute } from "./noticeNav";
import { markNoticeViewed, takeViewedNoticeId } from "./noticeReadSignal";
import { noticeApi } from "@/api/modules/platform/notice";
import { useNoticeStore } from "@/stores/modules/notice";
import { usePageActivation } from "@/hooks/usePageActivation";

defineOptions({ name: "MobileMessagePage" });

/** 分类页签配置 */
const TABS: { type: NoticeKind; title: string; emptyText: string; emptyUnreadText: string }[] = [
  { type: "ANNOUNCEMENT", title: "公告", emptyText: "暂无公告", emptyUnreadText: "没有未读的公告" },
  { type: "MESSAGE", title: "消息", emptyText: "暂无消息", emptyUnreadText: "没有未读的消息" }
];

/** 详情页路由 */
const DETAIL_PATH = "/mobile/message/detail";

const router = useRouter();
const noticeStore = useNoticeStore();
const activeType = ref<NoticeKind>("ANNOUNCEMENT");
/** 只看未读筛选：由服务端按 read=false 过滤，切换后两个分类数据同时失效 */
const onlyUnread = ref(false);
const { panels, refreshing, loadNextPage, reloadFirstPage, resetPanel, resetAll, onPullRefresh } = useNoticeList({
  onlyUnread
});
/** 全部已读请求中（防连点） */
const allReadLoading = ref(false);
/** 行点击跳转防连点 */
let opening = false;

/** 分类未读数（后端返回字符串） */
function unreadOf(type: NoticeKind): number {
  return Number(type === "ANNOUNCEMENT" ? noticeStore.unreadCount.announcementCount : noticeStore.unreadCount.messageCount) || 0;
}

/** 页签角标：超过两位数收敛为 99+，避免窄屏挤压标题 */
function badgeOf(type: NoticeKind): string {
  const count = unreadOf(type);
  return count > 99 ? "99+" : String(count);
}

const onLoad = (type: NoticeKind) => {
  void loadNextPage(type);
};

const onRetry = (type: NoticeKind) => {
  void resetPanel(type);
};

const isEmpty = (type: NoticeKind): boolean =>
  panels[type].loaded && panels[type].finished && !panels[type].failed && panels[type].rows.length === 0;

const isFailed = (type: NoticeKind): boolean => panels[type].failed && panels[type].rows.length === 0;

/** 空态文案：只看未读时提示"没有未读的..." */
const emptyTextOf = (type: NoticeKind): string => {
  const tab = TABS.find(item => item.type === type);
  if (!tab) return "";
  return onlyUnread.value ? tab.emptyUnreadText : tab.emptyText;
};

/** fire-and-forget 标已读：成功后本地置位并刷新未读数，失败静默不阻塞跳转 */
function markRead(row: NoticeVO) {
  if (row.read !== false) return;
  noticeApi()
    .setAsRead(row.id)
    .then(() => {
      row.read = true;
      void noticeStore.fetchUnreadCount();
    })
    .catch(() => {
      // 静默
    });
}

/** 行点击：routePath 在移动端可站内打开则标已读并跳转（流程消息转移动端流程页），否则进入详情 */
function onOpenRow(row: NoticeVO) {
  if (opening) return;
  opening = true;
  const target = resolveMobileNoticeRoute(router, row.routePath);
  if (target) {
    markRead(row);
    // 关联页返回时同样保留列表位置（该行已本地置为已读）
    markNoticeViewed(row.id);
  }
  const navigation = target ? router.push(target) : router.push({ path: DETAIL_PATH, query: { id: row.id } });
  void navigation.finally(() => {
    opening = false;
  });
}

/** 全部已读：仅作用于传入分类，二次确认后执行 */
async function onAllRead(type: NoticeKind) {
  if (allReadLoading.value || !unreadOf(type)) return;
  const label = TABS.find(tab => tab.type === type)?.title ?? "";
  try {
    await showConfirmDialog({ title: "提示", message: `确定将「${label}」全部标记为已读吗？` });
  } catch {
    return;
  }
  allReadLoading.value = true;
  try {
    await noticeStore.markAllRead(type);
    await reloadFirstPage(type);
    await noticeStore.fetchUnreadCount();
    showToast("操作成功");
  } catch {
    showToast("操作失败，请重试");
  } finally {
    allReadLoading.value = false;
  }
}

onMounted(() => {
  void noticeStore.fetchUnreadCount();
});

// 切换分类时静默重取该分类第一页（未加载过的分类由 van-list 首次挂载自动拉取）
watch(activeType, type => {
  if (panels[type].loaded) void reloadFirstPage(type);
});

// 切换已读筛选：两个分类数据同时失效，当前分类重拉第一页
watch(onlyUnread, () => {
  resetAll();
  void loadNextPage(activeType.value);
});

// 从详情页返回或切回页签时刷新（本页不是 keep-alive 直接子组件，不能用 onActivated）
usePageActivation(() => {
  void noticeStore.fetchUnreadCount();
  const viewedId = takeViewedNoticeId();
  if (viewedId) {
    // 只看未读时读过的条目已不属于当前筛选，重拉第一页（该行自然消失）
    if (onlyUnread.value) {
      void reloadFirstPage(activeType.value);
      return;
    }
    // 从详情返回：只置位刚看过的行，保留已加载的分页与滚动位置
    for (const type of TABS.map(tab => tab.type)) {
      const row = panels[type].rows.find(item => item.id === viewedId);
      if (row) {
        row.read = true;
        break;
      }
    }
    return;
  }
  // 切回页签：静默重取第一页
  void reloadFirstPage(activeType.value);
});
</script>

<style scoped lang="scss">
.mobile-message {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  background: var(--van-background, #f7f8fa);
}

.msg-tabs {
  flex: none;
  background: #fff;
  border-bottom: 1px solid var(--van-border-color, #ebedf0);

  :deep(.van-tab) {
    font-size: 15px;
  }

  :deep(.van-tabs__line) {
    border-radius: 2px;
  }
}

// 页签内容区不使用（列表自绘），避免空容器占位
.msg-tabs :deep(.van-tabs__content) {
  display: none;
}

.msg-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.msg-pane {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.msg-toolbar {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  height: 44px;
  padding: 0 16px;
  background: #fff;
}

.msg-toolbar__filters {
  display: flex;
  gap: 8px;
}

// 筛选胶囊：激活态主色描边+主色文字，未激活灰描边灰字
.msg-chip {
  height: 26px;
  padding: 0 12px;
  border: 1px solid var(--van-border-color, #ebedf0);
  border-radius: 13px;
  background: #fff;
  font-size: 12px;
  line-height: 24px;
  color: var(--van-text-color-2, #646566);

  &.is-active {
    border-color: var(--van-primary-color, #1989fa);
    color: var(--van-primary-color, #1989fa);
  }
}

.msg-pull {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.msg-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-bottom: 24px;
}
</style>