<template>
  <div>
    <el-form ref="loginFormRef" :model="loginForm" :rules="loginRules" size="large">
      <el-form-item prop="account" class="form-item-animate" style="--i: 1">
        <el-input v-model="loginForm.account" autocomplete="off" placeholder="请输入用户名" @keyup.enter="login(loginFormRef)">
          <template #prefix>
            <Icon icon="ep:user" class="input-icon" width="20" />
          </template>
        </el-input>
      </el-form-item>
      <el-form-item prop="password" class="form-item-animate" style="--i: 2">
        <el-input
          v-model="loginForm.password"
          autocomplete="off"
          placeholder="请输入密码"
          show-password
          type="password"
          @keyup.enter="login(loginFormRef)"
        >
          <template #prefix>
            <Icon icon="ep:lock" class="input-icon" width="20" />
          </template>
        </el-input>
      </el-form-item>
    </el-form>
    <div class="login-btn form-item-animate" style="--i: 3">
      <el-button :disabled="loading || autoLoginLoading" icon="CircleClose" round size="large" @click="resetForm(loginFormRef)">
        重置
      </el-button>
      <el-button
        :disabled="autoLoginLoading"
        :loading="loading"
        icon="UserFilled"
        round
        size="large"
        type="primary"
        class="btn-login"
        @click="login(loginFormRef)"
      >
        登录
      </el-button>
      <el-button
        v-if="adSsoEnabled"
        :disabled="loading"
        :loading="autoLoginLoading"
        round
        size="large"
        type="success"
        @click="adAutoLogin()"
      >
        <Icon v-if="!autoLoginLoading" icon="mdi:login-variant" style="margin-right: 8px" width="16" />
        免密登录
      </el-button>
    </div>
    <!-- 行为验证码：登录风控命中（601）时弹出，校验通过后携一次性凭证重登 -->
    <SliderCaptcha v-model="captchaVisible" @success="onCaptchaSuccess" @close="onCaptchaClose" />
    <!-- 登录令牌动态码：超管已绑定令牌（603）时弹出，输入后携码重登 -->
    <TotpDialog ref="totpDialogRef" v-model="totpVisible" :submitting="loading" @submit="onTotpSubmit" @close="onTotpClose" />
  </div>
</template>

<script lang="ts" setup>
import { getEnv } from "@/config/env";
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { ElMessageBox, FormInstance, FormRules } from "element-plus";
import { authApi } from "@/api/modules/platform/auth";
import { useUserStore } from "@/stores/modules/user";
import { rsaEncrypt } from "@/utils/encrypt";
import { userApi } from "@/api/modules/platform/user";
import { adSSOLogin } from "@/utils/adAutoLogin";
import { Icon } from "@iconify/vue/offline";
import { useGlobalStore } from "@/stores/modules/global";
import { useRoute } from "vue-router";
import { LOGIN_URL } from "@/config";
import type { InternalRuleItem, Value } from "async-validator";
import { containsWhitespace } from "@/utils/stringUtil";
import { ResultEnum } from "@/enums/httpEnum";
import SliderCaptcha from "@/components/Captcha/SliderCaptcha.vue";
import TotpDialog from "@/components/Totp/TotpDialog.vue";
import { useSystemTitle } from "@/hooks/useSystemTitle";

const route = useRoute();
const userStore = useUserStore();
const globalStore = useGlobalStore();
const { loadSystemTitle } = useSystemTitle();
const primary = computed(() => globalStore.primary);
interface LoginForm {
  compId: string;
  account: string;
  password: string;
}
const emits = defineEmits<{
  onLogin: [];
}>();
const devMode = getEnv("MODE") === "development"; //是否开发模式
const loginFormRef = ref<FormInstance>();
const loginRules = reactive<FormRules<LoginForm>>({
  account: [{ required: true, message: "请输入用户名", trigger: "change" }],
  password: [
    {
      required: true,
      trigger: "change",
      validator: (rule: InternalRuleItem, value: Value, callback: (error?: string | Error) => void) => {
        if (!value) {
          callback(new Error("请输入密码"));
        }
        if (containsWhitespace(value)) {
          callback(new Error("密码不能包含空格"));
        }
        callback();
      }
    }
  ]
});
// 租户ID从登录页 URL 参数 compId 读取；未指定时由后端按默认租户登录
const compId = (route.query.compId as string) || "";
const loading = ref(false);
const autoLoginLoading = ref(false);
// 当前租户是否启用免密登录（由 /auth/getTitle 按租户配置下发），未启用时不展示免密登录按钮
const adSsoEnabled = ref(false);
const captchaVisible = ref(false);
const totpVisible = ref(false);
const totpDialogRef = ref<InstanceType<typeof TotpDialog>>();
// 用户已输入的动态码：风控二次弹滑块后重登时需携带（601与603可能交替出现）
let pendingTotpCode = "";
const loginForm = reactive<ReqLoginForm>({
  account: devMode ? "admin" : "",
  password: devMode ? "12" : "",
  compId: compId || undefined
});
//域控免密登录
const adAutoLogin = () => {
  if (route.fullPath !== LOGIN_URL && !route.fullPath.startsWith(LOGIN_URL + "?")) {
    ElMessageBox.confirm("免密登录会跳转页面导致当前页面未保存的数据丢失，是否确认执行？", {
      confirmButtonText: "登录",
      cancelButtonText: "取消",
      type: "info"
    })
      .then(() => {
        adSSOLogin(compId || undefined);
        autoLoginLoading.value = true;
      })
      .catch(() => {});
  } else {
    adSSOLogin(compId || undefined);
    autoLoginLoading.value = true;
  }
};
//账号密码登录
const login = async (formEl: FormInstance | undefined) => {
  if (loading.value) return;
  if (!formEl) return;
  await formEl.validate(valid => {
    if (!valid) return;
    submitLogin();
  });
};
//执行登录请求（captchaToken 为行为验证码通过后的一次性凭证，风控命中时必带；totpCode 为登录令牌动态码，超管已绑定时必带）
const submitLogin = async (opts: { captchaToken?: string; totpCode?: string } = {}) => {
  loading.value = true;
  try {
    const randomKey = await authApi().getRandomKey();
    //执行登录接口
    await authApi().login({
      account: rsaEncrypt(loginForm.account),
      password: rsaEncrypt(loginForm.password + randomKey.data),
      compId: loginForm.compId || undefined,
      captchaToken: opts.captchaToken,
      totpCode: opts.totpCode
    });
    const userInfoData = await userApi().getUserInfo();
    userStore.setUserInfo(userInfoData.data);
    // 登录后按当前用户所属公司/租户刷新标题，保证主界面左上角显示正确
    await loadSystemTitle();
    await doLogin();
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
  } finally {
    loading.value = false;
  }
};
//行为验证码校验通过：关闭弹窗并携带一次性凭证（及已输入的动态码）重新登录
const onCaptchaSuccess = (token: string) => {
  captchaVisible.value = false;
  submitLogin({ captchaToken: token, totpCode: pendingTotpCode || undefined });
};
//行为验证码取消：中止本次登录，清空暂存的动态码
const onCaptchaClose = () => {
  pendingTotpCode = "";
};
//动态码提交：暂存当前输入值（供风控二次弹滑块后重登携带），携码重新登录
const onTotpSubmit = (totpCode: string) => {
  pendingTotpCode = totpCode;
  submitLogin({ totpCode });
};
//动态码输入框取消：中止本次登录，清空暂存动态码
const onTotpClose = () => {
  pendingTotpCode = "";
};
//重置账号密码输入框
const resetForm = (formEl: FormInstance | undefined) => {
  if (!formEl) return;
  formEl.resetFields();
};
//执行登录
const doLogin = async () => {
  emits("onLogin");
};
onMounted(async () => {
  // 按 URL 指定的租户（未指定则按默认租户）刷新标题，并据该租户配置决定是否展示免密登录按钮
  const info = await loadSystemTitle(compId || undefined);
  adSsoEnabled.value = info?.adSsoEnabled === true;
});

onBeforeUnmount(() => {
  document.onkeydown = null;
});
</script>

<style lang="scss" scoped>
/* ===== Staggered entrance animation ===== */
@keyframes fadeSlideUp {
  from {
    opacity: 0;
    transform: translateY(18px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.form-item-animate {
  opacity: 0;
  animation: fadeSlideUp 0.3s ease-out forwards;
  animation-delay: calc(var(--i, 0) * 0.06s);
}

/* ===== Form item spacing ===== */
.el-form-item {
  margin-bottom: 28px;
}

/* ===== Input icon ===== */
.input-icon {
  color: v-bind(primary);
  transition: color 0.3s ease;
}
.input-icon-comp {
  margin-right: 5px;
}

/* ===== Underline-style inputs ===== */
:deep(.el-input__wrapper) {
  background-color: var(--el-fill-color-light);
  border-radius: 8px;
  box-shadow: 0 1px 0 0 var(--el-border-color-light) !important;
  transition:
    box-shadow 0.3s ease,
    background-color 0.3s ease;

  &:hover {
    box-shadow: 0 2px 0 0 v-bind(primary) !important;
  }

  &.is-focus {
    box-shadow: 0 2px 0 0 v-bind(primary) !important;
    background-color: var(--el-bg-color);
  }
}

:deep(.el-input__prefix) {
  margin-right: 4px;
}

/* ===== Select dropdown ===== */
:deep(.el-select .el-select__wrapper) {
  background-color: var(--el-fill-color-light);
  border-radius: 8px;
  box-shadow: 0 1px 0 0 var(--el-border-color-light) !important;
  transition:
    box-shadow 0.3s ease,
    background-color 0.3s ease;

  &:hover {
    box-shadow: 0 2px 0 0 v-bind(primary) !important;
  }

  &.is-focus {
    box-shadow: 0 2px 0 0 v-bind(primary) !important;
    background-color: var(--el-bg-color);
  }
}

/* ===== Button group ===== */
.login-btn {
  display: flex;
  gap: 12px;
  width: 100%;
  margin-top: 30px;
  white-space: nowrap;

  .el-button {
    flex: 1;
    width: auto;
    transition:
      transform 0.2s ease,
      box-shadow 0.2s ease;

    &:hover:not(:disabled) {
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgb(0 0 0 / 15%);
    }

    &:active:not(:disabled) {
      transform: translateY(0);
      box-shadow: none;
    }
  }

  .btn-login {
    font-weight: 600;
    letter-spacing: 2px;
  }
}
</style>
