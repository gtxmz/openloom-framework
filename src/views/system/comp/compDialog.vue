<template>
  <el-dialog
    v-model="state.dialog.show"
    :close-on-click-modal="false"
    :title="state.dialog.mode === 'add' ? '新增' : state.dialog.mode === 'update' ? '更新' : '查看'"
    destroy-on-close
    draggable
    width="700px"
  >
    <el-form ref="compDialogFormRef" :model="state.form" :rules="rules" label-width="100px">
      <el-row :gutter="20" style="margin: 0">
        <el-col :span="12">
          <el-form-item prop="code">
            <template #label>
              <span class="icon-container">
                编码
                <IconHelp> 建议与SAP中的一致 </IconHelp>
              </span>
            </template>
            <el-input v-model="state.form.code" :disabled="viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="名称" prop="name">
            <el-input v-model="state.form.name" :disabled="viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="9">
          <el-form-item label="排序" prop="sort">
            <el-input-number v-model="state.form.sort" :disabled="viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="启用" prop="enable">
            <el-switch v-model="state.form.enable" :disabled="viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="9">
          <el-form-item label="域控端口" prop="domainServerPort">
            <el-input-number v-model="state.form.domainServerPort" :disabled="viewMode" :max="65535" :min="1" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="域控地址" prop="domainServer">
            <IpAddressInput v-model="state.form.domainServer" :disabled="viewMode" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="域账号前缀" prop="domainName">
            <el-input v-model="state.form.domainName" :disabled="viewMode" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item prop="domainUserName">
            <template #label>
              <span class="icon-container">
                域账号
                <IconHelp> 用于基于NTLM_V1协议的免密登录功能 </IconHelp>
              </span>
            </template>
            <el-input v-model="state.form.domainUserName" :disabled="viewMode" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="密码" prop="domainUserPwd">
            <el-input
              v-model="state.form.domainUserPwd"
              :disabled="viewMode"
              :placeholder="state.dialog.mode === 'add' ? '请输入密码' : '为空则不修改密码'"
              clearable
              show-password
              type="password"
            />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item prop="adssoUserInfoCode">
            <template #label>
              <span class="icon-container">
                用户查询
                <IconHelp> 域环境免密登录时需要回调查询用户信息<br />此处为外部接口配置中的编码 </IconHelp>
              </span>
            </template>
            <el-input v-model="state.form.adssoUserInfoCode" :disabled="viewMode" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="免密登录地址" prop="adssoUrl">
            <el-input v-model="state.form.adssoUrl" :disabled="viewMode" clearable />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="state.dialog.show = false">取 消</el-button>
        <el-button v-if="!viewMode" :loading="loading" type="primary" @click="onSubmit">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { reactive, ref } from "vue";
import { ElMessage, FormInstance, FormRules } from "element-plus";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { deepClone } from "@/utils/dataUtil";
import IconHelp from "@/components/IconHelp/index.vue";
import IpAddressInput from "@/components/IpAddressInput/index.vue";
import { companyApi } from "@/api/modules/system/company";

const compDialogFormRef = ref<FormInstance>();
const loading = ref(false);
const viewMode = ref(true);
const [state, reset] = useResettableReactive<CompanyDialogProps>({
  form: {
    id: "",
    code: "",
    name: "",
    sort: 10,
    enable: true,
    domainServer: "",
    domainServerPort: 389
  },
  dialog: {
    show: false,
    mode: "add"
  }
});
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();
//表单验证规则
const rules = reactive<FormRules<Company>>({
  code: [{ required: true, trigger: "change" }],
  name: [{ required: true, trigger: "change" }],
  sort: [{ required: true, trigger: "change" }],
  enable: [{ required: true, trigger: "change" }],
  domainServer: [
    {
      required: false,
      trigger: "change",
      validator: (_, value, callback) => {
        if (value) {
          if (!/^((25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(25[0-5]|2[0-4]\d|[01]?\d\d?)$/.test(value)) {
            callback(new Error("请输入正确的IP地址"));
          } else {
            callback();
          }
        } else {
          callback();
        }
      }
    }
  ],
  domainServerPort: [
    {
      required: false,
      trigger: "change",
      validator: (_, value, callback) => {
        if (value) {
          if (value < 1 || value > 65535) {
            callback(new Error("请输入正确的端口号"));
          } else {
            callback();
          }
        } else {
          if (state.form.domainServer) {
            callback(new Error("域控地址填写后端口号必填"));
          }
        }
        callback();
      }
    }
  ],
  domainName: [
    {
      required: false,
      trigger: "change",
      validator: (_, value, callback) => {
        if (!value && state.form.domainServer) {
          callback(new Error("域控地址填写后域账号前缀必填"));
        }
        callback();
      }
    }
  ],
  domainUserName: [
    {
      required: false,
      trigger: "change",
      validator: (_, value, callback) => {
        if (!value && state.form.domainServer) {
          callback(new Error("域控地址填写后域账号必填"));
        }
        callback();
      }
    }
  ],
  adssoUserInfoCode: [
    {
      required: false,
      trigger: "change",
      validator: (_, value, callback) => {
        if (!value && state.form.domainServer) {
          callback(new Error("域控地址填写后用户查询字段必填"));
        }
        callback();
      }
    }
  ],
  adssoUrl: [
    {
      required: false,
      trigger: "change"
      /*validator: (rule, value, callback) => {
        if (!value && state.form.domainServer) {
          callback(new Error("域控地址填写后adsso免密登录地址必填"));
        }
        callback();
      }*/
    }
  ]
});
const onSubmit = () => {
  loading.value = true;
  compDialogFormRef.value?.validate(async valid => {
    if (valid) {
      companyApi()
        .addOrUpdate(state.form)
        .then(() => {
          ElMessage.success(`${state.form.id ? "更新" : "新增"}成功！`);
          state.dialog.show = false;
          loading.value = false;
          emits("onDataChange");
        })
        .catch(() => (loading.value = false));
    } else {
      loading.value = false;
    }
  });
};
const acceptParams = (params: CompanyDialogProps) => {
  viewMode.value = params.dialog.mode === "view";
  state.dialog.mode = params.dialog.mode;
  if (params.dialog.mode !== "add") {
    //params.form是响应式的，直接赋值给state.form会导致对话框中修改ProTable的数据
    state.form = deepClone(params.form);
  } else {
    reset();
    if (params.form !== ({} as Company)) {
      Object.keys(params.form).forEach(key => {
        state.form[key] = deepClone(params.form[key]);
      });
    }
  }
  compDialogFormRef.value?.clearValidate();
  state.dialog = params.dialog;
};
defineExpose({
  acceptParams
});
</script>
<style lang="scss" scoped></style>
