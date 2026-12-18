<template>
  <el-dialog
    v-model="dialogVisible"
    :close-on-click-modal="false"
    draggable
    :title="mode === 'bind' ? '绑定登录令牌' : '解绑登录令牌'"
    width="450px"
    @closed="onClosed"
  >
    <!-- 绑定模式：二维码 + 动态码确认 -->
    <template v-if="mode === 'bind'">
      <div v-if="initLoading" class="bind-loading">
        <el-icon :size="20" class="is-loading"><Loading /></el-icon>
        <span>正在生成绑定二维码…</span>
      </div>
      <template v-else>
        <div class="qr-box">
          <img v-if="qrDataUrl" alt="登录令牌二维码" :src="qrDataUrl" />
        </div>
        <p class="bind-tip">请使用身份验证器App（如Microsoft Authenticator）扫描上方二维码</p>
        <p class="bind-tip">
          无法扫码？手动输入密钥：<span class="secret-text">{{ secret }}</span>
        </p>
        <div class="code-row">
          <span class="code-label">动态码</span>
          <el-input
            v-model="totpCode"
            maxlength="6"
            placeholder="请输入验证器上的 6 位动态码"
            @input="onCodeInput"
            @keyup.enter="commit"
          />
        </div>
        <div class="err-line">{{ errorMsg }}</div>
        <el-alert :closable="false" show-icon type="warning">
          <p class="notice-text">
            绑定后登录需输入验证器上的 6 位动态验证码，并默认开启登录验证；开启登录验证期间，登录失败（含密码连续输错）<b>不会锁定账号</b>。可随时在个人信息处关闭登录验证（关闭后恢复锁定保护）；请确保仅本人持有账号密码与令牌设备，令牌丢失需联系运维处理。
          </p>
        </el-alert>
        <p class="expire-tip">二维码 5 分钟内有效，过期请点击「重新生成」</p>
      </template>
    </template>
    <!-- 解绑模式：动态码确认 -->
    <template v-else>
      <div class="code-row">
        <span class="code-label">动态码</span>
        <el-input
          v-model="totpCode"
          maxlength="6"
          placeholder="请输入验证器上的 6 位动态码"
          @input="onCodeInput"
          @keyup.enter="commit"
        />
      </div>
      <div class="err-line">{{ errorMsg }}</div>
      <p class="unbind-tip">解绑后登录将不再校验动态验证码。</p>
    </template>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="cancel">取消</el-button>
        <el-button v-if="mode === 'bind' && !initLoading" :disabled="loading" @click="regenerate">重新生成</el-button>
        <el-button :disabled="initLoading" :loading="loading" type="primary" @click="commit">确认</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { ref } from "vue";
import { ElMessage } from "element-plus";
import { Loading } from "@element-plus/icons-vue";
import QRCode from "qrcode";
import { authApi } from "@/api/modules/platform/auth";

const emits = defineEmits<{
  // 绑定/解绑成功后通知父组件刷新用户信息
  success: [];
}>();

// 当前模式：bind=绑定令牌，unbind=解绑令牌
const mode = ref<"bind" | "unbind">("bind");
const dialogVisible = ref(false);
// 确认提交 loading
const loading = ref(false);
// 二维码初始化 loading
const initLoading = ref(false);
// 二维码图片（dataURL）
const qrDataUrl = ref("");
// 手输密钥（Base32 编码）
const secret = ref("");
// 待确认的 6 位动态码
const totpCode = ref("");
// 绑定/解绑模式的错误提示（604：动态码错误 / 二维码已过期）
const errorMsg = ref("");

// 请求绑定初始化信息（密钥 + otpauth 链接）并渲染二维码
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

// 打开对话框：bind 模式先获取绑定二维码
const openDialog = (m: "bind" | "unbind") => {
  mode.value = m;
  totpCode.value = "";
  errorMsg.value = "";
  dialogVisible.value = true;
  if (m === "bind") {
    loadBindInfo();
  }
};

// 动态码输入过滤：仅数字且最长 6 位；满 6 位自动提交确认（重复触发由 commit 的 loading 防护拦截）
const onCodeInput = () => {
  totpCode.value = totpCode.value.replace(/\D/g, "").slice(0, 6);
  errorMsg.value = "";
  if (totpCode.value.length === 6) commit();
};

// 重新生成二维码（旧密钥暂存将被新密钥覆盖）
const regenerate = () => {
  totpCode.value = "";
  loadBindInfo();
};

// 提交：绑定/解绑均校验动态码
const commit = () => {
  if (loading.value || initLoading.value) return;
  errorMsg.value = "";
  if (mode.value === "bind") {
    if (totpCode.value.length !== 6) {
      errorMsg.value = "请输入 6 位动态码";
      return;
    }
    loading.value = true;
    authApi()
      .totpBindConfirm(totpCode.value)
      .then(() => {
        ElMessage.success("绑定成功，已开启登录验证");
        dialogVisible.value = false;
        emits("success");
      })
      .catch((e: any) => {
        // 604=动态码错误/二维码已过期：静默码不弹全局错误，由本对话框内展示
        errorMsg.value = e?.msg || "动态码错误，请重新输入";
      })
      .finally(() => {
        loading.value = false;
      });
  } else {
    if (totpCode.value.length !== 6) {
      errorMsg.value = "请输入 6 位动态码";
      return;
    }
    loading.value = true;
    authApi()
      .totpUnbind(totpCode.value)
      .then(() => {
        ElMessage.success("登录令牌已解绑");
        dialogVisible.value = false;
        emits("success");
      })
      .catch((e: any) => {
        totpCode.value = "";
        // 604=动态码错误：静默码不弹全局错误，由本对话框内展示；429（限流）等其余错误由全局拦截器弹出
        if (e?.code === 604) {
          errorMsg.value = e?.msg || "动态码错误，请重新输入";
        }
      })
      .finally(() => {
        loading.value = false;
      });
  }
};

// 取消：直接关闭对话框
const cancel = () => {
  dialogVisible.value = false;
};

// 关闭动画结束后清理本次绑定会话的状态
const onClosed = () => {
  qrDataUrl.value = "";
  secret.value = "";
  totpCode.value = "";
  errorMsg.value = "";
};

defineExpose({ openDialog });
</script>

<style lang="scss" scoped>
.bind-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 340px;
  color: var(--el-text-color-secondary);
}

.qr-box {
  display: flex;
  justify-content: center;

  img {
    width: 200px;
    height: 200px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
  }
}

.bind-tip {
  margin: 10px 0 0;
  text-align: center;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.secret-text {
  font-family: Consolas, Monaco, monospace;
  color: var(--el-text-color-regular);
  user-select: all;
  word-break: break-all;
}

.code-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 16px;
}

.code-label {
  flex-shrink: 0;
  width: 56px;
  text-align: right;
  font-size: 14px;
  color: var(--el-text-color-regular);
}

.err-line {
  min-height: 18px;
  margin: 4px 0 0 66px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-color-danger);
}

.notice-text {
  margin: 0;
  line-height: 20px;
}

.expire-tip {
  margin: 10px 0 0;
  text-align: center;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

.unbind-tip {
  margin: 10px 0 0 66px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.dialog-footer {
  text-align: right;
}
</style>
