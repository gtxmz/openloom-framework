<!-- 同步弹窗：凭据认证 → 预检确认 → 执行结果（凭据只在内存使用，关闭即清空） -->
<template>
  <el-dialog v-model="visible" :close-on-click-modal="false" draggable title="同步到正式区" width="900px" @closed="onClosed">
    <el-steps :active="stepIndex" align-center finish-status="success" simple>
      <el-step title="凭据认证" />
      <el-step title="预检确认" />
      <el-step title="执行结果" />
    </el-steps>

    <div v-if="step === 'credential'" class="step-body">
      <credentialForm ref="credentialRef" :source-name="params.sourceName" @submit="doPreview" />
      <p class="form-tip">本次将同步 {{ params.entries.length }} 个入口对象（含依赖）到「{{ params.sourceName }}」。</p>
    </div>

    <div v-else-if="step === 'preview'" class="step-body">
      <el-alert v-if="stepError" :closable="false" :title="stepError" show-icon type="error" />
      <el-alert v-if="preview && !preview.ok" :closable="false" show-icon title="预检未通过" type="error">
        <div class="block-alert">
          <span>存在阻断项（ID 冲突 / 依赖缺失 / 字典缺失 / 同步包缺少源侧清单），请先处理后重新预检</span>
          <el-button link type="primary" @click="failedOnly = !failedOnly">
            {{ failedOnly ? "显示全部" : "只看未通过项" }}
          </el-button>
        </div>
      </el-alert>
      <el-alert
        v-for="(msg, index) in preview?.errors ?? []"
        :key="`err-${index}`"
        :closable="false"
        :title="msg"
        show-icon
        type="error"
      />
      <el-alert
        v-for="(msg, index) in preview?.warnings ?? []"
        :key="`warn-${index}`"
        :closable="false"
        :title="msg"
        show-icon
        type="warning"
      />
      <previewTable :errors="preview?.errors ?? []" :failed-only="failedOnly" :items="preview?.items ?? []" :max-height="380" />
    </div>

    <div v-else class="step-body">
      <el-alert v-if="stepError" :closable="false" :title="stepError" show-icon type="error" />
      <el-alert :closable="false" :title="result?.message || '同步完成'" :type="result?.success ? 'success' : 'error'" show-icon />
      <previewTable :items="result?.items ?? []" :max-height="360" />
    </div>

    <template #footer>
      <span class="dialog-footer">
        <template v-if="step === 'credential'">
          <el-button @click="visible = false">取消</el-button>
          <el-button :loading="busy" type="primary" @click="doPreview">预检</el-button>
        </template>
        <template v-else-if="step === 'preview'">
          <el-button :disabled="busy" @click="backToCredential">重新输入凭据</el-button>
          <el-button :disabled="!preview?.ok" :loading="busy" type="primary" @click="doExecute">确认执行</el-button>
        </template>
        <el-button v-else type="primary" @click="visible = false">关闭</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { computed, reactive, ref } from "vue";
import { configSyncApi } from "@/api/modules/system/configSync";
import credentialForm from "./credentialForm.vue";
import previewTable from "./previewTable.vue";

interface SyncDialogParams {
  sourceId: string;
  sourceName: string;
  entries: ConfigSyncItemRef[];
}

const visible = ref(false);
const busy = ref(false);
const step = ref<"credential" | "preview" | "result">("credential");
const params = reactive<SyncDialogParams>({ sourceId: "", sourceName: "", entries: [] });
const preview = ref<ConfigSyncPreviewResult | null>(null);
const result = ref<ConfigSyncApplyResult | null>(null);
/**
 * 预检时的请求快照：凭据表单在进入预检步骤后会被卸载，执行必须复用这份载荷
 */
const preparedRequest = ref<ConfigSyncRemoteRequest | null>(null);
/** 预检/结果步骤的错误提示（此时凭据表单不在，错误无处展示） */
const stepError = ref("");
/** 预检表格是否只显示未通过项（预检未通过时由顶部提示切换） */
const failedOnly = ref(false);
const credentialRef = ref<InstanceType<typeof credentialForm>>();

const stepIndex = computed(() => (step.value === "credential" ? 0 : step.value === "preview" ? 1 : 2));

/**
 * 打开弹窗
 *
 * @param data 目标环境与勾选对象
 */
const acceptParams = (data: SyncDialogParams) => {
  params.sourceId = data.sourceId;
  params.sourceName = data.sourceName;
  params.entries = data.entries;
  step.value = "credential";
  preview.value = null;
  result.value = null;
  preparedRequest.value = null;
  stepError.value = "";
  failedOnly.value = false;
  credentialRef.value?.reset();
  visible.value = true;
};

/** 组装请求：密码按登录同口径走 RSA 密文，密文随请求结束即丢弃 */
const buildRequest = (): ConfigSyncRemoteRequest => ({
  sourceId: params.sourceId,
  ...credentialRef.value!.payload(),
  entries: params.entries
});

/**
 * 失败处理：凭据阶段失败回表单并显示原因；预检/执行阶段失败留在当前步骤展示错误
 *
 * @param e       异常
 * @param toForm  是否回到凭据步骤重新输入
 */
const handleFailure = (e: any, toForm: boolean) => {
  const msg = e?.msg || "连接正式区失败，请检查目标环境地址与凭据";
  if (!toForm) {
    stepError.value = msg;
    return;
  }
  credentialRef.value?.setError(msg);
  credentialRef.value?.clearCode();
  step.value = "credential";
};

/** 回到凭据步骤重新输入（清掉上一次执行阶段的错误提示） */
const backToCredential = () => {
  stepError.value = "";
  step.value = "credential";
};

const doPreview = async () => {
  if (busy.value) return;
  if (!(await credentialRef.value?.validate())) return;
  busy.value = true;
  try {
    const request = buildRequest();
    const { data } = await configSyncApi().preview(request);
    // 表单即将被卸载，凭据载荷先留快照供执行阶段复用
    preparedRequest.value = request;
    preview.value = data;
    failedOnly.value = false;
    stepError.value = "";
    step.value = "preview";
  } catch (e: any) {
    handleFailure(e, true);
  } finally {
    busy.value = false;
  }
};

const doExecute = async () => {
  if (busy.value || !preview.value?.ok || !preparedRequest.value) return;
  busy.value = true;
  try {
    const { data } = await configSyncApi().execute(preparedRequest.value);
    result.value = data;
    stepError.value = "";
    step.value = "result";
  } catch (e: any) {
    handleFailure(e, false);
  } finally {
    busy.value = false;
  }
};

/** 关闭后清空凭据，避免残留在页面内存 */
const onClosed = () => {
  credentialRef.value?.reset();
  preview.value = null;
  result.value = null;
  preparedRequest.value = null;
  stepError.value = "";
  failedOnly.value = false;
};

defineExpose({ acceptParams });
</script>

<style lang="scss" scoped>
.step-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 16px;

  .form-tip {
    margin: 0;
    font-size: 12px;
    line-height: 18px;
    color: var(--el-text-color-secondary);
  }

  .block-alert {
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    line-height: 20px;
  }
}

.dialog-footer {
  text-align: right;
}
</style>
