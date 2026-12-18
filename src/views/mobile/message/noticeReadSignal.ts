/**
 * 详情页已读信号：详情页成功加载后写入，列表页在重新激活时消费一次。
 *
 * <p>用于区分两种激活来源：「从详情返回」只把该行本地置为已读，保留已加载的分页与滚动位置；
 * 「切回底部页签」才重取第一页。模块级变量随 SPA 生命周期存在，不跨页面持久化。</p>
 */
let lastReadNoticeId: string | null = null;

/**
 * 记录刚在详情页查看（后端已标记已读）的通知 id
 *
 * @param id 通知 id
 */
export function markNoticeViewed(id: string | null | undefined): void {
  lastReadNoticeId = id || null;
}

/**
 * 取出并清空已查看信号
 *
 * @return 未被消费过的通知 id，无则为 null
 */
export function takeViewedNoticeId(): string | null {
  const id = lastReadNoticeId;
  lastReadNoticeId = null;
  return id;
}