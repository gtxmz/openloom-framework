<template>
  <el-config-provider :button="buttonConfig" :locale="lang" :size="assemblySize">
    <router-view />
  </el-config-provider>
</template>

<script lang="ts" setup>
// 全局样式已上移至包入口 index.ts（保证 EP 基础样式先于组件样式合并进 index.css）
import { getEnv } from "@/config/env";
import { computed, onMounted, onUnmounted, reactive, ref, watch } from "vue";
import { useTheme } from "@/hooks/useTheme";
import { ElConfigProvider, ElNotification } from "element-plus";
import { useGlobalStore } from "@/stores/modules/global";
import zhCn from "element-plus/es/locale/lang/zh-cn";
import watermark from "@/utils/watermark";
import mittBus from "@/utils/mittBus";
import { checkStatus } from "@/api/helper/checkStatus";
import { router } from "@/routers";
import { authApi } from "@/api/modules/platform/auth";
import { useUserStore } from "@/stores/modules/user";
import { useSystemTitle } from "@/hooks/useSystemTitle";

const globalStore = useGlobalStore();
const userStore = useUserStore();
const { loadSystemTitle } = useSystemTitle();
// 正式（含 preview）环境水印文案：环境 + 当前登录人，用于泄露截图溯源
const prodWatermarkText = () => {
  const { userName } = userStore.userInfo ?? { userName: "" };
  const title = globalStore.title ?? "";
  return userName ? `${userName}|${title}` : title;
};
const lang = ref(zhCn);
// init theme
const { initTheme } = useTheme();
initTheme();
let heartbeatTimer: ReturnType<typeof setTimeout> | null = null;
const heartbeat = () => {
  authApi()
    .heartbeat()
    .catch(() => {});
  heartbeatTimer = setTimeout(() => {
    heartbeat();
  }, 1000 * 60);
};
onMounted(() => {
  watermark.setInvisible(prodWatermarkText());
  //getEnv("MODE")这个值打包时vite会替换，值源自根目录下package.json中的scripts里定义的命令中传的mode参数的值
  if (getEnv("MODE") === "development") {
    watermark.setInvisible(prodWatermarkText());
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

// element assemblySize
const assemblySize = computed(() => globalStore.assemblySize);
const tableHeight = computed<string>(() => {
  switch (globalStore.assemblySize) {
    case "default":
      return "35px";
    case "small":
      return "30px";
    case "large":
      return "40px";
    default:
      return "35px";
  }
});
const treeFilterLineHeight = computed(() => {
  switch (globalStore.assemblySize) {
    case "default":
      return "30px";
    case "small":
      return "25px";
    case "large":
      return "35px";
    default:
      return "30px";
  }
});
//元素间距
const elementSpacing = computed(() => {
  switch (globalStore.assemblySize) {
    case "default":
      return "5px";
    case "small":
      return "3px";
    case "large":
      return "10px";
    default:
      return "5px";
  }
});
const layoutHeaderHeight = computed(() => {
  switch (globalStore.assemblySize) {
    case "default":
      return "45px";
    case "small":
      return "40px";
    case "large":
      return "55px";
    default:
      return "45px";
  }
});
const menuItemHeight = computed(() => {
  switch (globalStore.assemblySize) {
    case "default":
      return "45px";
    case "small":
      return "40px";
    case "large":
      return "50px";
    default:
      return "45px";
  }
});
const setHeight = () => {
  document.documentElement.style.setProperty("--table-height", tableHeight.value);
  document.documentElement.style.setProperty("--tree-filter-line-height", treeFilterLineHeight.value);
  document.documentElement.style.setProperty("--element-spacing", elementSpacing.value);
  document.documentElement.style.setProperty("--layout-header-height", layoutHeaderHeight.value);
  document.documentElement.style.setProperty("--menu-item-height", menuItemHeight.value);
};
watch(
  () => [tableHeight.value, treeFilterLineHeight.value, elementSpacing.value, layoutHeaderHeight.value, menuItemHeight.value],
  () => setHeight()
);
// element button config
const buttonConfig = reactive({ autoInsertSpace: false });
setHeight();
//监听token失效事件
mittBus.on("apiResultError", data => {
  ElNotification({
    title: data.title ? data.title : "错误",
    message: "<strong>" + data.msg + "</strong>",
    type: "error",
    dangerouslyUseHTMLString: true,
    customClass: "changeTitleColor" //引用这个自定义class后标题的颜色会自动根据type而改变，详见src/styles/common.scss
  });
});
//监听接口请求报错事件
mittBus.on("apiUnknownError", async error => {
  const { response } = error;
  // 请求超时 && 网络错误单独判断，没有 response
  if (error.message.indexOf("timeout") !== -1)
    ElNotification({
      title: "错误",
      message: "请求超时！请您稍后重试",
      type: "error"
    });
  if (error.message.indexOf("Network Error") !== -1)
    ElNotification({
      title: "错误",
      message: "网络错误！请您稍后重试",
      type: "error"
    });
  // 根据服务器响应的错误状态码，做不同的处理
  if (response) checkStatus(response.status);
  // 服务器结果都没有返回(可能服务器错误可能客户端断网)，断网处理:可以跳转到断网页面
  if (!window.navigator.onLine) await router.replace("/500");
});
</script>
