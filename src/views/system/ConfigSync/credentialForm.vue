<!-- 正式区超管凭据表单：账号 / 密码 / 动态码，候选清单与同步弹窗共用（凭据只在内存，关闭即清空） -->
<template>
  <div class="credential-form">
    <el-form ref="formRef" :model="formData" :rules="formRules" label-width="100px">
      <el-form-item v-if="sourceName" label="目标环境">
        <el-input :model-value="sourceName" disabled />
      </el-form-item>
      <el-form-item label="超管账号" prop="account">
        <el-input v-model="formData.account" maxlength="30" placeholder="请输入正式区超管账号" @keyup.enter="emit('submit')" />
      </el-form-item>
      <el-form-item label="超管密码" prop="password">
        <el-input
          v-model="formData.password"
          placeholder="请输入正式区超管密码"
          show-password
          type="password"
          @keyup.enter="emit('submit')"
        />
      </el-form-item>
      <el-form-item class="code-item" label="动态码" prop="totpCode">
        <el-input-otp v-model="formData.totpCode" :validator="isDigit" @update:model-value="errorMsg = ''" />
      </el-form-item>
    </el-form>
    <div class="err-line">{{ errorMsg }}</div>
    <el-alert
      :closable="false"
      show-icon
      title="凭据仅用于本次连接正式区，认证后立即丢弃，不落库、不写日志；账号必须已绑定登录令牌，未绑定的账号将被拒绝。"
      type="info"
    />
  </div>
</template>

<script lang="ts" setup>
import { reactive, ref } from "vue";
import { FormInstance, FormRules } from "element-plus";
import { rsaEncrypt } from "@/utils/encrypt";

/** 凭据载荷：密码按登录同口径加密，明文不出本组件 */
interface CredentialPayload {
  account: string;
  password: string;
  totpCode: string;
}

defineProps<{ sourceName?: string }>();
const emit = defineEmits<{ submit: [] }>();

const formRef = ref<FormInstance>();
const errorMsg = ref("");
const formData = reactive({
  account: "",
  password: "",
  totpCode: ""
});
const formRules = reactive<FormRules>({
  account: [{ required: true, message: "请输入正式区超管账号", trigger: "blur" }],
  password: [{ required: true, message: "请输入正式区超管密码", trigger: "blur" }],
  // 长度在提交时做框内提示，避免 OTP 多格输入中途触发表单红框
  totpCode: [{ required: true, message: "请输入动态码", trigger: "blur" }]
});

/** 动态码字符校验：仅接受数字 */
const isDigit = (char: string) => /\d/.test(char);

/**
 * 校验凭据完整性（账号密码非空 + 动态码 6 位）
 *
 * @returns 校验通过返回 true
 */
const validate = () =>
  new Promise<boolean>(resolve => {
    formRef.value?.validate(valid => {
      if (!valid) {
        resolve(false);
        return;
      }
      if (formData.totpCode.length !== 6) {
        errorMsg.value = "请输入 6 位动态码";
        resolve(false);
        return;
      }
      resolve(true);
    });
  });

/**
 * 组装请求载荷（密码密文）
 *
 * @returns 凭据载荷
 */
const payload = (): CredentialPayload => ({
  account: formData.account.trim(),
  password: rsaEncrypt(formData.password),
  totpCode: formData.totpCode
});

/**
 * 展示错误信息
 *
 * @param msg 错误信息
 */
const setError = (msg: string) => {
  errorMsg.value = msg;
};

/** 清空动态码（凭据失败后重输，账号密码保留） */
const clearCode = () => {
  formData.totpCode = "";
};

/** 清空全部凭据 */
const reset = () => {
  formData.account = "";
  formData.password = "";
  formData.totpCode = "";
  errorMsg.value = "";
  formRef.value?.clearValidate();
};

defineExpose({ validate, payload, setError, clearCode, reset });
</script>

<style lang="scss" scoped>
.credential-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.code-item {
  margin-bottom: 0;
}

.err-line {
  min-height: 18px;
  margin-left: 100px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-color-danger);
}
</style>
