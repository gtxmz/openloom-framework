import http from "@/api";
import type { PageResult } from "@/api/interface";

export const noticeApi = () => {
  return {
    getUnreadCount: () => {
      return http.post<UnreadCount>("/notice/getUnreadCount", {}, { loading: false });
    },
    getPageList: (params: ReqNoticeParams) => {
      return http.post<PageResult<NoticeVO>>("/notice/getPageList", params);
    },
    getDetail: (id: string, edit: boolean = false) => {
      // 详情抽屉内使用局部 v-loading，关闭默认全屏 loading
      return http.post<NoticeVO>("/notice/getDetail", { id, edit }, { loading: false });
    },
    setAsRead: (noticeId: string) => {
      // fire-and-forget 静默标已读（点击公告跳转/详情自动标已读），关闭默认全屏 loading
      return http.post("/notice/setAsRead", { noticeId }, { loading: false });
    },
    setAllAsRead: (type: string) => {
      // 调用方（下拉面板/查看页）均有局部按钮 loading 反馈，关闭默认全屏 loading
      return http.post("/notice/setAllAsRead", { type }, { loading: false });
    },
    getLatestList: (params: ReqLatestNoticeParams) => {
      return http.post<NoticeVO[]>("/notice/getLatestList", params, { loading: false });
    },
    getManagePageList: (params: ReqNoticeParams) => {
      return http.post<PageResult<NoticeVO>>("/notice/getManagePageList", params);
    },
    addOrUpdate: (params: Notice) => {
      return http.post("/notice/addOrUpdate", params);
    },
    changeStatus: (id: string, enable: boolean) => {
      return http.post("/notice/changeStatus", { id, enable });
    },
    delete: (id: string) => {
      return http.post("/notice/delete", { id });
    },
    // 抽屉内表格使用局部 v-loading，关闭默认全屏 loading
    getRecipientPageList: (params: ReqRecipientPageParams) => {
      return http.post<PageResult<NoticeRecipient>>("/notice/getRecipientPageList", params, { loading: false });
    }
  };
};
