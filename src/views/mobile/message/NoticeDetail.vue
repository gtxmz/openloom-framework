<template>
  <div class="notice-detail-page">
    <van-nav-bar title="通知详情" left-arrow @click-left="goBack" />

    <div class="notice-detail-page__body">
      <van-loading v-if="loading" class="notice-detail-page__loading" size="24" vertical>加载中…</van-loading>

      <van-empty v-else-if="!notice" image="error" description="内容不存在或已失效" />

      <template v-else>
        <h1 class="notice-title">{{ notice.title }}</h1>
        <div class="notice-meta">
          <span v-if="notice.user">发布人：{{ notice.user }}</span>
          <span class="notice-time">{{ notice.time }}</span>
        </div>
        <div v-if="urgentActive || notice.top" class="notice-tags">
          <van-tag v-if="urgentActive" plain type="danger">紧急</van-tag>
          <van-tag v-if="notice.top" plain type="primary">置顶</van-tag>
        </div>

        <!-- 富文本内容统一消毒后渲染，与 PC 端详情抽屉同一口径 -->
        <div class="notice-content" v-html="safeContent" />

        <div v-if="notice.routePath" class="notice-footer">
          <van-button v-if="routeReachable" block round type="primary" @click="goRoute">前往查看</van-button>
          <span v-else class="notice-footer__hint">该内容需在电脑端查看</span>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 移动端通知详情页
 *
 * <p>打开即由后端 getDetail 标记已读；成功后刷新未读数，返回列表时由页面激活信号重取列表。
 * 不在本地做未读计数加减，避免多端并发下漂移。</p>
 */
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { noticeApi } from "@/api/modules/platform/notice";
import { useNoticeStore } from "@/stores/modules/notice";
import { sanitizeHtml } from "@/utils/sanitizeHtml";
import { isNoticeRouteReachable, resolveMobileNoticeRoute } from "./noticeNav";
import { markNoticeViewed } from "./noticeReadSignal";

defineOptions({ name: "MobileNoticeDetail" });

/** 列表页路径（直链进入详情时的返回兜底） */
const MESSAGE_PATH = "/mobile/message";

const route = useRoute();
const router = useRouter();
const noticeStore = useNoticeStore();

const loading = ref(true);
const notice = ref<NoticeVO | null>(null);
/** 请求序号：快切/重复进入时丢弃过期响应 */
let loadSeq = 0;

/** 富文本内容 XSS 防护 */
const safeContent = computed(() => sanitizeHtml(notice.value?.content || ""));

/** 紧急且在有效期内才展示（urgentExp 缺失视为永久紧急） */
const urgentActive = computed(
  () => !!notice.value?.urgent && !(!!notice.value.urgentExp && new Date(notice.value.urgentExp).getTime() < Date.now())
);

/** 关联页面是否可移动端站内跳转 */
const routeReachable = computed(() => isNoticeRouteReachable(router, notice.value?.routePath));

/** 加载详情：不可见/停用/不存在时接口返回空数据 */
async function load() {
  const raw = route.query.id;
  const id = typeof raw === "string" ? raw : "";
  const seq = ++loadSeq;
  notice.value = null;
  loading.value = true;
  if (!id) {
    loading.value = false;
    return;
  }
  try {
    const { data } = await noticeApi().getDetail(id);
    if (seq !== loadSeq) return;
    notice.value = data ?? null;
    if (notice.value) {
      // 后端 getDetail 已标记已读：通知列表页返回后本地置位该行，不重取列表
      markNoticeViewed(id);
      void noticeStore.fetchUnreadCount();
    }
  } catch {
    if (seq === loadSeq) notice.value = null;
  } finally {
    if (seq === loadSeq) loading.value = false;
  }
}

watch(() => route.query.id, load, { immediate: true });

function goRoute() {
  const target = resolveMobileNoticeRoute(router, notice.value?.routePath);
  if (target) void router.push(target);
}

function goBack() {
  const back = (window.history.state as { back?: string } | null)?.back;
  if (back) router.back();
  else void router.replace(MESSAGE_PATH);
}
</script>

<style scoped lang="scss">
.notice-detail-page {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  background: #fff;
}

.notice-detail-page__body {
  flex: 1;
  min-height: 0;
  padding: 16px;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.notice-detail-page__loading {
  padding: 48px 0;
}

.notice-title {
  margin: 0;
  font-size: 19px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--van-text-color, #323233);
  word-break: break-word;
}

.notice-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 10px;
  font-size: 12px;
  color: var(--van-text-color-2, #969799);
}

.notice-tags {
  display: flex;
  gap: 6px;
  margin-top: 10px;
}

// 富文本基本标签样式还原（口径同 PC 详情抽屉，变量换 Vant）
.notice-content {
  margin-top: 16px;
  font-size: 14px;
  line-height: 1.8;
  color: var(--van-text-color, #323233);
  word-break: break-word;

  :deep(p) {
    margin: 10px 0;
  }

  :deep(h1),
  :deep(h2),
  :deep(h3),
  :deep(h4),
  :deep(h5),
  :deep(h6) {
    margin: 14px 0 8px;
    font-weight: 600;
  }

  :deep(img) {
    max-width: 100%;
    height: auto;
    border-radius: 4px;
  }

  :deep(a) {
    color: var(--van-primary-color, #1989fa);
    text-decoration: underline;
  }

  :deep(ul),
  :deep(ol) {
    margin: 8px 0;
    padding-left: 20px;
  }

  :deep(blockquote) {
    margin: 10px 0;
    padding: 8px 12px;
    border-left: 3px solid var(--van-border-color, #ebedf0);
    background: var(--van-background, #f7f8fa);
    color: var(--van-text-color-2, #969799);
  }

  :deep(code) {
    padding: 2px 6px;
    border-radius: 4px;
    background: var(--van-background, #f7f8fa);
    font-family: inherit;
  }

  :deep(pre) {
    padding: 12px;
    border-radius: 6px;
    overflow-x: auto;
    background: var(--van-background, #f7f8fa);
  }

  :deep(table) {
    display: block;
    width: 100%;
    overflow-x: auto;
    border-collapse: collapse;
  }

  :deep(th),
  :deep(td) {
    padding: 6px 10px;
    border: 1px solid var(--van-border-color, #ebedf0);
  }

  :deep(video),
  :deep(iframe) {
    max-width: 100%;
  }
}

.notice-footer {
  margin-top: 24px;
  padding-bottom: calc(16px + env(safe-area-inset-bottom));
}

.notice-footer__hint {
  display: block;
  font-size: 13px;
  color: var(--van-text-color-2, #969799);
  text-align: center;
}
</style>