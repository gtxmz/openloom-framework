import { isMobileBrowser } from "@/utils/browser.ts";
import { showConfirmDialog, showNotify } from "vant";
import type { NotifyType } from "vant/lib/notify/types";

/** 缓存 element-plus 动态导入结果，避免重复加载 */
let elementPlusPromise: Promise<typeof import("element-plus")> | null = null;
const getElementPlus = () => {
  elementPlusPromise ??= import("element-plus");
  return elementPlusPromise;
};

/** Element Plus 消息类型 → vant Notify 类型映射 */
const vantNotifyTypeMap: Record<string, NotifyType> = {
  primary: "primary",
  success: "success",
  warning: "warning",
  info: "primary",
  error: "danger"
};

/**
 * @description 轻提示（移动端用 vant，PC 端用 Element Plus）
 */
const showMessage = async (type: "success" | "warning" | "info" | "error", msg: string) => {
  if (isMobileBrowser()) {
    showNotify({ type: vantNotifyTypeMap[type], message: msg });
  } else {
    const { ElMessage } = await getElementPlus();
    ElMessage({ type, message: msg });
  }
};

export const Message = {
  error: (msg: string) => showMessage("error", msg),
  success: (msg: string) => showMessage("success", msg),
  warning: (msg: string) => showMessage("warning", msg),
  info: (msg: string) => showMessage("info", msg),
  notify: async (type: "primary" | "success" | "warning" | "error", message: string, title?: string, duration?: number) => {
    if (isMobileBrowser()) {
      showNotify({
        type: vantNotifyTypeMap[type],
        message: title ? `${title}：${message}` : message,
        duration
      });
    } else {
      const { ElNotification } = await getElementPlus();
      ElNotification({
        type,
        message,
        title,
        duration,
        customClass: "changeTitleColor" // 引用这个自定义class后标题的颜色会自动根据type而改变，详见src/styles/common.scss
      });
    }
  },
  confirm: async (msg: string, title?: string, options?: any) => {
    if (isMobileBrowser()) {
      return showConfirmDialog({
        title: title ?? "提示",
        message: msg,
        ...options
      });
    }
    const { ElMessageBox } = await getElementPlus();
    return ElMessageBox.confirm(msg, title, {
      confirmButtonText: "确定",
      cancelButtonText: "取消",
      type: "warning",
      draggable: true,
      ...options
    });
  }
};
