<template>
  <el-dialog
    v-model="showDialog"
    :close-on-click-modal="false"
    :title="dialogTitle"
    destroy-on-close
    draggable
    width="680px"
  >
    <el-alert
      class="tip"
      :closable="false"
      show-icon
      title="驱动 JAR 会在服务进程内加载并执行，属于高风险操作，仅超级管理员可操作。"
      type="info"
    />
    <el-form ref="formRef" :disabled="mode === 'view'" :model="state.form" :rules="rules" label-width="100px">
      <el-form-item label="数据库类型" prop="configId">
        <el-select
          v-model="state.form.configId"
          :disabled="mode !== 'upload' || !!uploaded"
          placeholder="请选择数据库类型"
          style="width: 100%"
        >
          <el-option v-for="item in types" :key="item.id" :label="item.dbTypeName" :value="item.id" />
        </el-select>
      </el-form-item>
      <el-form-item label="驱动名称" prop="name">
        <el-input
          v-model="state.form.name"
          clearable
          maxlength="100"
          placeholder="同一数据库类型下唯一，如 mysql-connector-j-9.2"
        />
      </el-form-item>
      <el-form-item label="备注" prop="remark">
        <el-input v-model="state.form.remark" :rows="2" clearable maxlength="500" type="textarea" />
      </el-form-item>

      <el-form-item v-if="mode === 'upload' && !uploaded" label="驱动文件" required>
        <el-upload
          ref="uploadRef"
          :auto-upload="false"
          :limit="20"
          accept=".jar"
          class="upload-box"
          drag
          multiple
          :on-change="onFileChange"
          :on-exceed="onExceed"
          :on-remove="onFileRemove"
        >
          <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
          <div class="el-upload__text">拖拽 JAR 到此处，或<em>点击选择</em></div>
          <template #tip>
            <div class="el-upload__tip">主驱动包与依赖包一起上传；单文件不超过 40MB，合计不超过 100MB，最多 20 个</div>
          </template>
        </el-upload>
      </el-form-item>

      <el-form-item v-if="classOptions.length" label="驱动类" prop="driverClassName">
        <el-radio-group v-model="state.form.driverClassName" class="class-list">
          <el-radio v-for="name in classOptions" :key="name" :value="name">{{ name }}</el-radio>
        </el-radio-group>
      </el-form-item>

      <el-descriptions v-if="summary" :column="2" border class="summary" size="small">
        <el-descriptions-item label="文件数">{{ summary.fileCount ?? 0 }} 个</el-descriptions-item>
        <el-descriptions-item label="合计大小">{{ formatSize(summary.totalSize) }}</el-descriptions-item>
        <el-descriptions-item label="驱动版本">{{ summary.driverVersion || "--" }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ summary.createTime || "--" }}</el-descriptions-item>
        <el-descriptions-item label="SHA-256" :span="2">
          <span class="mono">{{ summary.checksum || "--" }}</span>
        </el-descriptions-item>
      </el-descriptions>

      <el-form-item v-if="mode !== 'upload' && state.detail?.files?.length" label="文件清单">
        <el-table :data="state.detail.files" border class="file-table" size="small">
          <el-table-column label="文件名" min-width="220" prop="fileName" show-overflow-tooltip />
          <el-table-column label="大小" width="100">
            <template #default="{ row }">{{ formatSize(row.fileSize) }}</template>
          </el-table-column>
          <el-table-column label="主包" width="70">
            <template #default="{ row }">{{ row.mainJar ? "是" : "-" }}</template>
          </el-table-column>
        </el-table>
      </el-form-item>

      <el-form-item v-if="mode !== 'upload'" label="启用">
        <el-switch v-model="state.form.enable" :active-value="true" :inactive-value="false" />
      </el-form-item>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="showDialog = false">取 消</el-button>
        <el-button
          v-if="mode === 'upload' && !uploaded"
          :disabled="!canUpload"
          :loading="uploading"
          type="primary"
          @click="onUpload"
        >
          上传并解析
        </el-button>
        <el-button v-if="mode === 'upload' && uploaded" :loading="saving" type="primary" @click="onSaveUploaded">
          保 存
        </el-button>
        <el-button v-if="mode === 'update'" :loading="saving" type="primary" @click="onSubmit">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { computed, ref } from "vue";
import { ElMessage, FormInstance, FormRules, UploadFile, UploadInstance, UploadRawFile, UploadUserFile } from "element-plus";
import { UploadFilled } from "@element-plus/icons-vue";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { jdbcDriverApi } from "@/api/modules/system/jdbcDriver";

type DialogMode = "upload" | "update" | "view";

const showDialog = ref(false);
const mode = ref<DialogMode>("upload");
const formRef = ref<FormInstance>();
const uploadRef = ref<UploadInstance>();
const fileList = ref<UploadUserFile[]>([]);
const uploading = ref(false);
const saving = ref(false);
/** 本次上传成功后由后端返回的驱动（含解析出的类名） */
const uploaded = ref<JdbcDriver>();
const types = ref<DataSourceConfig[]>([]);

const [state, reset] = useResettableReactive<{ form: JdbcDriver; detail?: JdbcDriver }>({
  form: { name: "", configId: "", driverClassName: "", classNames: [], enable: true },
  detail: undefined
});

const rules: FormRules<JdbcDriver> = {
  configId: [{ required: true, message: "请选择数据库类型", trigger: "change" }],
  name: [{ required: true, message: "驱动名称不能为空", trigger: "blur" }],
  driverClassName: [{ required: true, message: "请选择驱动类", trigger: "change" }]
};

const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();

const dialogTitle = computed(() => {
  if (mode.value === "upload") {
    return uploaded.value ? "上传驱动：确认驱动类" : "上传 JDBC 驱动";
  }
  return mode.value === "update" ? "编辑驱动" : "驱动详情";
});

const classOptions = computed(() => {
  const source = mode.value === "upload" ? uploaded.value : state.detail;
  return source?.classNames ?? [];
});

const summary = computed(() => (mode.value === "upload" ? uploaded.value : state.detail));

const canUpload = computed(() => !!state.form.configId && !!state.form.name?.trim() && fileList.value.length > 0);

const formatSize = (size?: string | number) => {
  const bytes = Number(size ?? 0);
  if (!bytes) {
    return "--";
  }
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(2)} KB`;
  }
  return `${bytes} 字节`;
};

const onFileChange = (_file: UploadFile, files: UploadFile[]) => {
  fileList.value = files;
};

const onFileRemove = (_file: UploadFile, files: UploadFile[]) => {
  fileList.value = files;
};

const onExceed = () => {
  ElMessage.warning("一次最多上传 20 个 JAR 文件");
};

const loadTypes = async () => {
  if (types.value.length) {
    return;
  }
  const res = await jdbcDriverApi().getTypes();
  types.value = res.data ?? [];
};

const onUpload = async () => {
  if (!state.form.configId) {
    ElMessage.warning("请选择数据库类型");
    return;
  }
  if (!state.form.name?.trim()) {
    ElMessage.warning("请输入驱动名称");
    return;
  }
  const files = fileList.value.map(item => item.raw).filter((item): item is UploadRawFile => !!item);
  if (!files.length) {
    ElMessage.warning("请选择驱动 JAR 文件");
    return;
  }
  uploading.value = true;
  try {
    const res = await jdbcDriverApi().upload(files, state.form.configId, state.form.name.trim(), state.form.remark);
    uploaded.value = res.data;
    state.form.id = res.data.id;
    state.form.driverClassName = res.data.driverClassName;
    state.form.classNames = res.data.classNames ?? [];
    ElMessage.success("上传解析成功，请确认默认驱动类");
    emits("onDataChange");
  } finally {
    uploading.value = false;
  }
};

const onSaveUploaded = async () => {
  if (!uploaded.value?.id) {
    return;
  }
  if (!state.form.name?.trim()) {
    ElMessage.warning("请输入驱动名称");
    return;
  }
  saving.value = true;
  try {
    await jdbcDriverApi().update({
      ...uploaded.value,
      name: state.form.name.trim(),
      remark: state.form.remark,
      driverClassName: state.form.driverClassName
    });
    ElMessage.success("保存成功");
    emits("onDataChange");
    showDialog.value = false;
  } finally {
    saving.value = false;
  }
};

const onSubmit = () => {
  formRef.value?.validate(async valid => {
    if (!valid || !state.form.id) {
      return;
    }
    saving.value = true;
    try {
      await jdbcDriverApi().update({ ...state.form, name: state.form.name.trim() });
      ElMessage.success("修改成功");
      emits("onDataChange");
      showDialog.value = false;
    } finally {
      saving.value = false;
    }
  });
};

const acceptParams = async (dialogMode: DialogMode, row?: JdbcDriver) => {
  mode.value = dialogMode;
  uploaded.value = undefined;
  fileList.value = [];
  reset();
  showDialog.value = true;
  await loadTypes();
  if (dialogMode === "upload" || !row?.id) {
    return;
  }
  try {
    const res = await jdbcDriverApi().detail(row.id);
    state.detail = res.data;
    state.form = {
      id: res.data.id,
      name: res.data.name,
      configId: res.data.configId,
      driverClassName: res.data.driverClassName,
      classNames: res.data.classNames ?? [],
      enable: res.data.enable ?? true,
      remark: res.data.remark
    };
  } catch {
    showDialog.value = false;
  }
};

defineExpose({
  acceptParams
});
</script>
<style lang="scss" scoped>
.tip {
  margin-bottom: 12px;
}

.upload-box {
  width: 100%;
}

.class-list {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  width: 100%;
  max-height: 220px;
  overflow-y: auto;

  :deep(.el-radio) {
    height: auto;
    margin-right: 0;
    white-space: normal;
  }

  :deep(.el-radio__label) {
    word-break: break-all;
  }
}

.summary {
  width: 100%;
  margin-bottom: 12px;
}

.file-table {
  width: 100%;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  word-break: break-all;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
