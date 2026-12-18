import { ref } from "vue";
import { userApi } from "@/api/modules/platform/user";

/** 模块级缓存：同一用户在多处展示只查一次（跨组件、跨页面复用） */
const cache = new Map<string, SimpleUserType>();

/** 进行中的请求：并发展开同一人的卡片只发一次接口 */
const pending = new Map<string, Promise<SimpleUserType | null>>();

/** 读取已缓存的人员信息（未加载过返回 null，不触发请求） */
export function getCachedUserProfile(userId?: string): SimpleUserType | null {
  if (!userId) return null;
  return cache.get(userId) ?? null;
}

/**
 * 按用户 ID 拉取人员简要信息。
 * 失败返回 null（接口错误已由全局拦截器提示），并清掉进行中记录以便下次重试。
 */
export function fetchUserProfile(userId: string): Promise<SimpleUserType | null> {
  const cached = cache.get(userId);
  if (cached) return Promise.resolve(cached);
  const inflight = pending.get(userId);
  if (inflight) return inflight;
  const task = userApi()
    .getUsersByIds([userId])
    .then(res => {
      const rows = res.data ?? [];
      const found = rows.find(item => item.id === userId) ?? rows[0] ?? null;
      if (found) cache.set(userId, found);
      return found;
    })
    .catch(() => null)
    .finally(() => pending.delete(userId));
  pending.set(userId, task);
  return task;
}

/**
 * 人员详情卡片的懒加载状态（首次展开时取数，命中缓存同步填充）。
 * PC 与移动端外壳共用这一份缓存，避免同一人重复请求。
 */
export function useUserProfile(getUserId: () => string | undefined) {
  const user = ref<SimpleUserType | null>(getCachedUserProfile(getUserId()));
  const loading = ref(false);
  const failed = ref(false);

  async function ensure(): Promise<void> {
    const id = getUserId();
    if (!id || user.value) return;
    const cached = getCachedUserProfile(id);
    if (cached) {
      user.value = cached;
      return;
    }
    loading.value = true;
    failed.value = false;
    try {
      const found = await fetchUserProfile(id);
      // 目标已切换时丢弃旧响应
      if (getUserId() !== id) return;
      user.value = found;
      failed.value = !found;
    } finally {
      loading.value = false;
    }
  }

  return { user, loading, failed, ensure };
}
