import { isMobileBrowser } from "@/utils/browser.ts";
import { showNotify } from "vant";

/**
 * @description 统一的错误提示（按设备类型选择提示方式）
 */
const showError = async (message: string) => {
  if (isMobileBrowser()) {
    showNotify({ type: "danger", message });
  } else {
    const { ElNotification } = await import("element-plus");
    ElNotification.error(message);
  }
};

/**
 * @description: 校验网络请求状态码
 * @param {Number} status
 * @return void
 */
export const checkStatus = async (status: number) => {
  const statusMessageMap: Record<number, string> = {
    400: "请求失败！请您稍后重试",
    401: "登录失效！请您重新登录",
    403: "当前账号无权限访问！",
    404: "你所访问的资源不存在！",
    405: "请求方式错误！请您稍后重试",
    408: "请求超时！请您稍后重试",
    500: "服务异常！",
    502: "网关错误！",
    503: "服务不可用！",
    504: "网关超时！"
  };
  await showError(statusMessageMap[status] ?? "请求失败！");
};
