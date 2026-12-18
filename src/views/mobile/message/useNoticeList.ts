/**
 * 公告 / 消息双分类分页列表状态机
 *
 * <p>分页与失败处理口径对齐移动端既有的 FlowCenterRenderer：
 * 请求在途去重、序号令牌丢弃过期响应、短页兜底、失败即 finished 避免 van-list 无限重试。</p>
 */
import { reactive, type Ref } from "vue";
import { noticeApi } from "@/api/modules/platform/notice";

/** 通知分类（与后端 NoticeType 一致） */
export type NoticeKind = "ANNOUNCEMENT" | "MESSAGE";

/** 每页条数 */
const PAGE_SIZE = 15;

/** 单个分类的列表状态 */
export interface NoticePanelState {
  /** 已加载的数据行 */
  rows: NoticeVO[];
  /** 已加载到的页码 */
  pageNum: number;
  /** 是否已全部加载 */
  finished: boolean;
  /** van-list 的加载态 */
  loading: boolean;
  /** 是否至少成功加载过一次（区分"暂无数据"与"尚未加载"） */
  loaded: boolean;
  /** 首屏加载失败（用于展示重试入口） */
  failed: boolean;
  /** 是否有请求在途（防 van-list 与刷新并发触发） */
  fetching: boolean;
  /** 请求序号（丢弃过期响应） */
  seq: number;
}

/** 创建空的面板状态 */
const createPanel = (): NoticePanelState => ({
  rows: [],
  pageNum: 0,
  finished: false,
  loading: false,
  loaded: false,
  failed: false,
  fetching: false,
  seq: 0
});

/**
 * 声明公告 / 消息两个独立分页面板
 *
 * @param options.onlyUnread 只看未读开关（切换后需调用 resetAll 后重拉）
 */
export function useNoticeList(options: { onlyUnread: Ref<boolean> }) {
  /** 两个分类各自独立的列表状态 */
  const panels = reactive<Record<NoticeKind, NoticePanelState>>({
    ANNOUNCEMENT: createPanel(),
    MESSAGE: createPanel()
  });

  /** 下拉刷新中的分类 */
  const refreshing = reactive<Record<NoticeKind, boolean>>({ ANNOUNCEMENT: false, MESSAGE: false });

  /**
   * 组装分页请求参数：只看未读时由服务端按 read=false 过滤（本地过滤会跨页失真）
   *
   * @param type 通知分类
   * @param pageNum 页码
   */
  const buildParams = (type: NoticeKind, pageNum: number): ReqNoticeParams => {
    const params: ReqNoticeParams = { type, enable: true, pageNum, pageSize: PAGE_SIZE };
    if (options.onlyUnread.value) params.read = false;
    return params;
  };

  /**
   * 拉取下一分页（van-list 触底回调）
   *
   * @param type 通知分类
   */
  async function loadNextPage(type: NoticeKind) {
    const panel = panels[type];
    if (panel.fetching || panel.finished) {
      // 本次回调不再发请求，须复位 van-list 的加载态，否则组件会停在"加载中"不再触发触底
      panel.loading = false;
      return;
    }
    const token = ++panel.seq;
    const next = panel.pageNum + 1;
    panel.fetching = true;
    panel.loading = true;
    try {
      const { data } = await noticeApi().getPageList(buildParams(type, next));
      if (token !== panel.seq) return;
      const rows = data?.data ?? [];
      panel.rows = next === 1 ? rows : panel.rows.concat(rows);
      panel.pageNum = next;
      panel.loaded = true;
      panel.failed = false;
      const total = Number(data?.total ?? 0);
      panel.finished = rows.length < PAGE_SIZE || panel.rows.length >= total;
    } catch {
      // 错误已由全局拦截提示，结束加载避免无限重试
      if (token === panel.seq) {
        panel.failed = true;
        panel.finished = true;
      }
    } finally {
      if (token === panel.seq) {
        panel.fetching = false;
        panel.loading = false;
      }
    }
  }

  /**
   * 静默重取第一页：保留旧数据，失败不提示也不清空
   *
   * @param type 通知分类
   */
  async function reloadFirstPage(type: NoticeKind) {
    const panel = panels[type];
    if (panel.fetching) return;
    const token = ++panel.seq;
    panel.fetching = true;
    try {
      const { data } = await noticeApi().getPageList(buildParams(type, 1));
      if (token !== panel.seq) return;
      const rows = data?.data ?? [];
      panel.rows = rows;
      panel.pageNum = 1;
      panel.loaded = true;
      panel.failed = false;
      const total = Number(data?.total ?? 0);
      panel.finished = rows.length < PAGE_SIZE || rows.length >= total;
    } catch {
      // 静默失败：保留现有数据
    } finally {
      if (token === panel.seq) {
        panel.fetching = false;
        // 本请求在途期间 van-list 触发的加载回调会被 fetching 挡回，这里一并复位其加载态
        panel.loading = false;
      }
    }
  }

  /**
   * 清空并重头加载（失败重试 / 空列表下拉刷新）
   *
   * @param type 通知分类
   */
  function resetPanel(type: NoticeKind): Promise<void> {
    const panel = panels[type];
    panel.seq++;
    panel.rows = [];
    panel.pageNum = 0;
    panel.finished = false;
    panel.loaded = false;
    panel.failed = false;
    panel.fetching = false;
    panel.loading = true;
    return loadNextPage(type);
  }

  /**
   * 清空两个分类的列表状态（筛选条件变化时两个分类的数据同时失效）
   *
   * <p>不直接发请求：当前分类由调用方 loadNextPage 重拉，另一分类切回时 van-list 挂载自动拉取。</p>
   */
  function resetAll() {
    (["ANNOUNCEMENT", "MESSAGE"] as const).forEach(type => {
      const panel = panels[type];
      panel.seq++;
      panel.rows = [];
      panel.pageNum = 0;
      panel.finished = false;
      panel.loaded = false;
      panel.failed = false;
      panel.fetching = false;
      panel.loading = false;
    });
  }

  /**
   * 下拉刷新：无数据时重头加载，有数据时静默重取第一页
   *
   * @param type 通知分类
   */
  async function onPullRefresh(type: NoticeKind) {
    refreshing[type] = true;
    try {
      if (panels[type].rows.length === 0) {
        await resetPanel(type);
      } else {
        await reloadFirstPage(type);
      }
    } finally {
      refreshing[type] = false;
    }
  }

  return { panels, refreshing, loadNextPage, reloadFirstPage, resetPanel, resetAll, onPullRefresh };
}