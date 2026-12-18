<template>
  <div class="glass-login">
    <!-- 浮动光球背景 -->
    <div class="orbs" aria-hidden="true">
      <span class="orb orb-1" />
      <span class="orb orb-2" />
      <span class="orb orb-3" />
    </div>
    <!-- 颗粒噪点 -->
    <div class="grain" aria-hidden="true" />

    <!-- 全屏 Loading -->
    <div v-if="pageLoading" class="loading-overlay">
      <div class="loading-spinner">
        <div class="spinner-ring" />
        <span class="loading-text">正在加载…</span>
      </div>
    </div>

    <!-- 不允许密码登录提示 -->
    <div v-else-if="!allowPwdLogin" class="not-allowed">
      <div class="not-allowed-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="44" height="44">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M18.364 18.364A9 9 0 0 0 5.636 5.636m12.728 12.728A9 9 0 0 1 5.636 5.636m12.728 12.728L5.636 5.636"
          />
        </svg>
      </div>
      <p class="not-allowed-title">暂不支持该登录方式</p>
      <p class="not-allowed-desc">当前系统未开启账号密码登录<br />请联系管理员获取帮助</p>
    </div>

    <!-- 登录表单玻璃卡片 -->
    <div v-else class="login-card">
      <!-- Logo + 标题 -->
      <div class="card-header reveal" style="--i: 0">
        <div class="logo-wrap">
          <img class="card-logo" :src="brandLogo" alt="logo" />
        </div>
        <h1 class="card-title">{{ displayTitle }}</h1>
        <p v-if="companyName" class="card-company">{{ companyName }}</p>
        <p class="card-subtitle">欢迎登录</p>
      </div>

      <!-- 账号 -->
      <div class="input-group reveal" style="--i: 1; margin-bottom: 18px">
        <div class="input-field" :class="{ error: accountError }">
          <svg class="field-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
            <path
              d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          <input
            v-model="account"
            class="native-input"
            type="text"
            placeholder="请输入账号"
            autocomplete="username"
            @input="accountError = ''"
            @keyup.enter="($refs.pwdField as any)?.focus()"
          />
        </div>
        <div class="field-error" :class="{ visible: accountError }">{{ accountError }}</div>
      </div>

      <!-- 密码 -->
      <div class="input-group reveal" style="--i: 2">
        <div class="input-field" :class="{ error: passwordError }">
          <svg class="field-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" stroke-linecap="round" />
          </svg>
          <input
            ref="pwdField"
            v-model="password"
            class="native-input"
            type="password"
            placeholder="请输入密码"
            autocomplete="current-password"
            @input="passwordError = ''"
            @keyup.enter="handleLogin"
          />
        </div>
        <div class="field-error" :class="{ visible: passwordError }">{{ passwordError }}</div>
      </div>

      <!-- 登录按钮 -->
      <button
        type="button"
        class="login-btn reveal"
        :class="{ 'is-loading': loginLoading }"
        :style="{ '--i': 3 }"
        :disabled="loginLoading"
        @click="handleLogin"
      >
        <span v-if="!loginLoading" class="btn-text">登 录</span>
        <span v-else class="btn-loading">
          <span class="btn-spinner" />
          登录中…
        </span>
      </button>
    </div>

    <!-- 行为验证码：登录风控命中（601）时弹出，校验通过后携一次性凭证重登 -->
    <SliderCaptcha v-model="captchaVisible" @success="onCaptchaSuccess" @close="onCaptchaClose" />
    <!-- 登录令牌动态码：超管已绑定令牌（603）时弹出，输入后携码重登 -->
    <TotpDialog ref="totpDialogRef" v-model="totpVisible" :submitting="loginLoading" @submit="onTotpSubmit" @close="onTotpClose" />
  </div>
</template>

<script lang="ts" setup>
import { getEnv } from "@/config/env";
import { FALLBACK_TITLE } from "@/config";
import { ref, computed, onMounted } from "vue";
import { useRouter, useRoute } from "vue-router";
import { showToast } from "vant";
import { authApi } from "@/api/modules/platform/auth";
import { userApi } from "@/api/modules/platform/user";
import { useUserStore } from "@/stores/modules/user";
import { useGlobalStore } from "@/stores/modules/global";
import { rsaEncrypt } from "@/utils/encrypt";
import defaultLogo from "@/assets/images/logo.svg";
import { getBrandLogo } from "@/config/brand";
import { ResultEnum } from "@/enums/httpEnum";
import SliderCaptcha from "@/components/Captcha/SliderCaptcha.vue";
import TotpDialog from "@/components/Totp/TotpDialog.vue";
import { useSystemTitle } from "@/hooks/useSystemTitle";

const router = useRouter();
const route = useRoute();
const userStore = useUserStore();
const globalStore = useGlobalStore();
const brandLogo = getBrandLogo() || defaultLogo;
const { loadSystemTitle } = useSystemTitle();

const pageLoading = ref(true);
const allowPwdLogin = ref(false);
const loginLoading = ref(false);
const captchaVisible = ref(false);
const totpVisible = ref(false);
const totpDialogRef = ref<InstanceType<typeof TotpDialog>>();
// 用户已输入的动态码：风控二次弹滑块后重登时需携带（601与603可能交替出现）
let pendingTotpCode = "";
const account = ref("");
const password = ref("");
const accountError = ref("");
const passwordError = ref("");
const companyName = computed(() => globalStore.companyName);

const devMode = getEnv("MODE") === "development";
// 租户ID从登录页 URL 参数 compId 读取；未指定时由后端按默认租户登录
const compId = (route.query.compId as string) || "";

const displayTitle = computed(() => {
  let t = globalStore.title || FALLBACK_TITLE;
  if (devMode) t += "(开发环境)";
  else if (getEnv("MODE") === "test") t += "(测试环境)";
  return t;
});

// 页面初始化
onMounted(async () => {
  try {
    const allowRes = await authApi().getAllowMobilePwdLogin();
    allowPwdLogin.value = allowRes.data;
    // 按 URL 指定的租户（未指定则按默认租户）刷新标题中的公司/租户名称
    loadSystemTitle(compId || undefined);
  } catch {
    allowPwdLogin.value = false;
  } finally {
    pageLoading.value = false;
  }
  if (devMode) {
    account.value = "admin";
    password.value = "12";
  }
});

// 登录
const handleLogin = async () => {
  if (loginLoading.value) return;
  accountError.value = "";
  passwordError.value = "";
  let hasError = false;
  if (!account.value.trim()) {
    accountError.value = "请输入账号";
    hasError = true;
  }
  if (!password.value) {
    passwordError.value = "请输入密码";
    hasError = true;
  }
  if (hasError) return;
  submitLogin();
};

// 执行登录请求（captchaToken 为行为验证码通过后的一次性凭证，风控命中时必带；totpCode 为登录令牌动态码，超管已绑定时必带）
const submitLogin = async (opts: { captchaToken?: string; totpCode?: string } = {}) => {
  loginLoading.value = true;
  try {
    const randomKeyRes = await authApi().getRandomKey();
    const randomKey = randomKeyRes.data;

    await authApi().login({
      compId: compId || undefined,
      account: rsaEncrypt(account.value.trim()),
      password: rsaEncrypt(password.value + randomKey),
      mobile: true,
      captchaToken: opts.captchaToken,
      totpCode: opts.totpCode
    });

    const userInfoRes = await userApi().getUserInfo();
    userStore.setUserInfo(userInfoRes.data);

    showToast({ message: "登录成功", type: "success" });

    // 菜单与动态路由由守卫按移动端平台菜单初始化，根路径会落地到首个页签
    const redirect = (route.query.redirect as string) || "/";
    router.replace(redirect);
  } catch (e: any) {
    // 601=需要行为验证码：属"必须处理的成功旁支"而非失败分支，弹出滑块，校验通过后携token重登
    if (e?.code === ResultEnum.CAPTCHA) {
      totpVisible.value = false;
      captchaVisible.value = true;
    }
    // 603=超管已绑定登录令牌：弹出动态码输入框，输入后携码重登
    else if (e?.code === ResultEnum.NEED_TOTP) {
      totpVisible.value = true;
    }
    // 604=动态码校验失败：框内展示失败提示并清空输入，可重输
    else if (e?.code === ResultEnum.TOTP_FAIL) {
      totpDialogRef.value?.showError(e?.msg || "动态码错误，请重新输入");
    }
    // 其余错误已由 axios 拦截器统一处理
  } finally {
    loginLoading.value = false;
  }
};

// 行为验证码校验通过：关闭弹窗并携带一次性凭证（及已输入的动态码）重新登录
const onCaptchaSuccess = (token: string) => {
  captchaVisible.value = false;
  submitLogin({ captchaToken: token, totpCode: pendingTotpCode || undefined });
};

// 行为验证码取消：中止本次登录，清空暂存的动态码
const onCaptchaClose = () => {
  pendingTotpCode = "";
};

// 动态码提交：暂存当前输入值（供风控二次弹滑块后重登携带），携码重新登录
const onTotpSubmit = (totpCode: string) => {
  pendingTotpCode = totpCode;
  submitLogin({ totpCode });
};

// 动态码输入框取消：中止本次登录，清空暂存动态码
const onTotpClose = () => {
  pendingTotpCode = "";
};
</script>

<style lang="scss" scoped>
/* ─── 设计令牌 ─── */
.glass-login {
  --ink: #1e293b;
  --ink-soft: #64748b;
  --ink-faint: #94a3b8;
  --accent: #6366f1;
  --accent-soft: #a78bfa;

  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  height: 100vh;
  padding: 28px 22px;
  overflow: hidden;
  box-sizing: border-box;
  font-family: "PingFang SC", "Helvetica Neue", Arial, sans-serif;
  background: linear-gradient(160deg, #e8ecf4 0%, #f0f2f8 40%, #e8ecf4 100%);
}

/* ─── 浮动光球 ─── */
.orbs {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}

.orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(50px);
  will-change: transform;
}

.orb-1 {
  width: 280px;
  height: 280px;
  top: -60px;
  left: -50px;
  background: #a78bfa;
  opacity: 0.35;
  animation: float-1 14s ease-in-out infinite;
}

.orb-2 {
  width: 240px;
  height: 240px;
  top: 8%;
  right: -60px;
  background: #60a5fa;
  opacity: 0.35;
  animation: float-2 16s ease-in-out infinite;
}

.orb-3 {
  width: 260px;
  height: 260px;
  bottom: -70px;
  left: 18%;
  background: #a5b4fc;
  opacity: 0.3;
  animation: float-3 13s ease-in-out infinite;
}

@keyframes float-1 {
  0%,
  100% {
    transform: translate3d(0, 0, 0) scale(1);
  }
  50% {
    transform: translate3d(60px, 50px, 0) scale(1.12);
  }
}

@keyframes float-2 {
  0%,
  100% {
    transform: translate3d(0, 0, 0) scale(1);
  }
  50% {
    transform: translate3d(-60px, 60px, 0) scale(1.1);
  }
}

@keyframes float-3 {
  0%,
  100% {
    transform: translate3d(0, 0, 0) scale(1);
  }
  50% {
    transform: translate3d(40px, -60px, 0) scale(0.92);
  }
}

/* ─── 噪点纹理 ─── */
.grain {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  opacity: 0.05;
  mix-blend-mode: overlay;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}

/* ─── 入场动画 ─── */
@keyframes cardSlide {
  from {
    transform: translateY(40px);
  }
  to {
    transform: translateY(0);
  }
}

@keyframes itemReveal {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.reveal {
  opacity: 0;
  animation: itemReveal 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards;
  animation-delay: calc(0.22s + var(--i, 0) * 0.1s);
}

/* ─── 全屏 Loading ─── */
.loading-overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(232, 236, 244, 0.7);
  backdrop-filter: blur(20px) saturate(160%);
  -webkit-backdrop-filter: blur(20px) saturate(160%);
}

.loading-spinner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
}

.spinner-ring {
  width: 40px;
  height: 40px;
  border: 3px solid rgba(99, 102, 241, 0.15);
  border-top-color: #6366f1;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.loading-text {
  font-size: 14px;
  color: #64748b;
  letter-spacing: 2px;
}

/* ─── 不允许登录提示（玻璃卡片） ─── */
.not-allowed {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 340px;
  margin: 0 auto;
  text-align: center;
  padding: 44px 32px;
  border-radius: 28px;
  background: rgba(255, 255, 255, 0.55);
  backdrop-filter: blur(24px) saturate(180%);
  -webkit-backdrop-filter: blur(24px) saturate(180%);
  border: 1px solid rgba(255, 255, 255, 0.6);
  box-shadow:
    0 12px 40px rgba(99, 102, 241, 0.08),
    0 4px 12px rgba(0, 0, 0, 0.04),
    inset 0 1px 1px rgba(255, 255, 255, 0.8);
  /* 高光边框伪元素 */
  &::before {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    padding: 1px;
    background: linear-gradient(160deg, rgba(255, 255, 255, 0.9), rgba(255, 255, 255, 0) 45%);
    -webkit-mask:
      linear-gradient(#fff 0 0) content-box,
      linear-gradient(#fff 0 0);
    -webkit-mask-composite: xor;
    mask-composite: exclude;
    pointer-events: none;
  }
  animation: cardSlide 0.6s cubic-bezier(0.22, 1, 0.36, 1);
}

.not-allowed-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #f59e0b;
  margin-bottom: 22px;
  filter: drop-shadow(0 2px 8px rgba(245, 158, 11, 0.3));
}

.not-allowed-title {
  font-size: 18px;
  font-weight: 700;
  color: #1e293b;
  margin: 0 0 10px;
}

.not-allowed-desc {
  font-size: 14px;
  line-height: 1.8;
  color: #64748b;
  margin: 0;
}

/* ─── 登录玻璃卡片 ─── */
.login-card {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 340px;
  margin: 0 auto;
  padding: 36px 24px;
  border-radius: 28px;
  background: rgba(255, 255, 255, 0.55);
  backdrop-filter: blur(24px) saturate(180%);
  -webkit-backdrop-filter: blur(24px) saturate(180%);
  border: 1px solid rgba(255, 255, 255, 0.6);
  box-shadow:
    0 12px 40px rgba(99, 102, 241, 0.08),
    0 4px 12px rgba(0, 0, 0, 0.04),
    inset 0 1px 1px rgba(255, 255, 255, 0.8);
  /* 高光边框伪元素 */
  &::before {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    padding: 1px;
    background: linear-gradient(160deg, rgba(255, 255, 255, 0.9), rgba(255, 255, 255, 0) 45%);
    -webkit-mask:
      linear-gradient(#fff 0 0) content-box,
      linear-gradient(#fff 0 0);
    -webkit-mask-composite: xor;
    mask-composite: exclude;
    pointer-events: none;
  }
  animation: cardSlide 0.6s cubic-bezier(0.22, 1, 0.36, 1);
}

/* ─── 卡片头部 ─── */
.card-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-bottom: 26px;
}

.logo-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 60px;
  height: 60px;
  margin-bottom: 14px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.6);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(255, 255, 255, 0.8);
  box-shadow: 0 4px 20px rgba(99, 102, 241, 0.1);
}

.card-logo {
  width: auto;
  height: auto;
  max-width: 32px;
  max-height: 32px;
  object-fit: contain;
}

.card-title {
  font-family: "PingFang SC", "Helvetica Neue", Arial, sans-serif;
  font-size: 22px;
  font-weight: 700;
  color: #1e293b;
  margin: 0 0 6px;
  letter-spacing: 0.5px;
}

.card-company {
  font-size: 12px;
  color: #94a3b8;
  margin: 0 0 6px;
  letter-spacing: 0.5px;
}

.card-subtitle {
  font-size: 13px;
  color: #64748b;
  margin: 0;
  letter-spacing: 6px;
}

/* ─── 公司选择器（玻璃输入框样式） ─── */
.picker-field {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 52px;
  padding: 0 14px;
  margin-bottom: 18px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.5);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  border: 1px solid rgba(0, 0, 0, 0.06);
  transition: all 0.25s ease;
  cursor: pointer;

  &:active {
    background: rgba(255, 255, 255, 0.7);
    border-color: #a78bfa;
  }
}

.picker-text {
  flex: 1;
  font-size: 15px;
  color: #1e293b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  &.placeholder {
    color: #94a3b8;
  }
}

.picker-arrow {
  color: #94a3b8;
  flex-shrink: 0;
  transition: transform 0.25s;
}

/* ─── 原生输入框 ─── */
.input-group {
  position: relative;
  margin-bottom: 14px;
}

.input-field {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 52px;
  padding: 0 14px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.5);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  border: 1px solid rgba(0, 0, 0, 0.06);
  transition: all 0.25s ease;

  &:focus-within {
    background: rgba(255, 255, 255, 0.7);
    border-color: #a78bfa;
    box-shadow: 0 0 0 3px rgba(167, 139, 250, 0.12);
  }

  &.error {
    border-color: #ef4444;
    box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.08);
  }
}

.field-error {
  position: absolute;
  left: 4px;
  bottom: -16px;
  font-size: 12px;
  color: #ef4444;
  line-height: 14px;
  opacity: 0;
  transition: opacity 0.2s;

  &.visible {
    opacity: 1;
  }
}

.field-icon {
  color: #94a3b8;
  flex-shrink: 0;
}

.native-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: none;
  outline: none;
  background: transparent;
  font-size: 15px;
  color: #1e293b;
  caret-color: #1e293b;

  &::placeholder {
    color: #94a3b8;
  }

  /* 抑制浏览器自动填充的黄色背景 */
  &:-webkit-autofill,
  &:-webkit-autofill:hover,
  &:-webkit-autofill:focus {
    -webkit-text-fill-color: #1e293b;
    caret-color: #1e293b;
    transition: background-color 9999s ease-in-out 0s;
  }
}

/* ─── 登录按钮 ─── */
.login-btn {
  width: 100%;
  height: 52px;
  margin-top: 14px;
  border-radius: 16px;
  border: none;
  background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%);
  box-shadow: 0 6px 24px rgba(99, 102, 241, 0.3);
  color: #fff;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 8px;
  cursor: pointer;
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease;

  &:active:not(:disabled):not(.is-loading) {
    transform: scale(0.97);
    box-shadow: 0 2px 12px rgba(99, 102, 241, 0.2);
  }

  &:disabled {
    cursor: default;
    opacity: 0.85;
  }
}

.btn-loading {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  letter-spacing: 1px;
  font-weight: 700;
}

.btn-spinner {
  width: 18px;
  height: 18px;
  border: 2px solid rgba(255, 255, 255, 0.35);
  border-top-color: #fff;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

/* ─── 公司选择 Popup（浅色玻璃拟态） ─── */
.comp-popup {
  background: rgba(255, 255, 255, 0.9) !important;
  backdrop-filter: blur(24px) saturate(180%);
  -webkit-backdrop-filter: blur(24px) saturate(180%);

  :deep(.van-picker),
  :deep(.van-picker__toolbar) {
    background: transparent;
  }

  :deep(.van-picker__title) {
    color: #1e293b;
    font-weight: 600;
  }

  :deep(.van-picker__cancel) {
    color: #94a3b8;
  }

  :deep(.van-picker__confirm) {
    color: #6366f1;
    font-weight: 600;
  }

  :deep(.van-picker-column__item) {
    color: rgba(30, 41, 59, 0.42);
  }

  :deep(.van-picker-column__item--selected) {
    color: #1e293b;
    font-weight: 600;
  }

  :deep(.van-picker__mask) {
    background-image:
      linear-gradient(180deg, rgba(255, 255, 255, 0.9), rgba(255, 255, 255, 0)),
      linear-gradient(0deg, rgba(255, 255, 255, 0.9), rgba(255, 255, 255, 0));
  }
}
</style>
