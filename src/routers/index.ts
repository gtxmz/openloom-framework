import { getEnv } from "@/config/env";
import { getAppVersionNumber } from "@/config/appInfo";
import { createRouter, createWebHashHistory, createWebHistory, type RouteRecordRaw, type Router } from "vue-router";
import { useUserStore } from "@/stores/modules/user";
import { useAuthStore } from "@/stores/modules/auth";
import { LOGIN_URL, ROUTER_WHITE_LIST, LOGIN_FLAG_COOKIE, ADSSO_TOTP_COOKIE } from "@/config";
import { initDynamicRouter, isDynamicInitDone, resetDynamicInitDone } from "@/routers/modules/dynamicRouter";
import { staticPCRouter, staticMobileRouter } from "@/routers/modules/staticRouter";
import NProgress from "@/config/nprogress";
import { useTabsStore } from "@/stores/modules/tabs";
import { useKeepAliveStore } from "@/stores/modules/keepAlive";
import Cookies from "js-cookie";
import { userApi } from "@/api/modules/platform/user";
import { getFlatRouterList, getVersion } from "@/utils";
import { resolveMobileLanding } from "@/utils/mobileTabs";
import mittBus from "@/utils/mittBus";
import { useGlobalStore } from "@/stores/modules/global";
import { adSSOLogin } from "@/utils/adAutoLogin";
import { todoSSO, TODO_SESSION_KEY, isTodoSession } from "@/utils/todoLogin";
import { isMobileBrowser } from "@/utils/browser.ts";
import { Message } from "@/utils/message";
import { deactivateShareContext } from "@/utils/shareContext";

const routerMode = {
  hash: () => createWebHashHistory(),
  history: () => createWebHistory()
};
/** 受限待办会话可访问的页面：PC业务表单页 / 移动端流程表单页 */
const TODO_ALLOWED_PATHS = ["/bizForm", "/mobileFlowForm"];
let globalStore: any = null;
/**
 * @description 判断路径是否命中路由白名单，支持 /page/** 形式的通配配置（匹配该前缀下的所有路径，含前缀本身）
 * */
const isRouterWhiteList = (path: string): boolean => {
  return ROUTER_WHITE_LIST.some(item => {
    // 以 /** 结尾的通配配置
    if (item.endsWith("/**")) {
      const prefix = item.slice(0, -3);
      return path === prefix || path.startsWith(`${prefix}/`);
    }
    return item === path;
  });
};
/**
 * @description 📚 路由参数配置简介
 * @param meta.icon ==> 菜单和面包屑对应的图标
 * @param meta.title ==> 路由标题 (用作 document.title || 菜单的名称)
 * @param meta.activeMenu ==> 当前路由为详情页时，需要高亮的菜单
 * @param meta.isLink ==> 路由外链时填写的访问地址
 * @param meta.isHide ==> 是否在菜单中隐藏 (通常列表详情页需要隐藏)
 * @param meta.isFull ==> 菜单是否全屏 (示例：数据大屏页面)
 * @param meta.isAffix ==> 菜单是否固定在标签页中 (首页通常是固定项)
 * @param meta.isKeepAlive ==> 当前路由是否缓存
 * @param routes
 * @param platform
 * */

export function createAppRouter(routes: RouteRecordRaw[], platform: "pc" | "mobile") {
  // env 在 install 注入后才创建路由，因此这些读取必须发生在函数内而非模块求值期
  const mode = getEnv("VITE_ROUTER_MODE");
  const adAutoLogin = JSON.parse(getEnv("VITE_AD_AUTO_LOGIN") ?? "false");
  const cookiesMsgKey = getEnv("VITE_COOKIES_MSG_KEY");
  const cookiesMsgType = getEnv("VITE_COOKIES_MSG_TYPE");
  const router = createRouter({
    history: routerMode[mode]?.() ?? createWebHistory(),
    routes: [...routes],
    strict: false,
    scrollBehavior: () => ({ left: 0, top: 0 })
  });
  /**
   * @description 按平台初始化动态路由：移动端拉取移动平台菜单，PC 走原有逻辑
   * */
  const initDynamicRouterByPlatform = async () => {
    if (platform === "mobile") {
      const { initMobileDynamicRouter } = await import("@/routers/modules/mobileDynamicRouter");
      await initMobileDynamicRouter();
    } else {
      await initDynamicRouter();
    }
  };
  /**
   * @description 路由拦截 beforeEach(路由进入之前)
   **/
  router.beforeEach(async (to, from) => {
    //离开分享页路径时兜底停用分享上下文（防跨页残留导致后续请求误带分享标识）
    if (!to.path.startsWith("/page/")) {
      deactivateShareContext();
    }
    //后端单点登录后通过302跳转到前端时若有消息要提示给前端显示会通过cookies来传递，这里接收
    const msg = Cookies.get(cookiesMsgKey);
    if (msg) {
      const type = Cookies.get(cookiesMsgType) ?? "error";
      Cookies.remove(cookiesMsgKey);
      Cookies.remove(cookiesMsgType);
      const validTypes = ["success", "warning", "info", "error"] as const;
      const { ElMessage } = await import("element-plus");
      ElMessage({
        message: msg,
        type: validTypes.includes(type as any) ? (type as "success" | "warning" | "info" | "error") : "error"
      });
    }
    const staticRouter = routes;
    if (getEnv("MODE") !== "development") {
      const v = await getVersion();
      if (window.waitingUpdate === undefined) {
        window.waitingUpdate = false;
      }
      if (v.version !== getAppVersionNumber() && (v.updateReminder === void 0 || v.updateReminder)) {
        showUpdate();
      }
    }
    //const userStore = useUserStore();
    const authStore = useAuthStore();
    // token 为 HttpOnly 后 JS 读不到，登录态改读非敏感标记 cookie（与 token 同生命周期下发）
    const hasLogin = !!Cookies.get(LOGIN_FLAG_COOKIE);
    // NProgress 开始
    NProgress.start();
    // 动态设置标题
    if (!globalStore) {
      try {
        globalStore = useGlobalStore();
      } catch (e) {}
    }
    const title = globalStore ? globalStore.title : "";
    document.title = to.meta.title ? `${to.meta.title} - ${title}` : title;
    const adssoToken = Cookies.get("adssoToken");
    const needRefreshUserInfo = Cookies.get("refreshUserInfo");
    //如果cookies里有adssoToken就重新获取下用户信息，adssoToken的cookies信息是域单点登录接口写进去的
    //如果有refreshUserInfo也要重新获取，这个是模拟登录接口写的token
    if (adssoToken || needRefreshUserInfo) {
      Cookies.remove("adssoToken");
      Cookies.remove("refreshUserInfo");
      try {
        await refreshUserInfo();
        await initDynamicRouterByPlatform();
      } catch (e) {
        console.error(e);
        // initDynamicRouter 失败会清掉登录态标记，此时按未登录处理，避免异常抛出守卫导致导航悬死
        if (!Cookies.get(LOGIN_FLAG_COOKIE)) {
          return `${LOGIN_URL}?redirect=${to.path}&params=${JSON.stringify(to.query ? to.query : to.params)}`;
        }
      }
    }
    //adSSO 免密登录待补验动态码：域身份已验证但账号已绑定令牌且开启登录验证时，后端仅下发一次性凭证cookie（未签发登录态），
    //引导回登录页弹出动态码框补验（!hasLogin 防止已登录状态下与"已登录访问登录页跳回"分支形成死循环）
    if (!hasLogin && Cookies.get(ADSSO_TOTP_COOKIE) && to.path.toLocaleLowerCase() !== LOGIN_URL) {
      return LOGIN_URL;
    }
    //受限待办会话：todoLogin接口以60秒短cookie传递受限标记，落页后转sessionStorage保存（读即删，tab间隔离）
    if (Cookies.get(TODO_SESSION_KEY)) {
      Cookies.remove(TODO_SESSION_KEY);
      sessionStorage.setItem(TODO_SESSION_KEY, "1");
    }
    //受限待办会话仅放行待办办理页（PC业务表单页/移动端流程表单页，均为静态路由无布局数据依赖），其余页面一律拦截
    if (isTodoSession()) {
      if (TODO_ALLOWED_PATHS.includes(to.path)) {
        return true;
      }
      const { ElMessage } = await import("element-plus");
      ElMessage.warning("受限待办会话无权访问其他页面");
      return false;
    }
    // 判断是访问登陆页，已登录就在当前页面，未登录重置路由到登陆页
    if (to.path.toLocaleLowerCase() === LOGIN_URL) {
      if (hasLogin) {
        return from.fullPath;
      }
      resetRouter();
      return true;
    }
    // 判断访问页面是否在路由白名单地址(静态路由)中，如果存在直接放行
    if (isRouterWhiteList(to.path)) {
      if (hasLogin && !isDynamicInitDone() && getFlatRouterList(staticRouter).length >= router.getRoutes().length) {
        try {
          await initDynamicRouterByPlatform();
          return { ...to, replace: true };
        } catch (e) {
          console.error(e);
        }
      }
      return true;
    }
    // 判断是否已登录，未登录重定向到 login 页面
    if (!hasLogin) {
      //登录态标记不存在则受限待办会话已结束（过期或登出），清除本tab的受限标记
      sessionStorage.removeItem(TODO_SESSION_KEY);
      //待办链接免登：链接携带待办票据时整页跳后端换取受限会话（须先于域自动登录判断）
      if (to.query.todoToken) {
        const { todoToken, ...rest } = to.query;
        const qs = new URLSearchParams(Object.entries(rest).map(([k, v]) => [k, String(v)])).toString();
        todoSSO(String(todoToken), `/#${to.path}${qs ? `?${qs}` : ""}`);
        return false;
      }
      if (platform === "pc" && adAutoLogin) {
        //配置了域环境自动登录则跳转到单点登录地址
        adSSOLogin();
        return;
      }
      if (platform === "mobile" || from.path === "/") {
        return to.path === LOGIN_URL
          ? LOGIN_URL
          : `${LOGIN_URL}?redirect=${to.path}&params=${JSON.stringify(to.query ? to.query : to.params)}`;
      } else {
        mittBus.emit("tokenInvalid", to.path);
        return from;
      }
    }
    try {
      if (!useUserStore().getUserInfo() || !useUserStore().getUserInfo().userName) {
        await refreshUserInfo();
      }
      if (platform === "mobile") {
        // 移动端菜单为空同样视为初始化完成（由 resolveMobileLanding 决定落地），避免守卫反复拉取菜单
        if (!isDynamicInitDone()) {
          await initDynamicRouterByPlatform();
          return { ...to, replace: true };
        }
      } else {
        // 如果没有菜单列表，就重新请求菜单列表并添加动态路由
        if (!authStore.authMenuListGet.length) {
          await initDynamicRouter();
          // await loadDynamicComponent();
          const tabsStore = useTabsStore();
          const keepAliveStore = useKeepAliveStore();
          // 清空 tabs、keepAlive 数据
          await tabsStore.setTabs([]);
          await keepAliveStore.setKeepAliveName([]);
          return { ...to, replace: true };
        }
        if (!isDynamicInitDone() && getFlatRouterList(staticRouter).length >= router.getRoutes().length) {
          await initDynamicRouter();
          return { ...to, replace: true };
        }
      }
    } catch (e) {
      console.error(e);
      // 移动端菜单初始化失败会清除登录态标记，此时回登录页
      if (platform === "mobile" && !Cookies.get(LOGIN_FLAG_COOKIE)) {
        return `${LOGIN_URL}?redirect=${to.path}&params=${JSON.stringify(to.query ? to.query : to.params)}`;
      }
    }
    // 移动端落地：根路径/无权限页在已有页签时进入首个页签
    if (platform === "mobile") {
      const landing = resolveMobileLanding(to.path);
      if (landing && landing !== to.path) return { path: landing, replace: true };
    }
    // 正常访问页面
    return true;
  });

  router.onError(error => {
    NProgress.done();
    console.warn("路由错误", error.message);
  });

  router.afterEach(() => {
    NProgress.done();
  });

  if (platform === "pc") {
    mittBus.on("updateVersion", async () => {
      const v = await getVersion();
      if (v.updateReminder === void 0 || v.updateReminder) {
        showUpdate();
      }
    });
  }

  return router;
}

// 当前应用路由实例：不能在模块求值期创建（env 尚未注入），由 install 按平台经 ensureDefaultRouter / ensureMobileRouter 创建并绑定；
// 包内统一 `import { router }` 引用 live binding（等价于原先的默认导入），必须保证首次导航前已绑定
export let router = null as unknown as Router;

export const ensureDefaultRouter = (extraRoutes: RouteRecordRaw[] = []) => {
  router ??= createAppRouter([...staticPCRouter, ...extraRoutes], "pc");
  return router;
};

export const ensureMobileRouter = () => {
  router ??= createAppRouter([...staticMobileRouter], "mobile");
  return router;
};

const refreshUserInfo = async () => {
  const userStore = useUserStore();
  const { data } = await userApi().getUserInfo();
  userStore.setUserInfo(data);
};

/**
 * @description 重置路由
 * */
export const resetRouter = () => {
  const authStore = useAuthStore();
  authStore.flatMenuListGet.forEach(route => {
    const { name } = route;
    if (name && router.hasRoute(name)) router.removeRoute(name);
  });
  authStore.clear();
  resetDynamicInitDone();
};

const showUpdate = async () => {
  if (!window.waitingUpdate) {
    window.waitingUpdate = true;
    if (isMobileBrowser()) {
      Message.confirm(
        "检测到有新版本，请立即刷新页面以便更新，否则系统功能使用会有异常，刷新前注意先保存页面数据，点击确定立即刷新页面",
        "提示"
      )
        .then(() => window.location.reload())
        .catch(() => (window.waitingUpdate = false));
    } else {
      const { ElMessageBox } = await import("element-plus");
      ElMessageBox({
        closeOnClickModal: false,
        closeOnPressEscape: false,
        title: "提示",
        message:
          "检测到有新版本，请立即刷新页面以便更新，否则系统功能使用会有异常，刷新前注意先保存页面数据，若刷新后仍旧提示更新请同时按Ctrl及F5强制浏览器刷新页面或者在浏览器设置中清除缓存",
        showCancelButton: true,
        confirmButtonText: "刷新",
        cancelButtonText: "取消",
        buttonSize: "default"
      })
        .then(() => {
          window.location.reload();
        })
        .catch(() => (window.waitingUpdate = false));
    }
  }
};
