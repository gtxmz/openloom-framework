<!-- 💥 这里是一次性加载 LayoutComponents -->
<template>
  <!--<el-watermark id="watermark" :font="font" :content="['Openloom', 'Happy Working']">-->
  <component :is="LayoutComponents[layout]" class="table-height" />
  <ThemeDrawer />
  <ForceChangePwdDialog ref="forceChangePwdRef" />
  <!--</el-watermark>-->
  <el-dialog
    v-model="showLoginDialog"
    title="登录已过期，请重新登录"
    destroy-on-close
    draggable
    :close-on-click-modal="false"
    width="500px"
  >
    <LoginForm @onLogin="onLogin()" class="login-form-dialog" />
  </el-dialog>
</template>

<script setup lang="tsx">
import { computed, onMounted, reactive, watch, type Component, ref } from "vue";
import { LayoutType } from "@/stores/interface";
import { useGlobalStore } from "@/stores/modules/global";
import ThemeDrawer from "./components/ThemeDrawer/index.vue";
import LayoutVertical from "./LayoutVertical/index.vue";
import LayoutColumns from "./LayoutColumns/index.vue";
import mittBus from "@/utils/mittBus";
import { resetRouter } from "@/routers";
import LoginForm from "@/components/Login/loginForm.vue";
import { initDynamicRouter } from "@/routers/modules/dynamicRouter";
import { ElMessageBox, ElNotification } from "element-plus";
import { getTimeState } from "@/utils";
import { useNoticeStore } from "@/stores/modules/notice";
import { useUserStore } from "@/stores/modules/user";
import { userApi } from "@/api/modules/platform/user";
import ForceChangePwdDialog from "./components/ForceChangePwdDialog.vue";

const LayoutComponents: Record<LayoutType, Component> = {
  vertical: LayoutVertical,
  columns: LayoutColumns
};

const globalStore = useGlobalStore();
const noticeStore = useNoticeStore();
const userStore = useUserStore();
const isDark = computed(() => globalStore.isDark);
const layout = computed(() => globalStore.layout);
const showLoginDialog = ref(false);
const forceChangePwdRef = ref<InstanceType<typeof ForceChangePwdDialog>>();
const font = reactive({ color: "rgba(0, 0, 0, .15)" });
watch(isDark, () => (font.color = isDark.value ? "rgba(255, 255, 255, .15)" : "rgba(0, 0, 0, .15)"), {
  immediate: true
});

// 强制修改密码判定（登录进入/刷新页面入口）：store 带标志时向后端确认（多端已在别处改密时以服务端为准），命中则弹框
const checkMustChangePwd = async () => {
  if (!userStore.userInfo.mustChangePwd) return;
  try {
    const { data } = await userApi().getUserInfo();
    userStore.setUserInfo(data);
    if (data.mustChangePwd) forceChangePwdRef.value?.open();
  } catch (e) {
    console.error(e);
  }
};
onMounted(checkMustChangePwd);
const onLogin = () => {
  showLoginDialog.value = false;
  // 重新登录后恢复通知轮询（tokenInvalid 时已停止）
  noticeStore.startPolling();
  resetRouter();
  //添加动态路由
  initDynamicRouter();
  /*ElNotification({
    title: getTimeState(),
    message: "欢迎登录",
    type: "success",
    duration: 3000
  });*/
  ElMessageBox({
    title: "提示",
    type: "warning",
    confirmButtonText: "刷新",
    cancelButtonText: "取消",
    customStyle: {
      "max-width": "400px"
    },
    message: () => {
      return (
        <div>
          <span>检测到已重新登录，是否需要刷新本页面？</span>
          <el-alert
            title="刷新操作会导致页面中未保存的数据丢失"
            type="warning"
            closable={false}
            style={{ "word-break": "break-all", "margin-top": "5px" }}
          />
        </div>
      );
    }
  })
    .then(() => mittBus.emit("refreshCurrentPage"))
    .catch(() => {});
};
mittBus.on("tokenInvalid", (_: string | undefined) => {
  // token 失效时停止通知轮询，避免失效期间持续请求
  noticeStore.stopPolling();
  showLoginDialog.value = true;
});

// 管理端发布/删除通知后立即刷新未读数（轮询本身由 Message 组件挂载时启动，此处只做事件联动）
mittBus.on("noticeChange", () => {
  noticeStore.fetchUnreadCount();
});

// 接口被606拦截时的兜底入口（axios 响应拦截器静默触发）：弹出强制修改密码框
mittBus.on("mustChangePwd", () => {
  forceChangePwdRef.value?.open();
});
</script>

<style scoped lang="scss">
.layout {
  min-width: 600px;
}
.login-form-dialog {
  margin: 20px !important;
}
</style>
