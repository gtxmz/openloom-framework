<template>
  <el-dialog
    v-model="showDialog"
    :close-on-click-modal="false"
    :title="mode === 'add' ? '新增知识库' : '编辑知识库'"
    destroy-on-close
    draggable
    width="640px"
  >
    <el-alert
      v-if="mode === 'update'"
      title="修改向量化模型或分块参数后，库内已编码文档将自动重新编码"
      type="warning"
      :closable="false"
      show-icon
      class="mb12"
    />
    <el-form ref="kbFormRef" :model="state.form" :rules="rules" label-width="110px">
      <el-form-item label="知识库名称" prop="name">
        <el-input v-model="state.form.name" clearable maxlength="100" placeholder="请输入知识库名称" />
      </el-form-item>
      <el-form-item label="向量化模型" prop="embeddingModelId">
        <el-select v-model="state.form.embeddingModelId" placeholder="请选择向量化模型" style="width: 100%">
          <el-option v-for="item in modelList" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </el-form-item>
      <el-row :gutter="20" style="margin: 0">
        <el-col :span="12">
          <el-form-item prop="chunkSize">
            <template #label>
              <span class="icon-container">
                分块大小
                <IconHelp>文档分段的字符数，过小会影响语义完整性</IconHelp>
              </span>
            </template>
            <el-input-number
              v-model="state.form.chunkSize"
              :max="4000"
              :min="50"
              controls-position="right"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item prop="chunkOverlap">
            <template #label>
              <span class="icon-container">
                分块重叠
                <IconHelp>相邻分块的重叠字符数，用于保持上下文衔接，必须小于分块大小</IconHelp>
              </span>
            </template>
            <el-input-number
              v-model="state.form.chunkOverlap"
              :max="2000"
              :min="0"
              controls-position="right"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item label="知识库描述" prop="description">
        <el-input
          v-model="state.form.description"
          type="textarea"
          :rows="3"
          maxlength="500"
          placeholder="请输入知识库描述"
          show-word-limit
        />
      </el-form-item>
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
import { aiKbApi, aiModelApi } from "@/api/modules/system/ai";
import IconHelp from "@/components/IconHelp/index.vue";

const kbFormRef = ref<FormInstance>();
const showDialog = ref(false);
const mode = ref<OpenDialogTypeWithoutView>("add");
const loading = ref(false);
const modelList = ref<LabelValue[]>([]);

const [state, reset] = useResettableReactive<{ form: AiKb }>({
  form: {
    id: undefined,
    name: "",
    description: undefined,
    embeddingModelId: undefined,
    chunkSize: 500,
    chunkOverlap: 50
  }
});
const rules = reactive<FormRules<AiKb>>({
  name: [{ required: true, message: "请输入知识库名称", trigger: "blur" }],
  embeddingModelId: [{ required: true, message: "请选择向量化模型", trigger: "change" }],
  chunkSize: [{ required: true, message: "请输入分块大小", trigger: "blur" }],
  chunkOverlap: [
    { required: true, message: "请输入分块重叠字符数", trigger: "blur" },
    {
      validator: (_rule, value, callback) => {
        if (value !== undefined && value !== null && state.form.chunkSize !== undefined && value >= state.form.chunkSize) {
          callback(new Error("分块重叠字符数必须小于分块大小"));
        } else {
          callback();
        }
      },
      trigger: "blur"
    }
  ]
});
const emits = defineEmits<{ (e: "onDataChange"): void }>();

const acceptParams = async (dialogMode: OpenDialogTypeWithoutView, row?: AiKbVO) => {
  mode.value = dialogMode;
  showDialog.value = true;
  reset();
  if (dialogMode === "update" && row) {
    //列表数据不含全部字段，先用行数据回填再异步取详情补全（带防竞态判断）
    Object.assign(state.form, row);
    const { data } = await aiKbApi().getById(row.id);
    if (showDialog.value && state.form.id === data.id) {
      Object.assign(state.form, data);
    }
  }
  kbFormRef.value?.clearValidate();
  //每次打开都拉取，容纳过程中新增向量化模型的场景
  const { data } = await aiModelApi().getLabelValueList("EMBEDDING");
  modelList.value = data;
};
const onSubmit = () => {
  kbFormRef.value?.validate(async valid => {
    if (!valid) return;
    loading.value = true;
    try {
      if (mode.value === "add") {
        await aiKbApi().add(state.form);
      } else {
        await aiKbApi().update(state.form);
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
<style lang="scss" scoped></style>
