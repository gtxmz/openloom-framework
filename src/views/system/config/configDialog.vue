<template>
  <el-dialog
    v-model="state.dialog.show"
    :close-on-click-modal="false"
    :title="state.dialog.mode === 'add' ? '新增' : state.dialog.mode === 'update' ? '更新' : '查看'"
    destroy-on-close
    draggable
    width="800px"
  >
    <el-scrollbar always height="500px">
      <el-form ref="configDialogFormRef" :model="state.form" :rules="rules" label-width="100px">
        <el-row>
          <el-col :span="12">
            <el-form-item label="参数名称" prop="name">
              <el-input v-model="state.form.name" :disabled="viewMode" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="分组" prop="group">
              <el-select
                v-model="state.form.group"
                allow-create
                clearable
                default-first-option
                filterable
                :disabled="viewMode"
                placeholder="留空归入未分组"
              >
                <el-option v-for="item in groupOptions" :key="item" :label="item" :value="item" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="参数键名" prop="key">
              <el-input v-model="state.form.key" :disabled="viewMode || !!state.form.id" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="参数值" prop="value">
              <el-input v-model="state.form.value" :disabled="viewMode" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="内置参数" prop="buildIn">
              <el-switch v-model="state.form.buildIn" :active-value="true" :inactive-value="false" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="排序" prop="maxPoolSize">
              <el-input-number v-model="state.form.sort" :disabled="viewMode" :max="9999990" :min="0" :step="10" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="控件类型" prop="controlType">
              <el-select v-model="state.form.controlType" :disabled="viewMode" @change="onControlTypeChange">
                <el-option v-for="item in controlTypes" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="16">
            <el-form-item label="下拉选项" prop="selectOptions">
              <SelectOption
                v-model="state.form.selectOptions!"
                :disabled="viewMode || (state.form.controlType !== 'SELECT' && state.form.controlType !== 'MULTIPLE_SELECT')"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="数值步长" prop="numberStep">
              <el-input-number
                v-model="state.form.numberStep"
                :disabled="state.form.controlType !== 'NUMBER' || viewMode"
                :max="9999999"
                :min="0"
                :step="1"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item prop="numberPrecision">
              <template #label>
                <span class="icon-container"> 数值精度<IconHelp>数字控件的值的精度(小数位数)</IconHelp> </span>
              </template>
              <el-input-number
                v-model="state.form.numberPrecision"
                :disabled="state.form.controlType !== 'NUMBER' || viewMode"
                :max="10"
                :min="0"
                :step="1"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="是否必填" prop="required">
              <el-switch v-model="state.form.required" :active-value="true" :disabled="viewMode" :inactive-value="false" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="数值最小值" prop="numberMin">
              <el-input-number v-model="state.form.numberMin" :disabled="state.form.controlType !== 'NUMBER' || viewMode" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="数值最大值" prop="numberMax">
              <el-input-number v-model="state.form.numberMax" :disabled="state.form.controlType !== 'NUMBER' || viewMode" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item prop="validate">
              <template #label>
                <span class="icon-container">
                  参数校验
                  <IconHelp :enterable="true">
                    若代码为单行，则按SnEL表达式执行，多行则按脚本执行
                    <br />返回值必须为布尔类型或者字符串<br />
                    <a
                      href="https://solon.noear.org/article/learn-solon-snel"
                      rel="noopener"
                      style="color: #4fa8f1"
                      target="_blank"
                      >SnEL文档</a
                    >&nbsp;&nbsp;<a
                      href="https://solon.noear.org/article/852"
                      rel="noopener"
                      style="color: #4fa8f1"
                      target="_blank"
                      >Liquor脚本文档</a
                    >
                    <br />返回值若为false，则表示校验失败但不提示具体的错误原因
                    <br />返回值为字符串时则表示校验失败，字符串内容为失败原因 <br />可直接使用的参数：key、name、value
                    <br />key:当前参数的键值(String) <br />name:当前参数的名称(String)
                    <br />value:当前参数的值，根据控件类型不同，其类型为：
                    <br />数字输入框：Double(带小数点时)、Long(不带小数点时) <br />开关：Boolean <br />下拉复选框：
                    ArrayList&lt;String&gt; <br />其他：String
                  </IconHelp>
                </span>
              </template>
              <MonacoEditor v-model="state.form.validate" :disabled="viewMode" height="200" :completion-provider="configValidateContextProvider" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item prop="remark">
              <template #label>
                <span class="icon-container">
                  说明
                  <IconHelp> 该内容将显示在参数名后面的帮助按钮的提示中 </IconHelp>
                </span>
              </template>
              <el-input v-model="state.form.remark" :disabled="viewMode" :rows="3" type="textarea" />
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
import { configApi } from "@/api/modules/system/config";
import IconHelp from "@/components/IconHelp/index.vue";
import SelectOption from "@/components/SelectOption/index.vue";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import { createContextCompletionProvider } from "@/components/MonacoEditor/contextCompletion";

const configDialogFormRef = ref<FormInstance>();
const viewMode = ref(true);
const groupOptions = ref<string[]>([]);
/**
 * 参数校验脚本补全
 * <p>与说明文案保持同一口径：返回 false 表示校验失败但不提示原因，返回字符串表示失败并以其为原因；
 * value 的实际类型随控件类型变化（数字输入框 Double/Long、开关 Boolean、下拉复选框 ArrayList&lt;String&gt;、其它 String）。</p>
 */
const configValidateContextProvider = createContextCompletionProvider([
  { insertText: "key", detail: "String", documentation: "当前参数的键值" },
  { insertText: "name", detail: "String", documentation: "当前参数的名称" },
  {
    insertText: "value",
    detail: "Object",
    documentation:
      "当前参数的值，类型随控件类型：数字输入框为 Double（带小数点）或 Long（不带小数点）、开关为 Boolean、下拉复选框为 ArrayList<String>、其它为 String"
  }
]);
const controlTypes = [
  {
    label: "文本输入框",
    value: "INPUT"
  },
  {
    label: "数字输入框",
    value: "NUMBER"
  },
  {
    label: "下拉单选框",
    value: "SELECT"
  },
  {
    label: "下拉复选框",
    value: "MULTIPLE_SELECT"
  },
  {
    label: "开关",
    value: "SWITCHER"
  },
  {
    label: "IP",
    value: "IP"
  }
];
const [state, reset] = useResettableReactive<ConfigDialogProps>(
  {
    form: {
      id: "",
      key: "",
      value: "",
      name: "",
      group: "",
      controlType: "INPUT",
      selectOptions: [],
      numberStep: undefined,
      numberPrecision: undefined,
      required: true,
      buildIn: false,
      remark: "",
      validate: "",
      sort: 1000
    },
    dialog: {
      show: false,
      mode: "add"
    }
  },
  false
);
const loading = ref(false);
const acceptParams = (params: ConfigDialogProps) => {
  viewMode.value = params.dialog.mode === "view";
  groupOptions.value = params.groupOptions ?? [];
  if (params.dialog.mode !== "add") {
    //params.form是响应式的，直接赋值给state.form会导致对话框中修改ProTable的数据
    state.form = deepClone(params.form);
  } else {
    reset();
  }
  if (!state.form.selectOptions) {
    state.form.selectOptions = [];
  }
  if (state.form.value && typeof state.form.value !== "string") {
    state.form.value = state.form.value.toString();
  }
  configDialogFormRef.value?.clearValidate();
  state.dialog = params.dialog;
};
//表单验证规则
const rules = reactive<FormRules<Config>>({
  key: [{ required: true, message: "参数键名不能为空", trigger: "blur" }],
  name: [{ required: true, message: "参数名称不能为空", trigger: "blur" }],
  buildIn: [{ required: true, message: "是否内置参数不能为空", trigger: "blur" }]
});
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();
const onControlTypeChange = (value: Config["controlType"]) => {
  if (value !== "NUMBER") {
    state.form.numberStep = undefined;
    state.form.numberPrecision = undefined;
    state.form.numberMin = undefined;
    state.form.numberMax = undefined;
  }
  if (value === "NUMBER") {
    state.form.numberStep = state.form.numberStep || 1;
    state.form.numberPrecision = state.form.numberPrecision || 0;
  }
  if (value !== "SELECT" && value !== "MULTIPLE_SELECT") {
    state.form.selectOptions = undefined;
  }
  if (value === "SELECT" || value === "MULTIPLE_SELECT") {
    state.form.selectOptions = state.form.selectOptions || [];
  }
  if (value === "SWITCHER") {
    state.form.required = true;
  }
};
const onSubmit = () => {
  loading.value = true;
  configDialogFormRef.value?.validate(async valid => {
    if (valid) {
      configApi()
        .addOrUpdate(state.form)
        .then(() => {
          ElMessage.success(`${state.form.id ? "更新" : "新增"}成功！`);
          state.dialog.show = false;
          loading.value = false;
          emits("onDataChange");
        })
        .catch(() => {
          loading.value = false;
        });
    } else {
      loading.value = false;
    }
  });
};

const getFlatResList = (list: SimpleTreeType[]) => {
  return list.flatMap(item => [item, ...(item.children ? getFlatResList(item.children) : [])]);
};
defineExpose({
  acceptParams
});
</script>
<style lang="scss" scoped></style>
