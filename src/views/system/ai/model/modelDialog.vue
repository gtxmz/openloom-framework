<template>
  <el-dialog
    v-model="showDialog"
    :close-on-click-modal="false"
    :title="mode === 'add' ? '新增模型' : '编辑模型'"
    destroy-on-close
    draggable
    width="760px"
  >
    <el-form ref="modelFormRef" :model="state.form" :rules="rules" label-width="130px">
      <el-row :gutter="20" style="margin: 0">
        <el-col :span="12">
          <el-form-item label="模型名称" prop="name">
            <el-input v-model="state.form.name" clearable maxlength="100" placeholder="请输入模型名称" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="模型类型" prop="type">
            <el-select v-model="state.form.type" :disabled="mode === 'update'" placeholder="请选择模型类型">
              <el-option label="对话模型" value="DIALOG" />
              <el-option label="向量化模型" value="EMBEDDING" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="16">
          <el-form-item label="接口地址" prop="baseUrl">
            <el-input v-model="state.form.baseUrl" clearable maxlength="500" placeholder="OpenAI兼容基础地址，如https://api.openai.com/v1" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item prop="clientId">
            <template #label>
              <span class="icon-container">
                接口客户端
                <IconHelp>请求使用的代理/超时配置，留空使用内置默认客户端</IconHelp>
              </span>
            </template>
            <el-select v-model="state.form.clientId" clearable placeholder="默认">
              <el-option v-for="item in clientList" :key="item.id" :label="item.name" :value="item.id!" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="模型标识" prop="modelName">
            <el-input v-model="state.form.modelName" clearable maxlength="100" placeholder="如gpt-4o、text-embedding-3-small" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="调用密钥" prop="apiKey">
            <el-input
              v-model="state.form.apiKey"
              clearable
              maxlength="500"
              placeholder="留空表示不修改"
              show-password
              type="password"
            />
          </el-form-item>
        </el-col>
        <template v-if="isDialog">
          <el-col :span="24">
            <el-form-item prop="chatPath">
              <template #label>
                <span class="icon-container">
                  对话接口路径
                  <IconHelp>默认 /chat/completions</IconHelp>
                </span>
              </template>
              <el-input v-model="state.form.chatPath" clearable maxlength="200" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item prop="temperature">
              <template #label>
                <span class="icon-container">
                  采样温度
                  <IconHelp
                    :content="'控制回答的随机性。\n调大：输出更丰富多样、有创意，但容易发散跑偏。\n调小：输出更稳定严谨、聚焦，但可能刻板重复。\n知识问答建议 0.1~0.3，创意场景 0.7~1.0。'"
                  />
                </span>
              </template>
              <el-input-number v-model="state.form.temperature" :max="2" :min="0" :precision="2" :step="0.1" controls-position="right" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item prop="topP">
              <template #label>
                <span class="icon-container">
                  核采样
                  <IconHelp
                    :content="'控制候选词范围（累计概率阈值）。\n调大：用词更灵活多样。\n调小：只在高概率词中选，输出更聚焦稳定。\n知识问答建议 0.1~0.5，创意场景 0.9~1.0。\n一般与采样温度二选一调整即可。'"
                  />
                </span>
              </template>
              <el-input-number v-model="state.form.topP" :max="1" :min="0" :precision="2" :step="0.05" controls-position="right" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item prop="maxTokens">
              <template #label>
                <span class="icon-container">
                  最大token
                  <IconHelp
                    :content="'单次回答允许生成的最大长度。\n留空：不传该参数，由上游模型按其默认最大输出长度处理。\n调大：可容纳更长回答，但耗时与费用增加，超出模型上下文上限会报错。\n调小：长回答会被截断。'"
                  />
                </span>
              </template>
              <el-input-number v-model="state.form.maxTokens" :min="1" controls-position="right" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item prop="contextWindow">
              <template #label>
                <span class="icon-container">
                  上下文窗口
                  <IconHelp
                    :content="'模型单次可接收的最大上下文 token 数。\n用于展示上下文水位（已用占比），留空则不展示水位。\nAI 生成等需要工具调用的场景建议填写。'"
                  />
                </span>
              </template>
              <el-input-number v-model="state.form.contextWindow" :min="1" controls-position="right" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item prop="supportTools">
              <template #label>
                <span class="icon-container">
                  支持工具调用
                  <IconHelp
                    :content="'该模型是否能按 OpenAI 协议识别并返回工具调用（tool_calls）。\nAI 生成需要工具调用，未开启的模型不会出现在 AI 生成面板的模型列表中。\n不确定时可通过「测试」连通性验证，或先按不支持处理。'"
                  />
                </span>
              </template>
              <el-switch v-model="state.form.supportTools" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item prop="supportStream">
              <template #label>
                <span class="icon-container">
                  支持流式输出
                  <IconHelp
                    :content="'该模型是否支持流式返回（stream=true）。\nAI 生成按流式增量渲染输出，不支持流式的模型无法用于该能力。'"
                  />
                </span>
              </template>
              <el-switch v-model="state.form.supportStream" />
            </el-form-item>
          </el-col>
        </template>
        <template v-else>
          <el-col :span="12">
            <el-form-item prop="embeddingPath">
              <template #label>
                <span class="icon-container">
                  向量化路径
                  <IconHelp>默认 /embeddings</IconHelp>
                </span>
              </template>
              <el-input v-model="state.form.embeddingPath" clearable maxlength="200" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item prop="dim">
              <template #label>
                <span class="icon-container">
                  向量维度
                  <IconHelp
                    :content="'向量维度必须与模型实际输出一致，填错会导致知识库编码与检索异常。\n常见模型：text-embedding-3-small / text-embedding-ada-002 为 1536，text-embedding-3-large 为 3072，bge-m3 / bge-large-zh 为 1024，bge-base-zh 为 768。\n不确定时先填任意值点「测试」，将校验并提示模型实际输出维度。'"
                  />
                </span>
              </template>
              <el-input-number v-model="state.form.dim" :max="65536" :min="1" controls-position="right" style="width: 100%" />
            </el-form-item>
          </el-col>
        </template>
        <el-col :span="12">
          <el-form-item label="启用" prop="enabled">
            <el-switch v-model="state.form.enabled" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button :loading="testing" @click="onTest">测 试</el-button>
        <el-button @click="showDialog = false">取 消</el-button>
        <el-button :loading="loading" type="primary" @click="onSubmit">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, FormInstance, FormRules } from "element-plus";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { aiModelApi } from "@/api/modules/system/ai";
import { apiConfig } from "@/api/modules/system/apiconfig";
import IconHelp from "@/components/IconHelp/index.vue";

const modelFormRef = ref<FormInstance>();
const showDialog = ref(false);
const mode = ref<OpenDialogTypeWithoutView>("add");
const loading = ref(false);
const testing = ref(false);
const clientList = ref<SimpleApiClient[]>([]);
const isDialog = computed(() => state.form.type === "DIALOG");

const [state, reset] = useResettableReactive<{ form: AiModel }>({
  form: {
    id: undefined,
    name: "",
    type: "DIALOG",
    baseUrl: "",
    apiKey: undefined,
    modelName: "",
    chatPath: undefined,
    embeddingPath: undefined,
    dim: undefined,
    temperature: undefined,
    topP: undefined,
    maxTokens: undefined,
    contextWindow: undefined,
    supportTools: undefined,
    supportStream: undefined,
    clientId: undefined,
    enabled: true
  }
});
const rules = reactive<FormRules<AiModel>>({
  name: [{ required: true, message: "请输入模型名称", trigger: "blur" }],
  type: [{ required: true, message: "请选择模型类型", trigger: "change" }],
  baseUrl: [{ required: true, message: "请输入接口基础地址", trigger: "blur" }],
  modelName: [{ required: true, message: "请输入模型标识", trigger: "blur" }],
  dim: [
    {
      validator: (_rule, value, callback) => {
        if (state.form.type === "EMBEDDING" && (value === undefined || value === null)) {
          callback(new Error("向量化模型必须配置向量维度"));
        } else {
          callback();
        }
      },
      trigger: "blur"
    }
  ]
});
const emits = defineEmits<{ (e: "onDataChange"): void }>();

const acceptParams = async (dialogMode: OpenDialogTypeWithoutView, row?: AiModelVO) => {
  mode.value = dialogMode;
  showDialog.value = true;
  reset();
  if (dialogMode === "update" && row) {
    //列表数据不含全部字段，先用行数据回填再异步取详情补全（带防竞态判断）
    Object.assign(state.form, row);
    const { data } = await aiModelApi().getById(row.id);
    if (showDialog.value && state.form.id === data.id) {
      Object.assign(state.form, data);
    }
  }
  modelFormRef.value?.clearValidate();
};
//测试连通（未保存的密钥也可测试；编辑时密钥留空则由后端取库存密钥）
const onTest = async () => {
  testing.value = true;
  try {
    await aiModelApi().test({ ...state.form });
    ElMessage.success("连接成功");
  } catch (e) {
    /* 失败提示全局已弹 */
  }
  testing.value = false;
};
const onSubmit = () => {
  modelFormRef.value?.validate(async valid => {
    if (!valid) return;
    loading.value = true;
    try {
      if (mode.value === "add") {
        await aiModelApi().add(state.form);
      } else {
        await aiModelApi().update(state.form);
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
onMounted(async () => {
  const { data } = await apiConfig().getSimpleClientList();
  clientList.value = data;
});
defineExpose({ acceptParams });
</script>
<style lang="scss" scoped>
:deep(.el-input-number) {
  width: 100%;
}
</style>
