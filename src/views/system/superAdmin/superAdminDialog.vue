<template>
  <el-dialog
    v-model="dialogVisible"
    :close-on-click-modal="false"
    :title="created ? '创建成功' : '新增超管'"
    draggable
    width="460px"
    @closed="onClosed"
  >
    <!-- 表单视图 -->
    <el-form v-if="!created" ref="formRef" :model="formData" :rules="formRules" label-width="70px">
      <el-form-item label="账号" prop="account">
        <el-input v-model="formData.account" maxlength="20" placeholder="请输入账号" />
      </el-form-item>
      <el-form-item label="姓名" prop="name">
        <el-input v-model="formData.name" maxlength="30" placeholder="请输入姓名" />
      </el-form-item>
      <el-form-item class="code-item" label="动态码" prop="totpCode">
        <el-input-otp
          v-model="formData.totpCode"
          :validator="isDigit"
          @update:model-value="onCodeChange"
          @keyup.enter="commit"
        />
      </el-form-item>
      <div class="err-line">{{ errorMsg }}</div>
      <p class="form-tip">新增超管需校验您本人（当前登录超管）的 6 位登录令牌动态码。</p>
    </el-form>
    <!-- 创建成功视图：初始密码仅展示一次 -->
    <div v-else class="created-view">
      <p class="created-desc">账号 [{{ formData.account }}] 创建成功，初始密码如下：</p>
      <div class="pwd-row">
        <span class="pwd-label">初始密码</span>
        <span class="pwd-value">{{ pwd }}</span>
        <el-button plain size="small" type="primary" @click="copyPwd">复制</el-button>
      </div>
      <el-alert
        :closable="false"
        show-icon
        title="该密码仅展示一次，请立即复制转交；首次登录后尽快修改密码并绑定登录令牌。"
        type="warning"
      />
    </div>
    <template #footer>
      <span class="dialog-footer">
        <template v-if="!created">
          <el-button @click="dialogVisible = false">取消</el-button>
          <el-button :loading="loading" type="primary" @click="commit">确定</el-button>
        </template>
        <el-button v-else type="primary" @click="dialogVisible = false">完成</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { reactive, ref } from "vue";
import { FormInstance, FormRules } from "element-plus";
import { rsaDecrypt } from "@/utils/encrypt";
import { copy2Clipboard } from "@/utils/clipboard";
import { superAdminApi } from "@/api/modules/system/superAdmin";

const emits = defineEmits<{
  // 创建成功后（对话框关闭时）通知父组件刷新列表
  "on-success": [];
}>();

const dialogVisible = ref(false);
// 当前视图：false=表单视图，true=创建成功视图（展示初始密码）
const created = ref(false);
// 初始密码（RSA密文解密后仅在前端展示一次）
const pwd = ref("");
// 604（动态码错误/未绑定令牌）的框内提示
const errorMsg = ref("");
const loading = ref(false);
const formRef = ref<FormInstance>();
const formData = reactive({
  account: "",
  name: "",
  totpCode: ""
});
const formRules = reactive<FormRules>({
  account: [{ required: true, message: "请输入账号", trigger: "blur" }],
  name: [{ required: true, message: "请输入姓名", trigger: "blur" }],
  // 仅配 required（显示必填星号）；不配 len，长度校验在 commit 内走框内提示，避免 OTP 多格输入中途触发表单红框
  totpCode: [{ required: true, message: "请输入动态码", trigger: "blur" }]
});

// 打开对话框（表单视图）
const openDialog = () => {
  created.value = false;
  pwd.value = "";
  errorMsg.value = "";
  formData.account = "";
  formData.name = "";
  formData.totpCode = "";
  dialogVisible.value = true;
};

// 动态码字符校验：仅接受数字（InputOTP 逐字符校验，非数字字符无法输入；满 6 位不自动提交）
const isDigit = (char: string) => /\d/.test(char);

// 动态码变化时清空框内错误提示
const onCodeChange = () => {
  errorMsg.value = "";
};

// 提交新增：校验操作者本人动态码通过后由系统生成随机初始密码
const commit = () => {
  if (loading.value) return;
  errorMsg.value = "";
  formRef.value?.validate(valid => {
    if (!valid) return;
    // 动态码长度在框内提示（与604同通道），避免 OTP 多格输入中途触发表单红框
    if (formData.totpCode.length !== 6) {
      errorMsg.value = "请输入 6 位动态码";
      return;
    }
    loading.value = true;
    superAdminApi()
      .add({ ...formData })
      .then(res => {
        pwd.value = rsaDecrypt(res.data);
        created.value = true;
      })
      .catch((e: any) => {
        // 604=动态码错误/未绑定令牌：静默码不弹全局错误，由本对话框内展示（账号姓名保留、动态码清空）；429（限流）等其余错误由全局拦截器弹出
        if (e?.code === 604) {
          errorMsg.value = e?.msg || "动态码错误，请重新输入";
          formData.totpCode = "";
        }
      })
      .finally(() => {
        loading.value = false;
      });
  });
};

// 复制初始密码
const copyPwd = () => {
  copy2Clipboard(pwd.value);
};

// 关闭动画结束后清理状态；已创建成功则通知父组件刷新列表
const onClosed = () => {
  formData.account = "";
  formData.name = "";
  formData.totpCode = "";
  errorMsg.value = "";
  formRef.value?.clearValidate();
  if (created.value) {
    created.value = false;
    pwd.value = "";
    emits("on-success");
  }
};

defineExpose({ openDialog });
</script>

<style lang="scss" scoped>
.code-item {
  margin-bottom: 0;
}

.err-line {
  min-height: 18px;
  margin: 4px 0 0 70px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-color-danger);
}

.form-tip {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-secondary);
}

.created-view {
  .created-desc {
    margin: 0 0 12px;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }

  .pwd-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    margin-bottom: 12px;
    background: var(--el-fill-color-light);
    border-radius: 6px;
  }

  .pwd-label {
    flex-shrink: 0;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  .pwd-value {
    flex: 1;
    font-family: Consolas, Monaco, monospace;
    font-size: 16px;
    font-weight: 600;
    word-break: break-all;
    color: var(--el-text-color-primary);
    user-select: all;
  }
}

.dialog-footer {
  text-align: right;
}
</style>
