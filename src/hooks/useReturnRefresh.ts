import { onBeforeUnmount, onMounted } from "vue";

/**
 * 新页签打开后返回本页时触发刷新。
 *
 * visibilitychange 为主通道、window focus 兜底；打开新页签瞬间可能补发一次 focus，
 * 页面从未隐藏且距打开不足 1 秒时忽略，避免提前消费刷新机会。
 *
 * @param refresh 返回本页时执行的刷新逻辑
 * @param enabled 是否允许刷新（设计态/静态示例态返回 false）
 * @returns markOpened 打开新页签后调用，记录刷新起点
 */
export const useReturnRefresh = (refresh: () => void, enabled: () => boolean = () => true) => {
  const FOCUS_GUARD_MS = 1000;
  let openedAt = 0;
  let hiddenSinceOpen = false;

  const markOpened = () => {
    openedAt = Date.now();
    hiddenSinceOpen = false;
  };

  const tryRefresh = () => {
    if (!openedAt || !enabled()) return;
    if (document.visibilityState !== "visible") return;
    if (!hiddenSinceOpen && Date.now() - openedAt < FOCUS_GUARD_MS) return;
    openedAt = 0;
    hiddenSinceOpen = false;
    refresh();
  };

  const handleVisibilityChange = () => {
    if (!openedAt) return;
    if (document.visibilityState === "hidden") hiddenSinceOpen = true;
    else tryRefresh();
  };

  onMounted(() => {
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", tryRefresh);
  });

  onBeforeUnmount(() => {
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    window.removeEventListener("focus", tryRefresh);
  });

  return { markOpened };
};
