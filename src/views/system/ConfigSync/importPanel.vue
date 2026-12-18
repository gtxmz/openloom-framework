<!-- 正式区离线导入：上传同步包 → 预检 → 动态码确认执行 -->
<template>
  <div class="import-panel">
    <el-upload
      ref="uploadRef"
      accept=".json"
      :auto-upload="false"
      class="upload-box"
      drag
      :on-change="handleFileChange"
      :show-file-list="false"
    >
      <el-icon class="upload-icon"><UploadFilled /></el-icon>
      <div class="el-upload__text">将同步包文件拖到此处，或<em>点击选择</em></div>
      <template #tip>
        <div class="el-upload__tip">仅支持本功能导出的 .json 同步包（config-sync-*.json），上传后自动预检，不会立即写入</div>
      </template>
    </el-upload>

    <div v-if="fileName" class="file-line">
      <el-tag effect="plain" size="small" type="info">{{ fileName }}</el-tag>
      <el-button link type="primary" @click="resetAll">重新选择</el-button>
    </div>
    <p v-if="previewing && !preview" class="preview-loading">正在上传并预检，请稍候…</p>

    <el-alert
      v-if="preview && !preview.ok"
      :closable="false"
      description="存在阻断项（ID 冲突 / 依赖缺失 / 字典缺失 / 同步包缺少源侧清单），请补齐后重新导出同步包"
      show-icon
      title="预检未通过，禁止执行"
      type="error"
    />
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

    <previewTable v-if="preview" :items="preview.items" :max-height="360" v-loading="previewing" />

    <div v-if="preview && fileId" class="apply-bar">
      <span class="apply-label">动态码</span>
      <el-input-otp v-model="totpCode" :validator="isDigit" />
      <el-button :disabled="!preview.ok || totpCode.length !== 6" :loading="applying" type="primary" @click="doApply">
        确认执行
      </el-button>
      <span class="apply-tip">执行需校验您本人的登录令牌动态码</span>
    </div>

    <el-alert
      v-if="result"
      :closable="false"
      :title="result.message || '导入完成'"
      :type="result.success ? 'success' : 'error'"
      show-icon
    />
    <previewTable v-if="result" :items="result.items" :max-height="320" />
  </div>
</template>

<script lang="ts" setup>
import { ref } from "vue";
import { ElMessage, UploadFile, UploadInstance } from "element-plus";
import { UploadFilled } from "@element-plus/icons-vue";
import { configSyncApi } from "@/api/modules/system/configSync";
import previewTable from "./previewTable.vue";

const uploadRef = ref<UploadInstance>();
const fileId = ref("");
const fileName = ref("");
const preview = ref<ConfigSyncPreviewResult | null>(null);
const result = ref<ConfigSyncApplyResult | null>(null);
const totpCode = ref("");
const previewing = ref(false);
const applying = ref(false);

const isDigit = (char: string) => /\d/.test(char);

/** 选择文件后立即上传并预检（不落库，需动态码确认才执行） */
const handleFileChange = async (uploadFile: UploadFile) => {
  const raw = uploadFile.raw;
  if (!raw) return;
  const name = raw.name || "";
  if (!name.toLowerCase().endsWith(".json")) {
    ElMessage.warning("请选择本功能导出的 .json 同步包");
    resetAll();
    return;
  }
  resetAll();
  previewing.value = true;
  try {
    const { data } = await configSyncApi().uploadImport(raw);
    fileId.value = data;
    fileName.value = name;
    const res = await configSyncApi().importPreview(data);
    preview.value = res.data;
  } finally {
    previewing.value = false;
    uploadRef.value?.clearFiles();
  }
};

const doApply = async () => {
  if (applying.value || !fileId.value || totpCode.value.length !== 6) return;
  applying.value = true;
  try {
    const { data } = await configSyncApi().importApply(fileId.value, totpCode.value);
    result.value = data;
    ElMessage.success(data?.message || "导入完成！");
  } finally {
    applying.value = false;
  }
};

/** 清空本次导入状态（含已上传文件引用与动态码） */
const resetAll = () => {
  fileId.value = "";
  fileName.value = "";
  preview.value = null;
  result.value = null;
  totpCode.value = "";
};

defineExpose({ resetAll });
</script>

<style lang="scss" scoped>
.import-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.upload-box {
  :deep(.el-upload-dragger) {
    padding: 18px;
  }

  .upload-icon {
    font-size: 36px;
    color: var(--el-text-color-secondary);
  }
}

.file-line {
  display: flex;
  gap: 8px;
  align-items: center;
}

.apply-bar {
  display: flex;
  gap: 10px;
  align-items: center;
}
</style>
