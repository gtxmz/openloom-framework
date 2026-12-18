<template>
  <el-dialog v-model="dialogVisible" :close-on-click-modal="false" draggable title="修改密码" width="400px">
    <el-form ref="pwdDialogFormRef" :model="form" :rules="rules" label-width="100px">
      <el-row :gutter="20" style="margin: 0">
        <el-col :span="24">
          <el-form-item label="原密码" prop="oldPwd">
            <el-input v-model="form.oldPwd" show-password type="password" />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="新密码" prop="newPwd">
            <el-input v-model="form.newPwd" show-password type="password" />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="确认密码" prop="confirmPwd">
            <el-input v-model="form.confirmPwd" show-password type="password" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="cancel">取消</el-button>
        <el-button :loading="loading" type="primary" @click="commit">确认</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { ElMessage, FormInstance, FormRules } from "element-plus";
import { reactive, ref } from "vue";
import { userApi } from "@/api/modules/platform/user";
import { rsaEncrypt } from "@/utils/encrypt";
import { containsWhitespace } from "@/utils/stringUtil";

interface PasswordDialogProps {
  oldPwd: string;
  newPwd: string;
  confirmPwd: string;
}
const loading = ref(false);
const pwdDialogFormRef = ref<FormInstance>();
const form = ref<PasswordDialogProps>({
  oldPwd: "",
  newPwd: "",
  confirmPwd: ""
});
//表单验证规则
const rules = reactive<FormRules<PasswordDialogProps>>({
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
        if (value === form.value.oldPwd) {
          return callback(new Error("新密码不能与旧密码一致"));
        } else {
          return callback();
        }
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
        if (value !== form.value.newPwd) {
          return callback(new Error("两次输入的密码不一致"));
        } else if (value === form.value.oldPwd) {
          return callback(new Error("新密码不能与旧密码一致"));
        } else {
          return callback();
        }
      }
    }
  ]
});
const cancel = () => {
  pwdDialogFormRef.value?.clearValidate();
  dialogVisible.value = false;
  form.value = {
    oldPwd: "",
    newPwd: "",
    confirmPwd: ""
  };
};
const commit = () => {
  pwdDialogFormRef.value?.validate(async valid => {
    if (valid) {
      loading.value = true;
      await userApi()
        .updatePwd({
          oldPwd: rsaEncrypt(form.value.oldPwd),
          newPwd: rsaEncrypt(form.value.newPwd)
        })
        .then(() => {
          loading.value = false;
          ElMessage.success("修改成功！");
          cancel();
        })
        .catch(() => (loading.value = false));
    }
  });
};
const dialogVisible = ref(false);
const openDialog = () => {
  dialogVisible.value = true;
};

defineExpose({ openDialog });
</script>
