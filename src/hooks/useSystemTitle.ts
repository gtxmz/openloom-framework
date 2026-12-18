import { authApi } from "@/api/modules/platform/auth";
import { useGlobalStore } from "@/stores/modules/global";

// 请求序号：首屏与登录页选租户可能并发请求，只应用最后一次的结果
let titleRequestSeq = 0;

/**
 * 系统标题（系统名称与公司/租户名称）加载
 */
export const useSystemTitle = () => {
  const globalStore = useGlobalStore();
  /**
   * 加载系统标题信息并写入全局状态
   *
   * @param compId 公司/租户ID（登录页传当前选中租户；为空时后端按登录用户所属租户或默认租户解析）
   * @returns 本次请求的标题信息（供登录页按租户配置判断免密登录入口），请求失败返回 undefined
   */
  const loadSystemTitle = async (compId?: string): Promise<SystemTitleInfo | undefined> => {
    const seq = ++titleRequestSeq;
    try {
      const { data } = await authApi().getTitle(compId);
      // 并发请求只应用最后一次的结果到全局状态，但返回值始终取本次请求自身的数据
      if (seq === titleRequestSeq) {
        globalStore.setGlobalState("title", data.title ?? "");
        globalStore.setGlobalState("companyName", data.companyName ?? "");
      }
      return data;
    } catch {
      // 标题属辅助信息，加载失败不阻断登录等主流程（错误已由 axios 拦截器统一提示）
      return undefined;
    }
  };
  return { loadSystemTitle };
};
