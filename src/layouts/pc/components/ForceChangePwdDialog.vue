<template>
  <el-dialog
    v-model="dialogVisible"
    :close-on-click-modal="false"
    :close-on-press-escape="false"
    :show-close="false"
    title="修改密码"
    width="440px"
  >
    <el-alert
      :closable="false"
      show-icon
      title="当前密码为管理员设置的初始/重置密码或系统默认密码，为保障账号安全，请先设置新密码"
      type="warning"
    />
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px" style="margin-top: 16px">
      <el-form-item label="原密码" prop="oldPwd">
        <el-input v-model="form.oldPwd" show-password type="password" />
      </el-form-item>
      <el-form-item label="新密码" prop="newPwd">
        <el-input v-model="form.newPwd" show-password type="password" />
      </el-form-item>
      <el-form-item label="确认密码" prop="confirmPwd">
        <el-input v-model="form.confirmPwd" show-password type="password" />
      </el-form-item>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button :loading="loggingOut" @click="logout">退出登录</el-button>
        <el-button :loading="loading" type="primary" @click="commit">确定修改</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { reactive, ref } from "vue";
import { ElMessage, ElMessageBox, FormInstance, FormRules } from "element-plus";
import { useRouter } from "vue-router";
import Cookies from "js-cookie";
import { LOGIN_URL, LOGIN_FLAG_COOKIE } from "@/config";
import { userApi } from "@/api/modules/platform/user";
import { authApi } from "@/api/modules/platform/auth";
import { rsaEncrypt } from "@/utils/encrypt";
import { containsWhitespace } from "@/utils/stringUtil";
import { useUserStore } from "@/stores/modules/user";
import { resetRouter } from "@/routers";
import mittBus from "@/utils/mittBus";

interface ForceChangePwdForm {
  oldPwd: string;
  newPwd: string;
  confirmPwd: string;
}

const router = useRouter();
const userStore = useUserStore();
const dialogVisible = ref(false);
const loading = ref(false);
const loggingOut = ref(false);
const formRef = ref<FormInstance>();
const form = reactive<ForceChangePwdForm>({
  oldPwd: "",
  newPwd: "",
  confirmPwd: ""
});
// 校验规则与自助改密弹窗保持一致（非空/无空格/新旧不同/两次一致）
const rules = reactive<FormRules<ForceChangePwdForm>>({
  oldPwd: [
    {
      required: true,
      trigger: "blur",
      validator: (rule, value, callback) => {
        if (!value) {
          return callback(new Error("原密码不能为空"));
        }
        if (containsWhitespace(value)) {
          return callback(new Error("原密码不能包含空格"));
        }
        return callback();
      }
    }
  ],
  newPwd: [
    {
      required: true,
      trigger: "blur",
      validator: (rule, value, callback) => {
        if (!value) {
          return callback(new Error("新密码不能为空"));
        }
        if (containsWhitespace(value)) {
          return callback(new Error("新密码不能包含空格"));
        }
        if (value === form.oldPwd) {
          return callback(new Error("新密码不能与旧密码一致"));
        }
        return callback();
      }
    }
  ],
  confirmPwd: [
    {
      required: true,
      trigger: "blur",
      validator: (rule, value, callback) => {
        if (!value) {
          return callback(new Error("确认密码不能为空"));
        }
        if (containsWhitespace(value)) {
          return callback(new Error("确认密码不能包含空格"));
        }
        if (value !== form.newPwd) {
          return callback(new Error("两次输入的密码不一致"));
        }
        if (value === form.oldPwd) {
          return callback(new Error("新密码不能与旧密码一致"));
        }
        return callback();
      }
    }
  ]
});

// 打开强制改密框（不可关闭：仅改密成功或退出登录后消失）
const open = () => {
  dialogVisible.value = true;
};

// 重置表单（改密成功后关闭时清理，避免残留上次输入）
const resetForm = () => {
  formRef.value?.clearValidate();
  form.oldPwd = "";
  form.newPwd = "";
  form.confirmPwd = "";
};

// 提交修改（校验失败走全局拦截器弹错，此处不写失败分支）
const commit = () => {
  formRef.value?.validate(async valid => {
    if (!valid) return;
    loading.value = true;
    await userApi()
      .updatePwd({
        oldPwd: rsaEncrypt(form.oldPwd),
        newPwd: rsaEncrypt(form.newPwd)
      })
      .then(() => {
        loading.value = false;
        userStore.userInfo.mustChangePwd = false;
        dialogVisible.value = false;
        resetForm();
        ElMessage.success("密码修改成功！");
        // 触发当前路由重建：改密期间被后端拦截的页面数据请求重新加载
        mittBus.emit("refreshCurrentPage");
      })
      .catch(() => (loading.value = false));
  });
};

// 退出登录（复用头部下拉的登出逻辑：调接口、清登录态标记、回登录页）
const logout = () => {
  ElMessageBox.confirm("您是否确认退出登录?", "温馨提示", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  }).then(async () => {
    loggingOut.value = true;
    await authApi().logout();
    // 清除登录态标记（token 为 HttpOnly，JS 删不掉，已由后端 signOut 清除）
    Cookies.remove(LOGIN_FLAG_COOKIE);
    resetRouter();
    await router.push(LOGIN_URL);
    ElMessage.success("退出登录成功！");
  }).finally(() => (loggingOut.value = false));
};

defineExpose({ open });
</script>

<style lang="scss" scoped>
.dialog-footer {
  text-align: right;
}
</style>
