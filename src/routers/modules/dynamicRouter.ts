import { router } from "@/routers/index";
import { LOGIN_URL, LOGIN_FLAG_COOKIE } from "@/config";
import type { RouteRecordRaw } from "vue-router";
import { useAuthStore } from "@/stores/modules/auth";
import Cookies from "js-cookie";
import { Message } from "@/utils/message";
import { getExtraPageComponents } from "@/routers/pageComponents";

// 引入包内 views 文件夹下所有 vue 文件；业务自有页面经 registerPageComponents 注入，查找业务优先
const modules = import.meta.glob("@/views/**/*.vue");
const lookupPageComponent = (componentPath: string) => {
  const key = "/src/views" + (componentPath.startsWith("/") ? componentPath : "/" + componentPath) + ".vue";
  return getExtraPageComponents()[key] ?? modules[key];
};
const iframeLinkComponent = import.meta.glob("@/layouts/pc/components/Main/components/IframeLink.vue");
const dynamicPageComponent = import.meta.glob("@/layouts/pc/components/Main/components/DynamicPage.vue");

// 动态路由是否已成功注册：守卫按"静态扁平数 vs 实际注册数"判断是否加载，一旦有 name 冲突该比较会恒成立并无限重入，故以标志兜底
let dynamicInitDone = false;

/**
 * @description 动态路由是否已成功注册
 * @return true 表示已注册完成，守卫无需再按路由数量比较重复加载
 */
export const isDynamicInitDone = () => dynamicInitDone;

/**
 * @description 标记动态路由已注册完成（移动端独立初始化入口复用）
 */
export const markDynamicInitDone = () => {
  dynamicInitDone = true;
};

/**
 * @description 重置动态路由注册标志，登出/换号/权限变更时随 resetRouter 调用
 */
export const resetDynamicInitDone = () => {
  dynamicInitDone = false;
};

/**
 * @description 初始化动态路由
 */
export const initDynamicRouter = async () => {
  const authStore = useAuthStore();
  try {
    await authStore.getMenuPerms();
    // 判断当前用户有没有菜单权限
    if (!authStore.authMenuListGet.length) {
      Message.notify("error", "当前账号无任何菜单权限，请联系系统管理员！", "无权限访问", 3000);
      Cookies.remove(LOGIN_FLAG_COOKIE);
      await router.replace(LOGIN_URL);
      return Promise.reject("No permission");
    }
    await addDyRouter();
    markDynamicInitDone();
  } catch (error) {
    // 当按钮 || 菜单请求出错时，重定向到登陆页
    Cookies.remove(LOGIN_FLAG_COOKIE);
    //await router.push(LOGIN_URL);
    return Promise.reject(error);
  }
};

export const addDyRouter = async () => {
  const authStore = useAuthStore();
  try {
    authStore.flatMenuListGet.forEach(item => {
      item.children && delete item.children;
      if ((item.meta.isIframe && item.meta.url) || item.type === "FINE_REPORT") {
        //内嵌式的iframe其实没有component也不影响显示，因为不是通过这个方式实现的，不过没有component的话控制台会显示告警信息
        item.component = iframeLinkComponent["/src/layouts/pc/components/Main/components/IframeLink.vue"];
        item.name = item.path;
      } else if (item.type === "DYNAMIC_PAGE") {
        item.component = dynamicPageComponent["/src/layouts/pc/components/Main/components/DynamicPage.vue"];
      } else if (item.component && typeof item.component === "string") {
        item.component = lookupPageComponent(item.component);
      }
      item.name = item.path;
      if (item.meta.isFull) {
        router.addRoute(item as unknown as RouteRecordRaw);
      } else {
        router.addRoute("/", item as unknown as RouteRecordRaw);
      }
    });
  } catch (error) {
    // 当按钮 || 菜单请求出错时，重定向到登陆页
    Cookies.remove(LOGIN_FLAG_COOKIE);
    await router.push(LOGIN_URL);
    return Promise.reject(error);
  }
};
