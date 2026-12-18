/**
 * 移动端动态路由模块
 * 按移动端平台拉取权限菜单并注册路由（与 PC 共用菜单→路由的注册逻辑）
 */
import Cookies from "js-cookie";
import { LOGIN_FLAG_COOKIE } from "@/config";
import { useAuthStore } from "@/stores/modules/auth";
import { addDyRouter, markDynamicInitDone } from "@/routers/modules/dynamicRouter";

/**
 * 初始化移动端动态路由
 * 菜单为空属正常结果（账号无移动端菜单权限），由移动布局展示无权限提示页，不做登出处理
 */
export const initMobileDynamicRouter = async () => {
  const authStore = useAuthStore();
  try {
    await authStore.getMenuPerms();
    await addDyRouter();
    markDynamicInitDone();
  } catch (e) {
    // 与 PC 初始化失败口径一致：会话失效清除登录态标记，由守卫回到登录页
    Cookies.remove(LOGIN_FLAG_COOKIE);
    throw e;
  }
};
