<template>
  <router-view />
</template>

<script lang="ts" setup>
import { getEnv } from "@/config/env";
import { onMounted, onUnmounted, watch } from "vue";
import { useRouter } from "vue-router";
import watermark from "@/utils/watermark";
import mittBus from "@/utils/mittBus";
import { checkStatus } from "@/api/helper/checkStatus";
import { authApi } from "@/api/modules/platform/auth";
import { showNotify } from "vant";
import { useGlobalStore } from "@/stores/modules/global.ts";
import { useUserStore } from "@/stores/modules/user";
import { useSystemTitle } from "@/hooks/useSystemTitle";

const router = useRouter();
let heartbeatTimer: ReturnType<typeof setTimeout> | null = null;
const heartbeat = () => {
  authApi()
    .heartbeat()
    .catch(() => {});
  heartbeatTimer = setTimeout(() => {
    heartbeat();
  }, 1000 * 60);
};
const globalStore = useGlobalStore();
const userStore = useUserStore();
const { loadSystemTitle } = useSystemTitle();
// 正式（含 preview）环境水印文案：环境 + 当前登录人，用于泄露截图溯源
const prodWatermarkText = () => {
  const { userName } = userStore.userInfo ?? { userName: "" };
  const title = globalStore.title ?? "";
  return userName ? `${userName}|${title}` : title;
};
onMounted(() => {
  watermark.setInvisible(prodWatermarkText());
  //getEnv("MODE")这个值打包时vite会替换，值源自根目录下package.json中的scripts里定义的命令中传的mode参数的值
  if (getEnv("MODE") === "development") {
    watermark.set("开发环境");
  } else if (getEnv("MODE") === "test") {
    watermark.set("测试环境");
  } else if (!getEnv("MODE")) {
    watermark.set("未指定环境类型");
  }
  // 登录信息异步就绪后，补充水印中的用户标识
  watch(
    () => userStore.userInfo.userName,
    () => {
      if (getEnv("MODE") && !["development", "test"].includes(getEnv<string>("MODE") ?? ""))
        watermark.setInvisible(prodWatermarkText());
    }
  );
  window.onresize = () => {
    watermark.refresh();
  };
  loadSystemTitle(getEnv("VITE_COMPID"));
  heartbeat();
});
onUnmounted(() => {
  if (heartbeatTimer) {
    clearTimeout(heartbeatTimer);
    heartbeatTimer = null;
  }
});
//监听token失效事件
mittBus.on("apiResultError", data => {
  showNotify({
    type: "danger",
    message: (data.title ? data.title + "：" : "") + data.msg
  });
});
//监听接口请求报错事件
mittBus.on("apiUnknownError", async error => {
  const { response } = error;
  // 请求超时 && 网络错误单独判断，没有 response
  if (error.message.indexOf("timeout") !== -1)
    showNotify({
      type: "danger",
      message: "请求超时！请您稍后重试"
    });
  if (error.message.indexOf("Network Error") !== -1)
    showNotify({
      type: "danger",
      message: "网络错误！请您稍后重试"
    });
  // 根据服务器响应的错误状态码，做不同的处理
  if (response) checkStatus(response.status);
  // 服务器结果都没有返回(可能服务器错误可能客户端断网)，断网处理:可以跳转到断网页面
  if (!window.navigator.onLine) await router.replace("/500");
});
</script>
