<template>
  <van-popup :show="show" class="totp-popup" position="bottom" round :style="{ maxHeight: '88vh' }" @update:show="onShowChange">
    <div class="totp">
      <div class="totp__header">
        <span class="totp__title">{{ isBind ? "绑定登录令牌" : "解绑登录令牌" }}</span>
        <van-icon class="totp__close" name="cross" @click="close" />
      </div>

      <template v-if="isBind">
        <div v-if="initLoading" class="totp__loading">
          <van-loading size="20" />
          <span>正在生成绑定二维码…</span>
        </div>
        <template v-else>
          <div class="totp__qr">
            <img v-if="qrDataUrl" alt="登录令牌二维码" :src="qrDataUrl" />
          </div>
          <p class="totp__tip">请使用身份验证器App（如Microsoft Authenticator）扫描上方二维码</p>
          <p class="totp__tip">无法扫码？手动输入密钥：<span class="totp__secret">{{ secret }}</span></p>
        </template>
      </template>
      <p v-else class="totp__tip">请输入验证器上的 6 位动态码以确认解绑</p>

      <div v-if="!initLoading" class="totp__otp" :class="{ 'is-error': !!errorMsg }">
        <span
          v-for="index in OTP_LENGTH"
          :key="index"
          class="totp__otp-cell"
          :class="{ 'is-active': index === code.length + 1, 'is-filled': index <= code.length }"
        >
          {{ code[index - 1] || "" }}
        </span>
        <input
          ref="codeInputRef"
          v-model="code"
          autocomplete="one-time-code"
          class="totp__otp-input"
          inputmode="numeric"
          maxlength="6"
          type="text"
          @input="onCodeInput"
        />
      </div>
      <div class="totp__error" :class="{ 'is-visible': !!errorMsg }">{{ errorMsg }}</div>

      <template v-if="isBind && !initLoading">
        <div class="totp__notice">
          绑定后登录需输入验证器上的 6 位动态验证码，并默认开启登录验证；可随时在个人信息处关闭登录验证；请确保仅本人持有账号密码与令牌设备，令牌丢失需联系运维处理。
        </div>
        <p class="totp__expire">二维码 5 分钟内有效，过期请点击「重新生成」</p>
      </template>
      <p v-else-if="!isBind" class="totp__unbind-tip">解绑后登录将不再校验动态验证码。</p>

      <div class="totp__actions">
        <van-button v-if="isBind && !initLoading" block round @click="regenerate">重新生成</van-button>
        <van-button block :disabled="initLoading || code.length !== OTP_LENGTH" :loading="submitting" round type="primary" @click="commit">
          确认
        </van-button>
      </div>
    </div>
  </van-popup>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { showToast } from "vant";
import QRCode from "qrcode";
import { authApi } from "@/api/modules/platform/auth";

/**
 * 移动端登录令牌（TOTP）绑定/解绑弹层，交互与 PC 端 TotpBindDialog 一致；
 * 动态码采用 6 格分格输入（隐藏真实输入框，当前格高亮，错码红框并清空重输）。
 */
const props = defineProps<{
  /** 是否显示 */
  show: boolean;
  /** bind=绑定令牌，unbind=解绑令牌 */
  mode: "bind" | "unbind";
}>();

const emit = defineEmits<{
  (e: "update:show", value: boolean): void;
  (e: "success"): void;
}>();

/** 动态码位数 */
const OTP_LENGTH = 6;

const isBind = computed(() => props.mode === "bind");
/** 待确认的 6 位动态码 */
const code = ref("");
/** 行内错误提示（604=动态码错误/二维码已过期） */
const errorMsg = ref("");
const submitting = ref(false);
const initLoading = ref(false);
/** 二维码图片（dataURL） */
const qrDataUrl = ref("");
/** 手输密钥（Base32 编码） */
const secret = ref("");
const codeInputRef = ref<HTMLInputElement>();

const focusCodeInput = () => {
  nextTick(() => codeInputRef.value?.focus());
};

const loadBindInfo = async () => {
  initLoading.value = true;
  errorMsg.value = "";
  try {
    const { data } = await authApi().totpBindInit();
    secret.value = data.secret;
    qrDataUrl.value = await QRCode.toDataURL(data.uri, { margin: 1, width: 200 });
  } finally {
    initLoading.value = false;
  }
};

const reset = () => {
  code.value = "";
  errorMsg.value = "";
  qrDataUrl.value = "";
  secret.value = "";
};

watch(
  () => props.show,
  visible => {
    if (!visible) return;
    reset();
    if (isBind.value) loadBindInfo();
    // 解绑一进来就要输码，直接聚焦；绑定先让用户看二维码，不弹键盘
    else focusCodeInput();
  }
);

/** 重新生成二维码（旧密钥将被新密钥覆盖） */
const regenerate = () => {
  code.value = "";
  errorMsg.value = "";
  loadBindInfo();
};

/** 动态码输入过滤：仅数字且最长 6 位；满 6 位自动提交（重复触发由 loading 防护拦截） */
const onCodeInput = () => {
  code.value = code.value.replace(/\D/g, "").slice(0, OTP_LENGTH);
  errorMsg.value = "";
  if (code.value.length === OTP_LENGTH) commit();
};

const commit = async () => {
  if (submitting.value || initLoading.value) return;
  if (code.value.length !== OTP_LENGTH) {
    errorMsg.value = "请输入 6 位动态码";
    return;
  }
  submitting.value = true;
  errorMsg.value = "";
  try {
    if (isBind.value) {
      await authApi().totpBindConfirm(code.value);
      showToast("绑定成功，已开启登录验证");
    } else {
      await authApi().totpUnbind(code.value);
      showToast("登录令牌已解绑");
    }
    emit("success");
    emit("update:show", false);
  } catch (error: any) {
    // 604=动态码错误/二维码已过期，行内提示并清空重输；解绑时其余错误由全局拦截器弹出
    if (isBind.value || error?.code === 604) {
      errorMsg.value = error?.msg || "动态码错误，请重新输入";
      code.value = "";
      focusCodeInput();
    }
  } finally {
    submitting.value = false;
  }
};

const close = () => emit("update:show", false);

const onShowChange = (value: boolean) => emit("update:show", value);
</script>

<style scoped lang="scss">
.totp {
  max-height: 88vh;
  padding: 20px 0 calc(20px + env(safe-area-inset-bottom));
  overflow-y: auto;
}

.totp__header {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 16px 16px;
}

.totp__title {
  font-size: 16px;
  font-weight: 600;
  color: #323233;
}

.totp__close {
  position: absolute;
  top: -2px;
  right: 16px;
  font-size: 18px;
  color: #969799;
}

.totp__loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 220px;
  font-size: 13px;
  color: #969799;
}

.totp__qr {
  display: flex;
  justify-content: center;

  img {
    width: 200px;
    height: 200px;
    border: 1px solid #ebedf0;
    border-radius: 6px;
  }
}

.totp__tip {
  margin: 8px 16px 0;
  text-align: center;
  font-size: 13px;
  line-height: 1.6;
  color: #969799;
}

.totp__secret {
  font-family: Consolas, Monaco, monospace;
  color: #323233;
  user-select: all;
  word-break: break-all;
}

.totp__otp {
  position: relative;
  display: flex;
  justify-content: center;
  gap: 8px;
  margin: 16px 16px 0;
}

.totp__otp-cell {
  display: flex;
  flex: 0 1 46px;
  align-items: center;
  justify-content: center;
  min-width: 0;
  height: 54px;
  font-size: 24px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: #323233;
  background: #f7f8fa;
  border: 1px solid #ebedf0;
  border-radius: 8px;
  transition:
    border-color 0.2s,
    background 0.2s;

  &.is-filled {
    background: #fff;
  }

  &.is-active {
    background: #fff;
    border-color: var(--van-primary-color, #1989fa);
    box-shadow: 0 0 0 3px rgb(25 137 250 / 12%);
  }

  .is-error & {
    border-color: #ee0a24;
  }
}

.totp__otp-input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  font-size: 16px; // 防 iOS 聚焦自动放大
  color: transparent;
  caret-color: transparent;
  background: transparent;
  border: none;
  outline: none;
}

.totp__error {
  height: 18px;
  margin-top: 8px;
  font-size: 12px;
  line-height: 18px;
  text-align: center;
  color: #ee0a24;
  visibility: hidden;

  &.is-visible {
    visibility: visible;
  }
}

.totp__notice {
  margin: 12px 16px 0;
  padding: 10px 12px;
  font-size: 12px;
  line-height: 18px;
  color: #ed6a0c;
  background: #fffbe8;
  border-radius: 6px;
}

.totp__expire {
  margin: 10px 16px 0;
  text-align: center;
  font-size: 12px;
  color: #c8c9cc;
}

.totp__unbind-tip {
  margin: 8px 16px 0;
  font-size: 13px;
  color: #969799;
}

.totp__actions {
  display: flex;
  gap: 12px;
  margin: 20px 16px 0;
}
</style>