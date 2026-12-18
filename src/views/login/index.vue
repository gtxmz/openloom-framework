<template>
  <div class="login-container flx-center">
    <div class="login-box">
      <SwitchDark class="dark" />
      <div class="login-left">
        <img class="login-left-img" :src="brandLoginImage" alt="login" />
      </div>
      <div class="login-form">
        <div class="login-logo">
          <img class="login-icon" :src="brandLogo" alt="" />
          <div class="logo-info">
            <h2 class="logo-text">{{ title }}</h2>
            <p v-if="companyName" class="logo-company">{{ companyName }}</p>
          </div>
        </div>
        <LoginForm @onLogin="onLogin()" />
      </div>
    </div>
    <!-- adSSO 免密登录补验动态码框：域身份已验证但账号已绑定令牌且开启登录验证时弹出，输入后完成正式登录 -->
    <TotpDialog ref="adssoTotpDialogRef" v-model="adssoTotpVisible" :submitting="adssoTotpSubmitting" @submit="onAdssoTotpSubmit" />
  </div>
</template>

<script setup lang="ts">
import { getEnv } from "@/config/env";
import LoginForm from "@/components/Login/loginForm.vue";
import SwitchDark from "@/components/SwitchDark/index.vue";
import { useGlobalStore } from "@/stores/modules/global";
import { computed, onMounted, ref } from "vue";
import { HOME_URL, ADSSO_TOTP_COOKIE } from "@/config";
import { useRoute, useRouter } from "vue-router";
import { ElMessage, ElNotification } from "element-plus";
import { getTimeState } from "@/utils";
import { initDynamicRouter } from "@/routers/modules/dynamicRouter";
import { resetRouter } from "@/routers";
import { useTabsStore } from "@/stores/modules/tabs";
import { useKeepAliveStore } from "@/stores/modules/keepAlive";
import defaultLogo from "@/assets/images/logo.svg";
import defaultLoginImage from "@/assets/images/login_left.png";
import { getBrandLogo, getBrandLoginImage } from "@/config/brand";
import { authApi } from "@/api/modules/platform/auth";
import { ResultEnum } from "@/enums/httpEnum";
import Cookies from "js-cookie";
import TotpDialog from "@/components/Totp/TotpDialog.vue";

const route = useRoute();
const router = useRouter();
const tabsStore = useTabsStore();
const keepAliveStore = useKeepAliveStore();
const globalStore = useGlobalStore();
const brandLogo = getBrandLogo() || defaultLogo;
const brandLoginImage = getBrandLoginImage() || defaultLoginImage;
const companyName = computed(() => globalStore.companyName);
const title = computed(() => {
  if (getEnv("MODE") === "development") {
    return globalStore.title + "(开发环境)";
  } else if (getEnv("MODE") === "test") {
    return globalStore.title + "(测试环境)";
  } else {
    return globalStore.title;
  }
});
const onLogin = async () => {
  // 登录成功统一清理 adSSO 待补验凭证 cookie（密码登录成功等旁路亦兜底清理）
  Cookies.remove(ADSSO_TOTP_COOKIE);
  resetRouter();
  //添加动态路由
  await initDynamicRouter();
  //清空 tabs、keepAlive 数据
  await tabsStore.setTabs([]);
  await keepAliveStore.setKeepAliveName([]);
  if (route.query?.redirect) {
    await router.push({
      path: route.query?.redirect as string,
      query: Object.keys(route.query?.params as object).length > 0 ? JSON.parse(route.query?.params as string) : "",
      replace: true
    });
  } else {
    await router.push(HOME_URL);
  }
  /*ElNotification({
    title: getTimeState(),
    message: "欢迎登录",
    type: "success",
    duration: 3000
  });*/
};
// adSSO 免密登录补验动态码：域身份已验证但账号已绑定令牌且开启登录验证时，后端仅下发一次性待验证凭证 cookie，
// 登录页读出后弹框采集动态码，由 /auth/adssoTotpVerify 校验通过后完成正式登录（token 走后端 HttpOnly cookie 下发）
const adssoTotpVisible = ref(false);
const adssoTotpSubmitting = ref(false);
const adssoTotpToken = ref("");
const adssoTotpDialogRef = ref<InstanceType<typeof TotpDialog>>();
const onAdssoTotpSubmit = async (totpCode: string) => {
  adssoTotpSubmitting.value = true;
  try {
    await authApi().adssoTotpVerify({ token: adssoTotpToken.value, totpCode });
    adssoTotpVisible.value = false;
    await onLogin();
  } catch (e: any) {
    if (e?.code === ResultEnum.ADSSO_TOTP_TOKEN_INVALID) {
      // 605=待验证凭证已过期/失效：关闭弹框、清理凭证 cookie，需重新发起免密登录
      adssoTotpVisible.value = false;
      Cookies.remove(ADSSO_TOTP_COOKIE);
      ElMessage.warning(e?.msg || "免密登录凭证已过期，请重新登录");
    } else {
      // 604=动态码校验失败：框内回显并清空输入，凭证保留可重输
      adssoTotpDialogRef.value?.showError(e?.msg || "动态码错误，请重新输入");
    }
  } finally {
    adssoTotpSubmitting.value = false;
  }
};
onMounted(() => {
  document.title = title.value;
  // 后端已下发待补验凭证 cookie：弹出动态码框（凭证未过期前刷新登录页可复现）
  const token = Cookies.get(ADSSO_TOTP_COOKIE);
  if (token) {
    adssoTotpToken.value = token;
    adssoTotpVisible.value = true;
  }
});
</script>

<style scoped lang="scss">
@use "./index.scss";
</style>
