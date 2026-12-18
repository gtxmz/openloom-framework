import { getEnv } from "@/config/env";

/** 受限待办会话标记（sessionStorage，按 tab 隔离）：免登落页时由路由守卫写入，登录态失效时清除 */
export const TODO_SESSION_KEY = "todoSession";

/** 当前页是否处于受限待办会话（从 OA 待办免登进入，仅能在待办办理页内活动） */
export const isTodoSession = (): boolean => sessionStorage.getItem(TODO_SESSION_KEY) === "1";

/** 受限会话失效提示已展示（过期瞬间多个接口并发失败，只提示一次） */
let todoExpiredNotified = false;

/**
 * 受限待办会话失效提示：受限会话没有账号密码可重新登录，
 * 给出返回 OA 重新打开待办的指引；按页面栈选组件库（移动端办理页在 Vant 外壳内）
 */
export const notifyTodoSessionExpired = (): void => {
  if (todoExpiredNotified) return;
  todoExpiredNotified = true;
  const message = "当前待办链接的登录会话已过期。请返回原入口重新点击待办链接进入办理页。";
  if (window.location.hash.includes("/mobileFlowForm")) {
    import("vant").then(({ showDialog }) => showDialog({ title: "待办会话已过期", message, confirmButtonText: "知道了" }));
  } else {
    import("element-plus").then(({ ElMessageBox }) =>
      ElMessageBox.alert(message, "待办会话已过期", { confirmButtonText: "知道了", type: "warning" })
    );
  }
};

/**
 * 受限待办免登：整页跳转后端 /auth/todoLogin，后端用链接携带的待办票据换取受限会话（仅可访问待办办理页）后重定向回目标地址
 *
 * @param todoToken 待办票据（后端生成，HMAC签名，长效可重复使用）
 * @param to 去掉待办票据参数后的目标地址（hash形式，如 /#/bizForm?instanceId=1）
 * */
export const todoSSO = (todoToken: string, to: string) => {
  const apiUrl = getEnv("VITE_API_URL") ?? "";
  const base = apiUrl.endsWith("/") ? apiUrl.slice(0, -1) : apiUrl;
  window.location.href = `${base}/auth/todoLogin?todoToken=${encodeURIComponent(todoToken)}&redirect=${encodeURIComponent(to)}`;
};
