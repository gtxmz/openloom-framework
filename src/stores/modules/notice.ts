import { defineStore } from "pinia";
import { useIntervalFn, useDocumentVisibility } from "@vueuse/core";
import { watch } from "vue";
import { noticeApi } from "@/api/modules/platform/notice";

// 轮询定时器与可见性监听的模块级引用（非响应式，避免污染 state）
let pollingTimer: ReturnType<typeof useIntervalFn> | null = null;
let stopWatchVisibility: (() => void) | null = null;
// fetchLatest 请求序号守卫：按类型独立计数（公告/消息并行拉取互不影响），仅同类型最后一次请求可写列表，防止旧响应覆盖新数据
const latestRequestSeq: Record<string, number> = {};

export const useNoticeStore = defineStore("openloom-notice", {
  // 未读数与最新列表不做持久化，避免登出残留/切换账号错乱
  state: (): {
    unreadCount: UnreadCount;
    latestAnnouncements: NoticeVO[];
    latestMessages: NoticeVO[];
  } => ({
    unreadCount: {
      announcementCount: "0",
      messageCount: "0"
    },
    latestAnnouncements: [],
    latestMessages: []
  }),
  getters: {
    // 总未读数（后端返回字符串，转 Number 相加）
    totalCount: state => Number(state.unreadCount.announcementCount) + Number(state.unreadCount.messageCount)
  },
  actions: {
    // 拉取未读数（静默失败，不打断用户操作）
    async fetchUnreadCount() {
      try {
        const { data } = await noticeApi().getUnreadCount();
        this.unreadCount = data;
      } catch {
        // 静默
      }
    },
    // 拉取最新列表：按类型分别存入 latestAnnouncements / latestMessages（type 必传，混合列表已废弃）
    // 返回 boolean：true 成功 / false 失败（失败静默，由调用方决定 UI 反馈）
    async fetchLatest(type?: string, num = 5) {
      const seqKey = type ?? "ALL";
      const requestId = (latestRequestSeq[seqKey] = (latestRequestSeq[seqKey] ?? 0) + 1);
      try {
        const params: ReqLatestNoticeParams = { num, enable: true };
        if (type) params.type = type;
        const { data } = await noticeApi().getLatestList(params);
        // 同类型已有更新的请求发出，丢弃本次旧响应
        if (requestId !== latestRequestSeq[seqKey]) return false;
        if (type === "ANNOUNCEMENT") {
          this.latestAnnouncements = data;
        } else if (type === "MESSAGE") {
          this.latestMessages = data;
        }
        return true;
      } catch {
        // 静默
        return false;
      }
    },
    // 单类型"全部已读"：成功后清零对应类型未读数，失败抛出异常（由调用方提示）
    async markAllRead(type: "ANNOUNCEMENT" | "MESSAGE") {
      await noticeApi().setAllAsRead(type);
      if (type === "ANNOUNCEMENT") {
        this.unreadCount.announcementCount = "0";
      } else {
        this.unreadCount.messageCount = "0";
      }
    },
    // 开始轮询未读数（30s 间隔，立即执行一次）
    startPolling() {
      if (pollingTimer) return;
      pollingTimer = useIntervalFn(
        () => {
          this.fetchUnreadCount();
        },
        30000,
        { immediateCallback: true } // 启动时立即拉取一次未读数，之后每 30s 轮询
      );
      // 页面隐藏时暂停轮询，恢复可见时立即补拉一次并继续
      if (!stopWatchVisibility) {
        stopWatchVisibility = watch(useDocumentVisibility(), current => {
          if (current === "hidden") {
            pollingTimer?.pause();
          } else if (current === "visible") {
            this.fetchUnreadCount();
            pollingTimer?.resume();
          }
        });
      }
    },
    // 停止轮询（登出或 token 失效时调用）：真正停止并清理引用，重新登录后可再次 startPolling
    stopPolling() {
      pollingTimer?.pause();
      pollingTimer = null;
      stopWatchVisibility?.();
      stopWatchVisibility = null;
    }
  }
});
