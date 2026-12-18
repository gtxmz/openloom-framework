<template>
  <el-dialog
    v-model="state.dialog.show"
    :close-on-click-modal="false"
    :title="state.dialog.mode === 'add' ? '新增' : state.dialog.mode === 'update' ? '更新' : '查看'"
    destroy-on-close
    draggable
    width="860px"
  >
    <el-form ref="apiClientDialogFormRef" :model="state.form" :rules="rules" label-width="120px">
      <el-row :gutter="20" style="margin: 0">
        <el-col :span="12">
          <el-form-item label="名称" prop="name">
            <el-input v-model="state.form.name" :disabled="viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="不校验SSL" prop="ignoreSsl">
            <el-switch v-model="state.form.ignoreSsl" :disabled="viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="额外请求头" prop="headerMap">
            <HttpHeader v-model="state.form.headerMap" :disabled="viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="代理服务器" prop="proxyServer">
            <el-input v-model="state.form.proxyServer" :disabled="viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="端口" prop="proxyPort">
            <el-input-number v-model="state.form.proxyPort" :disabled="viewMode" :max="65535" :min="1" :step="1" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="账号" prop="proxyUsername">
            <el-input v-model="state.form.proxyUsername" :disabled="viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="密码" prop="proxyPassword">
            <el-input v-model="state.form.proxyPassword" :disabled="viewMode" type="password" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="连接超时(秒)" prop="connectTimeout">
            <el-input-number v-model="state.form.connectTimeout" :disabled="viewMode" :max="2147483" :min="0" :step="1" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="写超时(秒)" prop="writeTimeout">
            <el-input-number v-model="state.form.writeTimeout" :disabled="viewMode" :max="2147483" :min="0" :step="1" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="读超时(秒)" prop="readTimeout">
            <el-input-number v-model="state.form.readTimeout" :disabled="viewMode" :max="2147483" :min="0" :step="1" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="总超时(秒)" prop="callTimeout">
            <el-input-number v-model="state.form.callTimeout" :disabled="viewMode" :max="2147483" :min="0" :step="1" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="state.dialog.show = false">取 消</el-button>
        <el-button v-if="!viewMode" :loading="loading" type="primary" @click="submit()">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import HttpHeader from "@/components/HttpHeader/index.vue";
import { reactive, ref } from "vue";
import { ElMessage, FormInstance, FormRules } from "element-plus";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { deepClone } from "@/utils/dataUtil";
import { apiConfig } from "@/api/modules/system/apiconfig";

const apiClientDialogFormRef = ref<FormInstance>();
const loading = ref(false);
const viewMode = ref(true);
const [state, reset] = useResettableReactive<ApiClientDialogProps>({
  form: {
    id: "",
    name: "",
    headerMap: undefined,
    proxyServer: undefined,
    proxyPort: undefined,
    proxyUsername: undefined,
    proxyPassword: undefined,
    ignoreSsl: true,
    connectTimeout: 10,
    readTimeout: 120,
    writeTimeout: 120,
    callTimeout: 300
  },
  dialog: {
    show: false,
    mode: "add"
  }
});
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();
const rules = reactive<FormRules<ApiClient>>({
  name: [{ required: true, trigger: "blur" }],
  ignoreSsl: [{ required: true, trigger: "blur" }],
  proxyServer: [
    {
      required: false,
      trigger: "blur",
      validator: (_, value, callback) => {
        if (value) {
          let isV4IP =
            /^(\d{1,2}|1\d\d|2[0-4]\d|25[0-5])\.(\d{1,2}|1\d\d|2[0-4]\d|25[0-5])\.(\d{1,2}|1\d\d|2[0-4]\d|25[0-5])\.(\d{1,2}|1\d\d|2[0-4]\d|25[0-5])$/.test(
              value
            );
          let isV6IP =
            /^\s*((([0-9A-Fa-f]{1,4}:){7}([0-9A-Fa-f]{1,4}|:))|(([0-9A-Fa-f]{1,4}:){6}(:[0-9A-Fa-f]{1,4}|((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9A-Fa-f]{1,4}:){5}(((:[0-9A-Fa-f]{1,4}){1,2})|:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9A-Fa-f]{1,4}:){4}(((:[0-9A-Fa-f]{1,4}){1,3})|((:[0-9A-Fa-f]{1,4})?:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9A-Fa-f]{1,4}:){3}(((:[0-9A-Fa-f]{1,4}){1,4})|((:[0-9A-Fa-f]{1,4}){0,2}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9A-Fa-f]{1,4}:){2}(((:[0-9A-Fa-f]{1,4}){1,5})|((:[0-9A-Fa-f]{1,4}){0,3}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9A-Fa-f]{1,4}:)(((:[0-9A-Fa-f]{1,4}){1,6})|((:[0-9A-Fa-f]{1,4}){0,4}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(:(((:[0-9A-Fa-f]{1,4}){1,7})|((:[0-9A-Fa-f]{1,4}){0,5}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:)))(%.+)?\s*$/gm.test(
              value
            );
          let isUrl = /^(?!.*?\.-)((?!-)[A-Za-z0-9-]{1,63}(?<!-)\.)+[A-Za-z]{2,63}$/.test(value);
          if (!isV4IP && !isV6IP && !isUrl) {
            return callback(new Error("请填写正确的域名或IP地址"));
          }
        }
        return callback();
      }
    }
  ],
  proxyPort: [
    {
      required: false,
      type: "number",
      trigger: "blur",
      validator: (_, value, callback) => {
        if (state.form.proxyServer && !value) {
          return callback(new Error("请填写代理服务器端口"));
        }
        return callback();
      }
    }
  ],
  proxyUsername: [
    {
      required: false,
      trigger: "blur",
      validator: (_, value, callback) => {
        if (state.form.proxyPassword && !value) {
          return callback(new Error("请填写代理服务器用户名"));
        }
        return callback();
      }
    }
  ],
  connectTimeout: [{ required: true, type: "number", min: 0, max: 2147483, trigger: "blur" }],
  writeTimeout: [{ required: true, type: "number", min: 0, max: 2147483, trigger: "blur" }],
  readTimeout: [{ required: true, type: "number", min: 0, max: 2147483, trigger: "blur" }],
  callTimeout: [{ required: true, type: "number", min: 0, max: 2147483, trigger: "blur" }]
});

const acceptParams = (params: ApiClientDialogProps) => {
  viewMode.value = params.dialog.mode === "view";
  state.dialog.mode = params.dialog.mode;
  if (params.dialog.mode !== "add") {
    //params.form是响应式的，直接赋值给state.form会导致对话框中修改ProTable的数据
    state.form = deepClone(params.form);
  } else {
    reset();
    if (params.form !== ({} as ApiClient)) {
      Object.keys(params.form).forEach(key => {
        state.form[key] = deepClone(params.form[key]);
      });
    }
  }
  apiClientDialogFormRef.value?.clearValidate();
  state.dialog = params.dialog;
};
const submit = () => {
  loading.value = true;
  apiClientDialogFormRef.value?.validate(async valid => {
    if (valid) {
      if (!state.form.proxyServer) {
        state.form.proxyPort = undefined;
        state.form.proxyUsername = undefined;
        state.form.proxyPassword = undefined;
      }
      apiConfig()
        .addOrUpdateClient(state.form)
        .then(() => {
          ElMessage.success(`${state.form.id ? "更新" : "新增"}成功！`);
          state.dialog.show = false;
          emits("onDataChange");
          loading.value = false;
        })
        .catch(() => (loading.value = false));
    } else {
      loading.value = false;
    }
  });
};
defineExpose({
  acceptParams
});
</script>
<style lang="scss" scoped></style>
