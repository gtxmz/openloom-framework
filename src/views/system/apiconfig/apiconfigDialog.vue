<template>
  <el-dialog
    v-model="state.dialog.show"
    :close-on-click-modal="false"
    :title="state.dialog.mode === 'add' ? '新增' : state.dialog.mode === 'update' ? '更新' : '查看'"
    destroy-on-close
    draggable
    style="--el-dialog-margin-top: 5vh"
    width="860px"
  >
    <el-scrollbar always style="height: 700px">
      <el-form ref="apiConfigDialogFormRef" :model="state.form" :rules="rules" label-width="100px">
        <el-row :gutter="20" style="margin: 0">
          <el-col :span="12">
            <el-form-item label="接口编码" prop="code">
              <el-input v-model="state.form.code" :disabled="viewMode || !state.form.deletable" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="接口名称" prop="name">
              <el-input v-model="state.form.name" :disabled="viewMode" />
            </el-form-item>
          </el-col>
          <el-col :span="16">
            <el-form-item label="接口地址" prop="url">
              <el-input v-model="state.form.url" :disabled="viewMode" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="请求方法" prop="method">
              <el-select v-model="state.form.method" :disabled="viewMode">
                <el-option v-for="item in methods" :key="item" :label="item" :value="item" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="16">
            <el-form-item label="请求头" prop="headerMap">
              <HttpHeader v-model="state.form.headerMap" :disabled="viewMode" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="客户端" prop="clientId">
              <el-select v-model="state.form.clientId" :disabled="viewMode">
                <el-option v-for="item in state.clientList" :key="item.id" :label="item.name" :value="item.id!" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item prop="script">
              <template #label>
                <span class="icon-container">
                  脚本
                  <IconHelp :enterable="true">
                    执行请求前调用，可以增加或修改请求内容
                    <br />
                    <a href="https://doc.sp.com/doc/38/" style="color: #4fa8f1" target="_blank">查看示例</a>
                  </IconHelp>
                </span>
              </template>
              <MonacoEditor v-model="state.form.script!" height="180" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="JsonPath" prop="jsonPath">
              <el-input v-model="state.form.jsonPath" :disabled="viewMode" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item prop="deletable">
              <template #label>
                <span class="icon-container"> 可删除<IconHelp>仅新建时可设置，创建完成后无法修改</IconHelp> </span>
              </template>
              <el-switch v-model="state.form.deletable" :disabled="viewMode || state.dialog.mode === 'update'" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item prop="resultAnalyzer">
              <template #label>
                <span class="icon-container">
                  结果分析
                  <IconHelp>
                    对请求结果进行分析，判定本次请求是否成功<br />
                    返回true或者false，不返回则默认为false<br />
                    可以是单行java表达式也可以是多行java脚本<br />
                    可直接使用的参数：<br />
                    result：JsonPath的分析结果（字符串，可能为null）<br />
                    body：请求响应中的body（字符串，可能为null）
                  </IconHelp>
                </span>
              </template>
              <MonacoEditor
                v-model="state.form.resultAnalyzer!"
                :disabled="viewMode"
                height="100"
                :completion-provider="resultAnalyzerContextProvider"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="重试间隔(秒)" prop="interval">
              <el-input-number v-model="state.form.interval" :disabled="viewMode" :min="0" :step="1" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="最大重试次数" prop="maxRetry">
              <el-input-number v-model="state.form.maxRetry" :disabled="viewMode" :min="0" :step="1" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item prop="timeout">
              <template #label>
                <span class="icon-container">
                  执行超时
                  <IconHelp>脚本执行超时时间（秒），超过即中断；留空按场景默认（3 秒）</IconHelp>
                </span>
              </template>
              <el-input-number v-model="state.form.timeout" :disabled="viewMode" :min="1" :max="86400" :step="1" placeholder="默认" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remarks">
              <el-input v-model="state.form.remarks" :disabled="viewMode" :rows="2" type="textarea" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
    </el-scrollbar>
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
import HttpHeader from "@/components/HttpHeader/index.vue";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import { createContextCompletionProvider } from "@/components/MonacoEditor/contextCompletion";
import { apiConfig } from "@/api/modules/system/apiconfig";
import IconHelp from "@/components/IconHelp/index.vue";

const apiConfigDialogFormRef = ref<FormInstance>();
const viewMode = ref(true);
/** 结果分析脚本补全：可直接使用的两个入参（见「结果分析」帮助说明） */
const resultAnalyzerContextProvider = createContextCompletionProvider([
  { insertText: "result", detail: "String", documentation: "JsonPath 的分析结果，可能为 null" },
  { insertText: "body", detail: "String", documentation: "请求响应中的 body，可能为 null" }
]);
const [state, reset] = useResettableReactive<ApiConfigDialogProps>({
  form: {
    id: "",
    code: "",
    name: "",
    remarks: undefined,
    url: "",
    method: "GET",
    script: undefined,
    headerMap: undefined,
    clientId: "",
    jsonPath: undefined,
    resultAnalyzer: undefined,
    interval: undefined,
    maxRetry: undefined,
    timeout: undefined,
    deletable: true
  },
  dialog: {
    show: false,
    mode: "add"
  },
  clientList: []
});
const loading = ref(false);
const methods = ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS", "TRACE"];
//表单验证规则
const rules = reactive<FormRules<ApiConfig>>({
  code: [{ required: true, trigger: "blur", min: 1, max: 50 }],
  name: [{ required: true, trigger: "blur" }],
  url: [{ required: true, type: "url", trigger: "blur" }],
  method: [{ required: true, trigger: "blur", type: "enum", enum: methods }],
  clientId: [{ required: true, trigger: "blur" }],
  deletable: [{ required: true, trigger: "blur" }]
});
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();
const acceptParams = (params: ApiConfigDialogProps) => {
  viewMode.value = params.dialog.mode === "view";
  state.dialog.mode = params.dialog.mode;
  if (params.dialog.mode !== "add") {
    //params.form是响应式的，直接赋值给state.form会导致对话框中修改ProTable的数据
    state.form = deepClone(params.form);
    state.clientList = deepClone(params.clientList);
  } else {
    reset();
    state.clientList = deepClone(params.clientList);
    if (params.form !== ({} as ApiConfig)) {
      Object.keys(params.form).forEach(key => {
        state.form[key] = deepClone(params.form[key]);
      });
    }
    if (state.clientList && state.clientList.length > 0) {
      state.form.clientId = state.clientList[0].id!;
    }
  }
  apiConfigDialogFormRef.value?.clearValidate();
  state.dialog = params.dialog;
};

const onSubmit = () => {
  loading.value = true;
  apiConfigDialogFormRef.value?.validate(async valid => {
    if (valid) {
      apiConfig()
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
defineExpose({
  acceptParams
});
</script>

<style lang="scss" scoped>
:deep(.el-cascader) {
  width: 100%;
}
:deep(.el-dialog.is-draggable) {
  display: flex;
  flex-direction: column;
  margin: auto !important;
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  max-height: calc(100% - 30px);
  max-width: calc(100% - 30px);
}
:deep(.el-dialog.el-dialog__body) {
  flex: 1;
  overflow: auto;
}
</style>
