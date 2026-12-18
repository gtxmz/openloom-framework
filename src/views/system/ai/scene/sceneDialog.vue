<template>
  <el-dialog
    v-model="showDialog"
    class="scene-config-dialog"
    :close-on-click-modal="false"
    destroy-on-close
    draggable
    top="6vh"
    width="860px"
  >
    <template #header>
      <div class="scene-dialog__header">
        <span class="scene-dialog__title">{{ mode === "add" ? "新增场景" : "编辑场景" }}</span>
        <el-tag
          v-if="mode === 'update' && state.form.version"
          :type="state.form.status === 'DRAFT' ? 'warning' : 'success'"
          size="small"
        >
          v{{ state.form.version }} · {{ state.form.status === "DRAFT" ? "草稿" : "已发布" }}
        </el-tag>
      </div>
    </template>
    <el-form ref="formRef" :model="state.form" :rules="rules" label-width="120px">
      <el-row :gutter="20" style="margin: 0">
        <el-col :span="12">
          <el-form-item prop="sceneKey">
            <template #label>
              <span class="icon-container">
                场景键
                <IconHelp
                  :content="'须与前端已注册的场景键一致（如 onlineComp、dyPage）。\n新增后不可修改；仅登记业务代码中已有的场景配置。'"
                />
              </span>
            </template>
            <el-select
              v-model="state.form.sceneKey"
              :disabled="mode === 'update'"
              filterable
              no-data-text="已注册场景均已建档，无可补建项"
              placeholder="选择已在代码中注册的场景"
            >
              <el-option
                v-for="option in sceneKeyOptions"
                :key="option.key"
                :label="option.label"
                :value="option.key"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="场景名称" prop="name">
            <el-input v-model="state.form.name" clearable maxlength="100" placeholder="展示在生成面板的标题" />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="场景说明" prop="description">
            <el-input v-model="state.form.description" clearable maxlength="500" placeholder="用途说明（可空）" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="默认模型" prop="modelId">
            <el-select v-model="state.form.modelId" filterable placeholder="请选择对话模型">
              <el-option v-for="model in dialogModels" :key="model.id" :label="model.name" :value="model.id!" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item prop="maxSteps">
            <template #label>
              <span class="icon-container">
                步数上限
                <IconHelp :content="'单次任务最多执行的步骤数，默认 1000，范围 1~5000。\n可在下方策略中按场景覆盖。'" />
              </span>
            </template>
            <el-input-number
              :max="5000"
              :min="1"
              :model-value="state.form.maxSteps ?? undefined"
              controls-position="right"
              @update:model-value="val => (state.form.maxSteps = val ?? null)"
            />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item prop="maxTokensPerRun">
            <template #label>
              <span class="icon-container">
                Token 上限
                <IconHelp :content="'单次任务的 token 上限，留空表示不限。\n输入与输出 token 合计超过该值时任务会终止。'" />
              </span>
            </template>
            <el-input-number
              :min="1"
              :model-value="state.form.maxTokensPerRun ?? undefined"
              controls-position="right"
              placeholder="不限"
              @update:model-value="val => (state.form.maxTokensPerRun = val ?? null)"
            />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="启用" prop="enabled">
            <el-switch v-model="state.form.enabled" />
          </el-form-item>
        </el-col>

        <el-col :span="24">
          <el-form-item>
            <template #label>
              <span class="icon-container">
                系统提示词
                <IconHelp
                  :content="'场景级生成约束。\n带【场景键@版本】标记：跟随代码升级自动刷新；不含标记：视为自定义，代码升级不会覆盖。'"
                />
              </span>
            </template>
            <div class="scene-dialog__prompt-head">
              <el-tag :type="promptFollowsCode ? 'success' : 'warning'" size="small">
                {{ promptFollowsCode ? "跟随代码版本" : "已自定义" }}
              </el-tag>
              <span v-if="sceneImpl?.promptVersion" class="scene-dialog__prompt-version">
                代码版本 v{{ sceneImpl.promptVersion }}
              </span>
              <span class="scene-dialog__spacer" />
              <el-button :disabled="!defaultPrompt" size="small" @click="restoreDefaultPrompt">恢复默认提示词</el-button>
            </div>
            <el-input
              v-model="state.form.systemPrompt"
              class="scene-dialog__prompt"
              :autosize="{ minRows: 8, maxRows: 16 }"
              placeholder="留空则跟随代码声明的提示词"
              resize="none"
              type="textarea"
            />
          </el-form-item>
        </el-col>

        <el-col :span="24">
          <el-form-item>
            <template #label>
              <span class="icon-container">
                工具白名单
                <IconHelp
                  :content="'从当前场景已注册的工具中勾选，空表示全部工具可用。\n未注册的 id 会保留在配置中但运行时被忽略。'"
                />
              </span>
            </template>
            <div class="scene-dialog__tools-wrap">
              <el-checkbox-group v-model="selectedTools" class="scene-dialog__tools">
                <el-checkbox v-for="tool in toolCatalog" :key="tool.id" :value="tool.id" class="scene-dialog__tool">
                  <div class="scene-dialog__tool-head">
                    <span class="scene-dialog__tool-id">{{ tool.id }}</span>
                    <span>{{ tool.title }}</span>
                    <el-tag v-if="tool.kind" size="small" type="info">{{ tool.kind }}</el-tag>
                  </div>
                  <div class="scene-dialog__tool-desc">{{ tool.description }}</div>
                </el-checkbox>
              </el-checkbox-group>
              <el-alert
                v-if="unknownToolIds.length"
                :closable="false"
                class="scene-dialog__tool-warning"
                show-icon
                type="warning"
              >
                以下工具未在当前场景注册，运行时会被忽略：{{ unknownToolIds.join("、") }}
              </el-alert>
              <el-alert
                v-else-if="state.form.sceneKey && !toolCatalog.length"
                :closable="false"
                class="scene-dialog__tool-warning"
                show-icon
                type="warning"
              >
                场景键「{{ state.form.sceneKey }}」尚未在前端注册，暂无工具目录；保存后该场景无法被生成引用。
              </el-alert>
            </div>
          </el-form-item>
        </el-col>

        <el-col :span="24">
          <el-form-item prop="policyJson">
            <template #label>
              <span class="icon-container">
                策略覆盖
                <IconHelp
                  :content="'JSON 对象，可空。支持 budget、timeouts、compaction 与 stuckFactor，未知键或越界值会被忽略并沿用默认值。\n预算：maxSteps 1~5000、maxTokens ≥1、contextWindow 1000~10000000。\n超时：heartbeatMs 1000~600000，modelMs/toolMs/validateMs 1000~86400000，runMs 60000~86400000。\n压缩：keepRecent 1~50，headChars 100~20000。\n疑似卡住阈值 = 心跳间隔 × stuckFactor（1.5~20，默认 3）。'"
                />
              </span>
            </template>
            <el-input
              v-model="state.form.policyJson"
              class="scene-dialog__policy"
              :autosize="{ minRows: 6, maxRows: 14 }"
              :placeholder="POLICY_PLACEHOLDER"
              resize="none"
              type="textarea"
              @blur="validatePolicy"
            />
          </el-form-item>
          <el-alert
            v-if="policyWarnings.length"
            :closable="false"
            class="scene-dialog__policy-warning"
            show-icon
            :type="policyFatal ? 'error' : 'warning'"
          >
            <div v-for="(warning, index) in policyWarnings" :key="index">{{ warning }}</div>
          </el-alert>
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
import { computed, reactive, ref, watch } from "vue";
import { ElMessage, type FormInstance, type FormRules } from "element-plus";
import IconHelp from "@/components/IconHelp/index.vue";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { aiGenApi, type AiSceneConfig } from "@/ai/api";
import { getScene, listScenes, listSceneTools } from "@/ai/core/registry";
import { parseScenePolicy } from "@/ai/core/policy";

interface SceneForm extends AiSceneConfig {
  sceneKey: string;
  name: string;
  modelId: string;
  systemPrompt: string;
  policyJson: string;
}

const POLICY_PLACEHOLDER = `{
  "version": 1,
  "timeouts": { "heartbeatMs": 15000, "modelMs": 120000, "runMs": 1800000 },
  "compaction": { "keepRecent": 6, "headChars": 200 },
  "stuckFactor": 3
}`;

const props = defineProps<{
  /** 全量模型列表（弹窗内按对话模型 + 启用过滤） */
  modelList: AiModelVO[];
}>();

const emits = defineEmits<{ (e: "onDataChange"): void }>();

const formRef = ref<FormInstance>();
const showDialog = ref(false);
const mode = ref<OpenDialogTypeWithoutView>("add");
const loading = ref(false);
const selectedTools = ref<string[]>([]);
const unknownToolIds = ref<string[]>([]);
const policyWarnings = ref<string[]>([]);
const policyFatal = ref(false);

const [state, reset] = useResettableReactive<{ form: SceneForm }>({
  form: {
    id: undefined,
    sceneKey: "",
    name: "",
    description: "",
    modelId: "",
    systemPrompt: "",
    maxSteps: 1000,
    maxTokensPerRun: null,
    toolWhitelist: "",
    policyJson: "",
    enabled: true
  }
});

const rules = reactive<FormRules<SceneForm>>({
  sceneKey: [
    { required: true, message: "请选择场景键", trigger: ["blur", "change"] },
    {
      pattern: /^[A-Za-z][\w-]*$/,
      message: "以字母开头，仅允许字母、数字、下划线与短横线",
      trigger: ["blur", "change"]
    }
  ],
  name: [{ required: true, message: "请输入场景名称", trigger: "blur" }],
  modelId: [{ required: true, message: "请选择默认模型", trigger: "change" }]
});

/** 仅对话模型且已启用 */
const dialogModels = computed(() => props.modelList.filter(model => model.type === "DIALOG" && model.enabled));

/** 已建档的场景键（用于只列出可补建的场景） */
const existingSceneKeys = ref<string[]>([]);

/** 新增 = 补建：只允许为已注册但尚无记录的场景建档，避免产生永远无法运行的记录 */
const addableScenes = computed(() => listScenes().filter(scene => !existingSceneKeys.value.includes(scene.key)));

const sceneKeyOptions = computed(() => {
  const options = addableScenes.value.map(scene => ({ key: scene.key, label: `${scene.title}（${scene.key}）` }));
  const current = state.form.sceneKey.trim();
  if (current && !options.some(option => option.key === current)) {
    const scene = getScene(current);
    options.unshift({ key: current, label: scene ? `${scene.title}（${current}）` : `${current}（未注册）` });
  }
  return options;
});

async function loadExistingSceneKeys() {
  try {
    const { data } = await aiGenApi().sceneList({ pageNum: 1, pageSize: 500 });
    existingSceneKeys.value = (data?.data ?? []).map(item => item.sceneKey).filter(Boolean);
  } catch {
    // 全局拦截器已提示；保留下拉可选项，保存时由后端唯一约束兜底
  }
}

/** 选中场景时用代码里的标题补默认名称，已填写的名称不覆盖 */
function applySceneDefaults(sceneKey: string) {
  const scene = getScene(sceneKey);
  if (scene && !state.form.name.trim()) {
    state.form.name = scene.title;
  }
}

/** 当前场景键对应的已注册场景（决定工具目录、提示词版本与恢复默认能力） */
const sceneImpl = computed(() => {
  const key = state.form.sceneKey.trim();
  return key ? getScene(key) : undefined;
});
const toolCatalog = computed(() => (sceneImpl.value ? listSceneTools(sceneImpl.value.key) : []));

const promptMarker = computed(() => `【${state.form.sceneKey.trim()}@`);
/** 空提示词或带【key@版本】标记的提示词跟随代码；其余视为用户自定义 */
const promptFollowsCode = computed(() => {
  const text = state.form.systemPrompt ?? "";
  return text === "" || text.includes(promptMarker.value);
});
const defaultPrompt = computed(() => sceneImpl.value?.describe?.() ?? "");

/** 勾选态与白名单字符串互转：未注册 id 原样保留，运行时由内核忽略 */
function syncToolsFromWhitelist() {
  const ids = (state.form.toolWhitelist ?? "")
    .split(",")
    .map(item => item.trim())
    .filter(Boolean);
  const known = new Set(toolCatalog.value.map(tool => tool.id));
  selectedTools.value = ids.filter(id => known.has(id));
  unknownToolIds.value = ids.filter(id => !known.has(id));
}

/** 新增模式下场景键变化会改变工具目录，重新按白名单对齐勾选态并补默认名称 */
watch(
  () => state.form.sceneKey,
  value => {
    if (mode.value === "add") {
      applySceneDefaults(value);
      syncToolsFromWhitelist();
    }
  }
);

function restoreDefaultPrompt() {
  if (!defaultPrompt.value) {
    ElMessage.warning("当前场景未在代码中声明默认提示词");
    return;
  }
  state.form.systemPrompt = defaultPrompt.value;
}

function validatePolicy() {
  const text = (state.form.policyJson ?? "").trim();
  if (!text) {
    policyWarnings.value = [];
    policyFatal.value = false;
    return;
  }
  const { warnings } = parseScenePolicy(text);
  policyWarnings.value = warnings;
  policyFatal.value = warnings.some(item => item.includes("无法解析") || item.includes("必须是 JSON 对象"));
}

const acceptParams = async (dialogMode: OpenDialogTypeWithoutView, row?: AiSceneConfig) => {
  mode.value = dialogMode;
  showDialog.value = true;
  reset();
  selectedTools.value = [];
  unknownToolIds.value = [];
  policyWarnings.value = [];
  policyFatal.value = false;
  if (dialogMode === "update" && row?.id) {
    // 列表不含提示词与策略，先取详情回填；更新接口为全字段覆盖，缺字段会被清空
    Object.assign(state.form, row);
    const { data } = await aiGenApi().sceneGet(row.id);
    if (showDialog.value && state.form.id === data.id) {
      Object.assign(state.form, data);
    }
    syncToolsFromWhitelist();
  } else {
    await loadExistingSceneKeys();
    // 仅剩一个待补建场景时直接选中，减少一次点击
    if (addableScenes.value.length === 1) {
      state.form.sceneKey = addableScenes.value[0].key;
    }
  }
  formRef.value?.clearValidate();
};

const onSubmit = () => {
  if (mode.value === "add") {
    const key = state.form.sceneKey.trim();
    if (!key || !getScene(key)) {
      ElMessage.warning("请选择已在代码中注册的场景，未注册的场景无法发起生成");
      return;
    }
  }
  validatePolicy();
  if (policyFatal.value) {
    ElMessage.warning("策略 JSON 无法解析，请修正后再保存");
    return;
  }
  formRef.value?.validate(async valid => {
    if (!valid) return;
    loading.value = true;
    try {
      const payload: AiSceneConfig = {
        ...state.form,
        toolWhitelist: [...selectedTools.value, ...unknownToolIds.value].join(",")
      };
      if (mode.value === "add") {
        await aiGenApi().sceneAdd(payload);
      } else {
        await aiGenApi().sceneUpdate(payload);
      }
      ElMessage.success(mode.value === "add" ? "添加成功" : "修改成功");
      emits("onDataChange");
      showDialog.value = false;
    } catch {
      // 全局拦截器已提示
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

.scene-dialog {
  &__header {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__title {
    font-size: 16px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__prompt-head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 6px;
  }

  &__prompt-version {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__spacer {
    flex: 1;
  }

  &__prompt {
    width: 100%;
  }

  &__tools-wrap {
    width: 100%;
    min-width: 0;
    max-width: 100%;
  }

  &__tools {
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 100%;
    min-width: 0;
    max-height: 240px;
    padding: 8px 10px;
    overflow-y: auto;
    border: 1px solid var(--el-border-color);
    border-radius: 4px;
  }

  &__tool {
    display: flex;
    width: 100%;
    min-width: 0;
    max-width: 100%;
    height: auto;
    margin-right: 0;
    padding: 4px 0;
    align-items: flex-start;
    white-space: normal;

    :deep(.el-checkbox__input) {
      flex-shrink: 0;
      margin-top: 1px;
    }

    :deep(.el-checkbox__label) {
      flex: 1;
      min-width: 0;
      max-width: 100%;
      white-space: normal;
      overflow-wrap: anywhere;
      word-break: break-word;
      line-height: 18px;
    }
  }

  &__tool-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  &__tool-id {
    font-family: var(--el-font-family);
    font-size: 12px;
    color: var(--el-color-primary);
    overflow-wrap: anywhere;
    word-break: break-word;
  }

  &__tool-desc {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    overflow-wrap: anywhere;
    word-break: break-word;
  }

  &__tool-warning,
  &__policy-warning {
    margin-top: 6px;
  }

  &__policy {
    width: 100%;
  }
}
</style>

<style lang="scss">
.scene-config-dialog {
  .el-dialog__body {
    max-height: calc(92vh - 180px);
    overflow-x: hidden;
    overflow-y: auto;
  }

  .el-form-item__content {
    min-width: 0;
  }
}
</style>
