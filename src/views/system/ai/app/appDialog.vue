<template>
  <el-dialog
    v-model="showDialog"
    :close-on-click-modal="false"
    :title="mode === 'add' ? '新增应用' : '编辑应用'"
    destroy-on-close
    draggable
    width="760px"
  >
    <el-form ref="appFormRef" :model="state.form" :rules="rules" label-width="110px">
      <el-row :gutter="20" style="margin: 0">
        <el-col :span="12">
          <el-form-item label="应用名称" prop="name">
            <el-input v-model="state.form.name" clearable maxlength="100" placeholder="请输入应用名称" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="对话模型" prop="modelId">
            <el-select v-model="state.form.modelId" placeholder="请选择对话模型">
              <el-option v-for="item in modelList" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="关联知识库" prop="kbIds">
            <el-select v-model="state.form.kbIds" clearable filterable multiple placeholder="请选择知识库（选择顺序即引用展示顺序）">
              <el-option v-for="item in kbList" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item prop="topK">
            <template #label>
              <span class="icon-container">
                检索条数
                <IconHelp>每次对话检索返回的知识片段条数</IconHelp>
              </span>
            </template>
            <el-input-number v-model="state.form.topK" :max="20" :min="1" controls-position="right" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item prop="scoreThreshold">
            <template #label>
              <span class="icon-container">
                相似度阈值
                <IconHelp>低于该相似度的知识片段将被过滤，留空不过滤</IconHelp>
              </span>
            </template>
            <el-input-number
              v-model="state.form.scoreThreshold"
              :max="1"
              :min="0"
              :precision="2"
              :step="0.05"
              controls-position="right"
            />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item prop="temperature">
            <template #label>
              <span class="icon-container">
                采样温度
                <IconHelp>留空使用对话模型配置的采样温度</IconHelp>
              </span>
            </template>
            <el-input-number
              v-model="state.form.temperature"
              :max="2"
              :min="0"
              :precision="2"
              :step="0.1"
              controls-position="right"
            />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="系统提示词" prop="systemPrompt">
            <el-input
              v-model="state.form.systemPrompt"
              type="textarea"
              :rows="4"
              maxlength="8000"
              placeholder="例如：你是一名专业的技术支持助手，请基于知识库内容回答用户问题"
            />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="应用描述" prop="description">
            <el-input
              v-model="state.form.description"
              type="textarea"
              :rows="2"
              maxlength="500"
              placeholder="请输入应用描述"
              show-word-limit
            />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="showDialog = false">取 消</el-button>
        <el-button :loading="loading" type="primary" @click="onSubmit">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { reactive, ref } from "vue";
import { ElMessage, FormInstance, FormRules } from "element-plus";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { aiAppApi, aiKbApi, aiModelApi } from "@/api/modules/system/ai";
import IconHelp from "@/components/IconHelp/index.vue";

const appFormRef = ref<FormInstance>();
const showDialog = ref(false);
const mode = ref<OpenDialogTypeWithoutView>("add");
const loading = ref(false);
const modelList = ref<LabelValue[]>([]);
const kbList = ref<LabelValue[]>([]);

const [state, reset] = useResettableReactive<{ form: AiApp }>({
  form: {
    id: undefined,
    name: "",
    description: undefined,
    modelId: undefined,
    systemPrompt: undefined,
    topK: 5,
    scoreThreshold: undefined,
    temperature: undefined,
    kbIds: []
  }
});
const rules = reactive<FormRules<AiApp>>({
  name: [{ required: true, message: "请输入应用名称", trigger: "blur" }],
  modelId: [{ required: true, message: "请选择对话模型", trigger: "change" }],
  topK: [{ required: true, message: "请输入检索条数", trigger: "blur" }]
});
const emits = defineEmits<{ (e: "onDataChange"): void }>();

const acceptParams = async (dialogMode: OpenDialogTypeWithoutView, row?: AiAppVO) => {
  mode.value = dialogMode;
  showDialog.value = true;
  reset();
  if (dialogMode === "update" && row) {
    //列表数据不含全部字段，先用行数据回填再异步取详情补全（带防竞态判断）
    Object.assign(state.form, row);
    const { data } = await aiAppApi().getById(row.id);
    if (showDialog.value && state.form.id === data.id) {
      Object.assign(state.form, data);
    }
  }
  appFormRef.value?.clearValidate();
  //每次打开都拉取，容纳过程中新增模型/知识库的场景
  const [{ data: models }, { data: kbs }] = await Promise.all([
    aiModelApi().getLabelValueList("DIALOG"),
    aiKbApi().getLabelValueList()
  ]);
  modelList.value = models;
  kbList.value = kbs;
};
const onSubmit = () => {
  appFormRef.value?.validate(async valid => {
    if (!valid) return;
    loading.value = true;
    try {
      if (mode.value === "add") {
        await aiAppApi().add(state.form);
      } else {
        await aiAppApi().update(state.form);
      }
      ElMessage.success(mode.value === "add" ? "添加成功" : "修改成功");
      emits("onDataChange");
      showDialog.value = false;
    } catch (e) {
      /* 失败提示全局已弹 */
    }
    loading.value = false;
  });
};
defineExpose({ acceptParams });
</script>
<style lang="scss" scoped>
:deep(.el-input-number) {
  width: 100%;
}
</style>
