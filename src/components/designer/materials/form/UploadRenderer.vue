<template>
  <!-- 紧凑模式：单行摘要 + 附件对话框 -->
  <template v-if="isCompact">
    <!-- 带表单标签 -->
    <el-form-item
      v-if="schema.input"
      :label-width="formLabelWidth"
      :prop="schema.field"
      :required="formRequired"
      :rules="formRules"
      :class="{ 'is-design': isDesign }"
      :style="style"
    >
      <template #label>
        <FormItemLabelRenderer
          :label-children="labelChildren"
          :has-label-children="hasLabelChildren"
          :label="formLabel"
          :form-size="formSize"
          :required="required"
          :mode="mode"
          :style="style"
          :show-label="showLabel"
          @update:label-children="onLabelChildrenUpdate"
        />
      </template>
      <div
        ref="compactRowRef"
        v-loading="loadingFileNames"
        class="compact-upload-row"
      >
        <el-icon v-if="compactNameSource.length > 0" class="compact-upload-icon"><Document /></el-icon>
        <span v-if="compactNameSource.length > 0" ref="compactNamesRef" class="compact-upload-names">
          <span
            v-for="item in compactVisibleNames"
            :key="item.id"
            class="compact-upload-name"
            :class="{ 'is-clickable': canPreview && !isDesign }"
            :title="item.fileName"
            @click.stop="handleCompactNameClick(item)"
          >
            <span class="compact-upload-name-text">{{ item.fileName }}</span>
            <el-icon
              v-if="canUploadOrDelete"
              class="compact-upload-name-remove"
              aria-label="删除"
              @click.stop="handleCompactRemove(item)"
            ><Close /></el-icon>
          </span>
        </span>
        <span
          v-if="compactHiddenCount > 0 || (measuring && compactNameSource.length > 0)"
          class="compact-upload-more"
          @click="openCompactDialog"
        >{{ compactMoreLabel }}</span>
        <el-upload
          v-if="isDesign || canUploadFile"
          class="compact-upload-trigger"
          :show-file-list="false"
          :file-list="fileList"
          :before-upload="beforeUpload"
          :http-request="uploadFile"
          :on-success="handleSuccess"
          :on-error="handleError"
          :on-exceed="handleExceed"
          :accept="componentProps.accept"
          :multiple="componentProps.multiple === true"
          :limit="limitNum"
          :disabled="!isDesign && !canUploadFile"
          v-on="eventHandlers"
        >
          <el-button link type="primary" :icon="Upload" aria-label="上传" :disabled="!isDesign && !canUploadFile" />
        </el-upload>
      </div>
    </el-form-item>
    <!-- 无表单标签 -->
    <div
      v-else
      ref="compactRowRef"
      v-loading="loadingFileNames"
      class="compact-upload-row"
      :class="{ 'is-design': isDesign }"
      :style="style"
    >
      <el-icon v-if="compactNameSource.length > 0" class="compact-upload-icon"><Document /></el-icon>
      <span v-if="compactNameSource.length > 0" ref="compactNamesRef" class="compact-upload-names">
        <span
          v-for="item in compactVisibleNames"
          :key="item.id"
          class="compact-upload-name"
          :class="{ 'is-clickable': canPreview && !isDesign }"
          :title="item.fileName"
          @click.stop="handleCompactNameClick(item)"
        >
          <span class="compact-upload-name-text">{{ item.fileName }}</span>
          <el-icon
            v-if="canUploadOrDelete"
            class="compact-upload-name-remove"
            aria-label="删除"
            @click.stop="handleCompactRemove(item)"
          ><Close /></el-icon>
        </span>
      </span>
      <span
        v-if="compactHiddenCount > 0 || (measuring && compactNameSource.length > 0)"
        class="compact-upload-more"
        @click="openCompactDialog"
      >{{ compactMoreLabel }}</span>
      <el-upload
        v-if="isDesign || canUploadFile"
        class="compact-upload-trigger"
        :show-file-list="false"
        :file-list="fileList"
        :before-upload="beforeUpload"
        :http-request="uploadFile"
        :on-success="handleSuccess"
        :on-error="handleError"
        :on-exceed="handleExceed"
        :accept="componentProps.accept"
        :multiple="componentProps.multiple === true"
        :limit="limitNum"
        :disabled="!isDesign && !canUploadFile"
        v-on="eventHandlers"
      >
        <el-button link type="primary" :icon="Upload" aria-label="上传" :disabled="!isDesign && !canUploadFile" />
      </el-upload>
    </div>
    <!-- 附件列表对话框 -->
    <el-dialog
      v-model="compactDialogVisible"
      title="附件"
      width="720px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="loadingFileNames" class="compact-upload-dialog-list">
        <div v-for="item in readonlyFileNames" :key="item.id" class="compact-upload-dialog-item">
          <el-icon class="compact-upload-dialog-icon"><Document /></el-icon>
          <span class="compact-upload-dialog-name" :title="item.fileName">{{ item.fileName }}</span>
          <div class="compact-upload-dialog-actions">
            <el-tooltip
              v-if="canPreviewOrDownload"
              :content="previewEnabled ? '预览' : PREVIEW_DISABLED_TIP"
              placement="top"
              :show-after="300"
              popper-class="upload-preview-tip-popper"
            >
              <!-- 禁用按钮自身不派发鼠标事件，需外层容器承载 tooltip 的 hover -->
              <span class="compact-upload-action">
                <el-button
                  link
                  type="primary"
                  :icon="View"
                  aria-label="预览"
                  :disabled="!previewEnabled"
                  @click="handleReadonlyPreview(item)"
                />
              </span>
            </el-tooltip>
            <el-tooltip v-if="canPreviewOrDownload" content="下载" placement="top" :show-after="300">
              <el-button link type="primary" :icon="Download" aria-label="下载" @click="handleDownload(item.id)" />
            </el-tooltip>
          </div>
          <span class="compact-upload-dialog-time">{{ formatUploadTime(item.createTime) }}</span>
          <span class="compact-upload-dialog-size">{{ formatFileSize(item.size) }}</span>
          <div class="compact-upload-dialog-remove">
            <el-tooltip v-if="canUploadOrDelete" content="删除" placement="top" :show-after="300">
              <el-button
                link
                type="danger"
                :icon="Delete"
                aria-label="删除"
                :loading="removingId === item.id"
                @click="handleCompactRemove(item)"
              />
            </el-tooltip>
          </div>
        </div>
        <el-empty
          v-if="!loadingFileNames && readonlyFileNames.length === 0"
          description="暂无附件"
          :image-size="72"
        />
      </div>
      <template #footer>
        <div class="compact-upload-dialog-footer">
          <el-upload
            :show-file-list="false"
            :file-list="fileList"
            :before-upload="beforeUpload"
            :http-request="uploadFile"
            :on-success="handleSuccess"
            :on-error="handleError"
            :on-exceed="handleExceed"
            :accept="componentProps.accept"
            :multiple="componentProps.multiple === true"
            :limit="limitNum"
            :disabled="!canUploadFile"
            v-on="eventHandlers"
          >
            <el-button type="primary" :disabled="!canUploadFile">上传</el-button>
          </el-upload>
          <el-button @click="compactDialogVisible = false">关闭</el-button>
        </div>
      </template>
    </el-dialog>
  </template>
  <!-- 普通模式 -->
  <template v-else>
  <!-- 正常/禁用模式（带表单标签） -->
  <el-form-item
    v-if="schema.input && canEditFiles"
    :label-width="formLabelWidth"
    :prop="schema.field"
    :required="formRequired"
    :rules="formRules"
    :class="{ 'is-design': isDesign }"
    :style="style"
  >
    <template #label>
      <FormItemLabelRenderer
        :label-children="labelChildren"
        :has-label-children="hasLabelChildren"
        :label="formLabel"
        :form-size="formSize"
        :required="required"
        :mode="mode"
        :style="style"
        :show-label="showLabel"
        @update:label-children="onLabelChildrenUpdate"
      />
    </template>
    <el-upload
      ref="uploadRef"
      v-bind="uploadProps"
      v-on="eventHandlers"
      class="upload-inline"
      :file-list="fileList"
      :before-upload="beforeUpload"
      :on-preview="handlePreview"
      :on-success="handleSuccess"
      :on-error="handleError"
      :before-remove="beforeRemove"
      :on-exceed="handleExceed"
      :http-request="uploadFile"
    >
      <el-button type="primary" plain>点击上传</el-button>
      <template #tip>
        <div v-if="schema.props?.tip" class="el-upload__tip">{{ schema.props.tip }}</div>
      </template>
    </el-upload>
  </el-form-item>
  <!-- 只读/禁用模式（带表单标签） -->
  <el-form-item
    v-else-if="schema.input"
    :label-width="formLabelWidth"
    :prop="schema.field"
    :class="{ 'is-design': isDesign }"
    :style="style"
  >
    <template #label>
      <FormItemLabelRenderer
        :label-children="labelChildren"
        :has-label-children="hasLabelChildren"
        :label="formLabel"
        :form-size="formSize"
        :required="required"
        :mode="mode"
        :style="style"
        :show-label="showLabel"
        @update:label-children="onLabelChildrenUpdate"
      />
    </template>
    <div v-loading="loadingFileNames" :class="fileListClasses">
      <div v-for="item in readonlyFileNames" :key="item.id" class="readonly-file-item">
        <el-link v-if="canPreview" underline="never" @click="handleReadonlyPreview(item)">
          {{ item.fileName }}
        </el-link>
        <span v-else class="readonly-file-name">{{ item.fileName }}</span>
        <el-button v-if="canPreviewOrDownload" link type="primary" @click="handleDownload(item.id)">
          <el-icon><Download /></el-icon>
        </el-button>
      </div>
      <span v-if="!loadingFileNames && readonlyFileNames.length === 0" class="readonly-empty">暂无文件</span>
    </div>
  </el-form-item>
  <!-- 正常/禁用模式（无表单标签） -->
  <el-upload
    v-else-if="canEditFiles"
    ref="uploadRef"
    v-bind="uploadProps"
    v-on="eventHandlers"
    class="upload-inline"
    :class="{ 'is-design': isDesign }"
    :style="style"
    :file-list="fileList"
    :before-upload="beforeUpload"
    :on-preview="handlePreview"
    :on-success="handleSuccess"
    :on-error="handleError"
    :before-remove="beforeRemove"
    :on-exceed="handleExceed"
    :http-request="uploadFile"
  >
    <el-button type="primary" plain>点击上传</el-button>
    <template #tip>
      <div v-if="schema.props?.tip" class="el-upload__tip">{{ schema.props.tip }}</div>
    </template>
  </el-upload>
  <!-- 只读/禁用模式（无表单标签） -->
  <div v-else v-loading="loadingFileNames" :class="{ ...fileListClasses, 'is-design': isDesign }">
    <div v-for="item in readonlyFileNames" :key="item.id" class="readonly-file-item">
      <el-link v-if="canPreview" underline="never" @click="handleReadonlyPreview(item)">
        {{ item.fileName }}
      </el-link>
      <span v-else class="readonly-file-name">{{ item.fileName }}</span>
      <el-button v-if="canPreviewOrDownload" link type="primary" @click="handleDownload(item.id)">
        <el-icon><Download /></el-icon>
      </el-button>
    </div>
    <span v-if="!loadingFileNames && readonlyFileNames.length === 0" class="readonly-empty">暂无文件</span>
  </div>
  </template>
  <!-- 图片预览 -->
  <el-image-viewer
    v-if="previewVisible"
    :url-list="previewUrls"
    :initial-index="previewIndex"
    teleported
    @close="previewVisible = false"
  />
  <!-- 非图片文件的站内预览 -->
  <FilePreviewDialog
    v-model="documentPreviewVisible"
    :url="documentPreviewUrl"
    :file-name="documentPreviewName"
    :download-url="documentPreviewDownloadUrl"
  />
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ElMessage, ElMessageBox, UploadUserFile } from "element-plus";
import { Close, Delete, Document, Download, Upload, View } from "@element-plus/icons-vue";
import dayjs from "dayjs";
import type { UploadFile, UploadRawFile, UploadRequestOptions } from "element-plus";
import type { ComponentSchema } from "../../types";
import { useFormItem } from "../useFormItem";
import FormItemLabelRenderer from "../FormItemLabelRenderer.vue";
import http from "@/api/index";
import { getSharePageId, withShareQuery } from "@/utils/shareContext";
import { useUploadContextRef } from "@/components/designer/hooks/useUploadContext";
import { useFileRegistry } from "@/components/designer/hooks/useFileRegistry";
import { buildFileUrl, buildFileContextHeaders } from "@/utils/fileContext";
import { isPreviewEnabled, fetchPreviewUrl, PREVIEW_DISABLED_TIP } from "@/utils/filePreview";
import FilePreviewDialog from "./FilePreviewDialog.vue";

const props = withDefaults(
  defineProps<{
    schema: ComponentSchema;
    mode?: "design" | "preview" | "render";
    modelValue?: any;
    eventHandlers?: Record<string, (...args: any[]) => void>;
    style?: Record<string, any>;
  }>(),
  {
    modelValue: ""
  }
);

const emit = defineEmits(["update:modelValue"]);

const {
  formLabel,
  formLabelWidth,
  formSize,
  required,
  formRequired,
  formRules,
  componentProps,
  labelChildren,
  hasLabelChildren,
  onLabelChildrenUpdate,
  showLabel
} = useFormItem(() => props.schema);

const uploadRef = ref();

/** 当前文件上传上下文（工作流/业务数据/页面）；无上下文时上传下载被阻断 */
const uploadContext = useUploadContextRef();
const hasUploadContext = computed(() => !!uploadContext.value);
/**
 * 是否可查询文件元信息：有上传上下文或处于分享页（后端按 sharePageId 识别上下文）。
 * 两者都没有时后端必然拒绝，直接按文件ID兜底，避免裸请求触发全局错误弹窗。
 */
const canQueryFileMeta = computed(() => !!uploadContext.value || !!getSharePageId());
/** 表单级文件登记表：用于区分「既有附件」与「本次会话新上传」；无 PageRenderer 的独立场景为 null */
const fileRegistry = useFileRegistry();

/** 是否为只读或禁用模式（设计态也响应，以展示样式差异） */
const isReadonlyOrDisabled = computed(() => {
  return componentProps.value.readonly === true || componentProps.value.disabled === true;
});

/** 上下文是否标记只读（业务列表单元格等展示位置）：仍可预览/下载，不可上传/删除 */
const isReadonlyContext = computed(() => uploadContext.value?.readonly === true);

/** 是否可编辑：字段可写且上下文未标记只读；普通模式的模板分支据此切换可上传/只读展示 */
const canEditFiles = computed(() => !isReadonlyOrDisabled.value && !isReadonlyContext.value);

/** 设计模式：禁用交互（画布仅展示样式，点击用于选中组件，不弹出文件选择框） */
const isDesign = computed(() => props.mode === "design");

/** 是否为禁用模式（用于样式区分） */
const isDisabledOnly = computed(() => {
  return componentProps.value.disabled === true && componentProps.value.readonly !== true;
});

/** 禁用模式下禁止预览与下载；无文件上下文时同样禁止（前后端均需受控） */
const isInteractionDisabled = computed(() => {
  return componentProps.value.disabled === true;
});
const canPreviewOrDownload = computed(() => !isInteractionDisabled.value && hasUploadContext.value);

/** 在线预览是否已启用（后端两项配置齐全时为 true）；未启用时预览入口置灰并说明原因，不隐藏 */
const previewEnabled = ref(false);
if (!isDesign.value) {
  void isPreviewEnabled().then(val => {
    previewEnabled.value = val;
  });
}
const canPreview = computed(() => canPreviewOrDownload.value && previewEnabled.value);

/** 非图片文件的站内预览弹窗状态 */
const documentPreviewVisible = ref(false);
const documentPreviewUrl = ref("");
const documentPreviewName = ref("");
const documentPreviewDownloadUrl = ref("");

/** 打开非图片文件的站内预览：地址由后端在通过读取权限校验后构造，前端不参与拼接 */
async function openDocumentPreview(item: { id: string; fileName: string }) {
  if (isDesign.value || !canPreviewOrDownload.value) return;
  if (!previewEnabled.value) {
    ElMessage.warning(PREVIEW_DISABLED_TIP);
    return;
  }
  try {
    documentPreviewUrl.value = await fetchPreviewUrl(item.id, uploadContext.value, "pc");
    documentPreviewName.value = item.fileName;
    documentPreviewDownloadUrl.value = buildFileUrl(
      `${componentProps.value.previewAction || "/api/common/file"}?id=${encodeURIComponent(item.id)}&&attachment=true`,
      uploadContext.value
    );
    documentPreviewVisible.value = true;
  } catch {
    ElMessage.error("获取文件预览地址失败，请重试");
  }
}

/** 紧凑模式：单行摘要 + 弹窗展示全量文件 */
const isCompact = computed(() => componentProps.value.compactMode === true);

/** 只读/禁用模式下的文件列表样式类 */
const fileListClasses = computed(() => ({
  "readonly-file-list": isReadonlyOrDisabled.value || isReadonlyContext.value,
  "disabled-file-list": isDisabledOnly.value
}));

/** 文件元信息（紧凑模式弹窗展示名称、大小、上传时间） */
interface CompactFileItem {
  id: string;
  fileName: string;
  size?: number | string;
  createTime?: string;
}

/** 只读模式下的文件名列表和加载状态 */
const loadingFileNames = ref(false);
const readonlyFileNames = ref<CompactFileItem[]>([]);
/** 跟踪已处理的 ID，防止 emitValue 触发重复查询 */
let lastProcessedIds = "";

function abort(file?: any) {
  uploadRef.value?.abort(file);
}
function submit() {
  uploadRef.value?.submit();
}
function clearFiles() {
  fileList.value = [];
  uploadingFiles.length = 0;
  uploadRef.value?.clearFiles();
  emitValue();
}

defineExpose({ abort, submit, clearFiles });

/** 最大上传数量 */
const limitNum = computed(() => componentProps.value.limit ?? 3);

/** 紧凑模式弹窗显隐 */
const compactDialogVisible = ref(false);
/** 紧凑模式正在删除的文件 ID（防重复提交） */
const removingId = ref("");
/** 上传/删除：字段可写、存在上传上下文且上下文未标记只读 */
const canUploadOrDelete = computed(
  () => !isReadonlyOrDisabled.value && hasUploadContext.value && !uploadContext.value?.readonly && !isDesign.value
);
/** 上传：在可写基础上未达到数量上限 */
const canUploadFile = computed(() => canUploadOrDelete.value && readonlyFileNames.value.length < limitNum.value);

/** 紧凑单行展示的数据源：设计态用示例数据，运行态取文件元信息 */
const compactNameSource = computed<CompactFileItem[]>(() => {
  if (isDesign.value) {
    return [
      { id: "design-1", fileName: "示例文件.pdf" },
      { id: "design-2", fileName: "示例文件二.docx" },
      { id: "design-3", fileName: "示例文件三.xlsx" }
    ];
  }
  return readonlyFileNames.value;
});

/** 单行实际渲染的名称数量（Infinity 表示全量渲染以便测量） */
const visibleCount = ref(Number.POSITIVE_INFINITY);
const compactVisibleNames = computed(() => compactNameSource.value.slice(0, visibleCount.value));
/** 剩余未显示数量，全部显示时为 0 */
const compactHiddenCount = computed(() =>
  Math.max(0, compactNameSource.value.length - compactVisibleNames.value.length)
);
/** 测量阶段用总数占位，保证「更多」不因文案宽度变化导致再次溢出 */
const measuring = ref(false);
const compactMoreLabel = computed(
  () => `更多(${compactHiddenCount.value > 0 ? compactHiddenCount.value : compactNameSource.value.length})`
);

/** 单行容器与名称容器（宽度测量与尺寸观察） */
const compactRowRef = ref<HTMLElement>();
const compactNamesRef = ref<HTMLElement>();

let measureSeq = 0;
/** 先全量渲染再按真实布局测量，放不下的收起；在微任务内完成，不会出现可见闪烁 */
async function refreshVisibleCount() {
  const seq = ++measureSeq;
  measuring.value = true;
  visibleCount.value = Number.POSITIVE_INFINITY;
  await nextTick();
  if (seq !== measureSeq) return;
  const box = compactNamesRef.value;
  if (box) {
    const right = box.getBoundingClientRect().right + 0.5;
    let count = 0;
    for (const el of Array.from(box.querySelectorAll<HTMLElement>(".compact-upload-name"))) {
      if (el.getBoundingClientRect().right <= right) count++;
      else break;
    }
    // 极窄容器下至少保留一个名称（自身以省略号收尾）
    visibleCount.value = Math.max(1, count);
  }
  measuring.value = false;
}

let rowResizeObserver: ResizeObserver | null = null;

function disconnectRowResize() {
  rowResizeObserver?.disconnect();
  rowResizeObserver = null;
}

function bindRowResize() {
  disconnectRowResize();
  const row = compactRowRef.value;
  if (!row) return;
  rowResizeObserver = new ResizeObserver(() => {
    void refreshVisibleCount();
  });
  rowResizeObserver.observe(row);
  void refreshVisibleCount();
}

onMounted(() => {
  if (isCompact.value) bindRowResize();
});

watch(isCompact, async val => {
  if (!val) {
    disconnectRowResize();
    return;
  }
  await nextTick();
  bindRowResize();
});

watch(compactNameSource, () => {
  if (isCompact.value) void refreshVisibleCount();
});

/** 行内上传按钮显隐会改变名称容器宽度（行宽不变），需手动触发重测 */
const showRowUpload = computed(() => isDesign.value || canUploadFile.value);
watch(showRowUpload, async () => {
  if (!isCompact.value) return;
  await nextTick();
  void refreshVisibleCount();
});

function openCompactDialog() {
  if (isDesign.value) return;
  compactDialogVisible.value = true;
}

/** 紧凑模式：点击文件名预览（图片走图片查看器，其他文件走站内预览弹窗） */
function handleCompactNameClick(item: CompactFileItem) {
  if (isDesign.value || !canPreviewOrDownload.value) return;
  handleReadonlyPreview(item);
}

/** 文件列表（UploadUserFile 对象），与 modelValue（URL 字符串/数组）分离 */
const fileList = ref<UploadUserFile[]>([]);
const idList = ref<{ id: string; uid: number }[]>([]);

/** 从 modelValue 初始化文件信息，支持 setValue 和 readonly/disabled 切换动态更新 */
watch(
  [() => props.modelValue, isReadonlyOrDisabled],
  async ([val], [oldVal, oldMode]) => {
    if (props.mode === "design") return;
    if (!val) {
      // 空值清空所有列表
      readonlyFileNames.value = [];
      fileList.value = [];
      idList.value = [];
      lastProcessedIds = "";
      return;
    }
    const ids: string[] = Array.isArray(val) ? val.filter(Boolean) : [val];
    // 登记表单当前引用的附件：删除时只改表单值，保存成功后再由后端按差异清理
    // 只读上下文（列表单元格）不登记：避免页面级清理逻辑把展示中的附件误判为已移除
    if (!isReadonlyContext.value) fileRegistry?.register(ids);
    const key = JSON.stringify([...ids].sort());
    const modeChanged = oldMode !== undefined && oldMode !== isReadonlyOrDisabled.value;
    if (key === lastProcessedIds && !modeChanged) return; // 相同 ID 且模式未变，不重复查询
    lastProcessedIds = key;
    await fetchFileInfo(ids);
  },
  { immediate: true }
);

/** 通过 fileNameAction 查询文件名称并更新列表 */
async function fetchFileInfo(ids: string[]) {
  if (!ids.length) {
    // 空 ID 数组直接清空列表，避免发起无效请求（后端会报错）
    readonlyFileNames.value = [];
    fileList.value = [];
    idList.value = [];
    return;
  }
  const url = componentProps.value.fileNameAction || "/common/fileName";
  loadingFileNames.value = true;
  try {
    // 无上下文且非分享页时不发请求，直接按文件ID兜底，避免必然被拒的裸请求
    let fileNameList: CompactFileItem[] = [];
    if (canQueryFileMeta.value) {
      const res = await http.post<string[]>(url, { ids }, buildFileContextHeaders(uploadContext.value));
      fileNameList = (res as any)?.data ?? res ?? [];
    } else {
      fileNameList = ids.map(id => ({ id, fileName: id }));
    }
    let uid = Date.now();
    // 更新只读文件名列表（额外携带大小与上传时间，供紧凑模式弹窗展示）
    readonlyFileNames.value = ids.map(id => {
      const found = fileNameList.find(f => f.id === id);
      return { id, fileName: found?.fileName || id, size: found?.size, createTime: found?.createTime };
    });
    // 更新上传组件的 fileList 和 idList，确保同一索引的 uid 一致
    const items = ids.map((id, i) => {
      const currentUid = uid++;
      const info = readonlyFileNames.value[i];
      return {
        file: {
          uid: currentUid,
          name: info?.fileName || id,
          size: info?.size == null || Number.isNaN(Number(info.size)) ? undefined : Number(info.size),
          status: "success" as const
        },
        idEntry: { id, uid: currentUid }
      };
    });
    fileList.value = items.map(i => i.file);
    idList.value = items.map(i => i.idEntry);
  } catch {
    // 查询失败，回退到 ID 作为文件名
    let uid = Date.now();
    readonlyFileNames.value = ids.map(id => ({ id, fileName: id }));
    const items = ids.map(id => {
      const currentUid = uid++;
      return {
        file: { uid: currentUid, name: id, status: "success" as const },
        idEntry: { id, uid: currentUid }
      };
    });
    fileList.value = items.map(i => i.file);
    idList.value = items.map(i => i.idEntry);
  } finally {
    loadingFileNames.value = false;
  }
}

/** 从内部文件列表提取 ID 并发射为组件值 */
function emitValue() {
  const ids = idList.value.filter(f => f.id).map(f => f.id) as string[];
  // 更新 lastProcessedIds 防止 watch 触发重复查询
  lastProcessedIds = JSON.stringify([...ids].sort());
  if (limitNum.value === 1) {
    emit("update:modelValue", ids[0] || "");
  } else {
    emit("update:modelValue", ids);
  }
}

/**
 * 删除前处理：只有本次会话新上传、尚未随表单保存过的附件才立即调接口删除；
 * 既有附件仅从表单值中移除，由后端在保存成功/审批生效后清理（取消编辑、审批驳回都不会误删）。
 * 无文件登记表（独立渲染、未挂 PageRenderer）时沿用旧的立即删除行为。
 */
async function beforeRemove(file: UploadUserFile) {
  const id = idList.value.find(f => f.uid === file.uid)?.id;
  if (id && props.mode !== "design" && (!fileRegistry || fileRegistry.isSessionUpload(id))) {
    const deleteUrl = componentProps.value.deleteAction || "/common/delete";
    try {
      await http.post(deleteUrl, { id }, buildFileContextHeaders(uploadContext.value));
    } catch {
      ElMessage.error("文件删除失败，请重试");
      return false; // 接口失败，阻止 el-upload 移除文件
    }
    fileRegistry?.unregisterSessionUpload(id);
  }
  // 删除成功：更新内部列表和组件值
  idList.value = idList.value.filter(f => f.uid !== file.uid);
  fileList.value = fileList.value.filter(f => f.uid !== file.uid);
  emitValue();
  return true;
}

// 判断是否为图片文件
function isImageFile(file: UploadUserFile): boolean {
  if (file.url && /\.(jpg|jpeg|png|gif|bmp|webp|svg|ico)(\?.*)?$/i.test(file.url)) return true;
  return !!file.raw?.type?.startsWith("image/");
}

// 图片预览状态
const previewVisible = ref(false);
const previewUrls = ref<string[]>([]);
const previewIndex = ref(0);

/** 构造文件预览 URL */
function getPreviewUrl(file: { uid?: number; url?: string }): string | undefined {
  const id = idList.value.find(f => f.uid === file.uid)?.id;
  if (!id) return file.url;
  const previewAction = componentProps.value.previewAction || "/api/common/file";
  return buildFileUrl(`${previewAction}?id=${encodeURIComponent(id)}&&attachment=false`, uploadContext.value);
}

// 文件预览：图片用 el-image-viewer，其他文件走站内预览弹窗
function handlePreview(file: UploadFile) {
  if (isImageFile(file)) {
    const url = getPreviewUrl(file);
    if (!url) return;
    const urls = fileList.value.filter(isImageFile).map(f => getPreviewUrl(f)) as string[];
    if (urls.length === 0) return;
    previewUrls.value = urls;
    previewIndex.value = urls.indexOf(url);
    if (previewIndex.value === -1) previewIndex.value = 0;
    previewVisible.value = true;
    return;
  }
  const id = idList.value.find(f => f.uid === file.uid)?.id;
  if (id) void openDocumentPreview({ id, fileName: file.name });
}

const uploadProps = computed(() => {
  const { tip, compactMode, ...rest } = componentProps.value;
  return { ...rest, autoUpload: props.mode !== "design" };
});

/** 超出数量限制：提示用户 */
function handleExceed() {
  ElMessage.warning(`最多只能上传 ${limitNum.value} 个文件`);
}

/** 正在上传的文件（用于拦截上传完成前的重复选择） */
const uploadingFiles: { name: string; size: number }[] = [];

/** 是否为同一文件：名称相同且大小一致，大小不可得时按名称判定 */
function isSameUploadFile(a: { name?: string; size?: number }, b: { name?: string; size?: number }) {
  return !!a.name && a.name === b.name && (a.size == null || b.size == null || a.size === b.size);
}

/** 选择文件后、上传前查重：同一表单内不允许重复添加同名同大小的文件 */
function beforeUpload(file: UploadRawFile) {
  if (props.mode === "design") return true;
  const duplicated =
    fileList.value.some(f => f.status !== "fail" && isSameUploadFile(f, file)) ||
    uploadingFiles.some(f => isSameUploadFile(f, file));
  if (duplicated) {
    ElMessage.warning(`文件「${file.name}」已上传，请勿重复选择`);
    return false;
  }
  uploadingFiles.push({ name: file.name, size: file.size });
  return true;
}

/** 上传结束（成功或失败）后将文件移出进行中清单 */
function releaseUploadingFile(file: { name?: string; size?: number }) {
  const index = uploadingFiles.findIndex(f => isSameUploadFile(f, file));
  if (index >= 0) uploadingFiles.splice(index, 1);
}

/** 自定义上传：调用接口，通过 onUploadProgress 报告进度使 el-upload 进度条生效，返回 ResultData 供 on-success 使用 */
const uploadFile = (options: UploadRequestOptions) => {
  const ctxHeaders = buildFileContextHeaders(uploadContext.value);
  if (!ctxHeaders) {
    ElMessage.error("未获取到文件上传上下文，无法上传");
    return Promise.reject(new Error("未获取到文件上传上下文"));
  }
  const formData = new FormData();
  formData.append("file", options.file);
  const url = componentProps.value.action || "/common/upload";
  return http.post<string>(url, formData, {
    ...ctxHeaders,
    onUploadProgress: (e: { loaded: number; total?: number }) => {
      if (e.total) {
        options.onProgress({ percent: Math.round((e.loaded / e.total) * 100) } as any);
      }
    }
  });
};

/** 上传失败：提示用户（el-upload 会自动将文件标记为红色失败状态） */
function handleError(_err: Error, file: UploadUserFile) {
  releaseUploadingFile(file);
  ElMessage.error(`文件「${file.name}」上传失败，请重试`);
}

/** 上传成功 */
function handleSuccess(response: any, file: UploadUserFile, _uploadFiles: UploadUserFile[]) {
  releaseUploadingFile(file);
  if (response?.data) {
    fileList.value = _uploadFiles;
    const id = String(response.data);
    idList.value.push({ id, uid: file.uid! });
    // 本会话新上传、尚未随表单保存：移除时可直接删文件，不必等保存
    fileRegistry?.registerSessionUpload(id);
    emitValue();
    if (isCompact.value) {
      scheduleRefreshFileInfo();
    }
  }
}

/** 紧凑模式：上传成功后合并刷新元信息（防抖，避免多选并发上传触发多次请求） */
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let refreshSeq = 0;

function scheduleRefreshFileInfo() {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    void refreshFileInfo();
  }, 200);
}

/** 仅查询并更新文件元信息，不回写 fileList/idList（避免打断 el-upload 的进行中上传） */
async function refreshFileInfo() {
  const ids = idList.value.filter(f => f.id).map(f => f.id) as string[];
  const seq = ++refreshSeq;
  if (!ids.length) {
    readonlyFileNames.value = [];
    return;
  }
  const url = componentProps.value.fileNameAction || "/common/fileName";
  if (!canQueryFileMeta.value) {
    readonlyFileNames.value = ids.map(id => ({ id, fileName: id }));
    return;
  }
  try {
    const res = await http.post<string[]>(url, { ids }, buildFileContextHeaders(uploadContext.value));
    const fileNameList: CompactFileItem[] = (res as any)?.data ?? res ?? [];
    if (seq !== refreshSeq) return;
    readonlyFileNames.value = ids.map(id => {
      const found = fileNameList.find(f => f.id === id);
      return { id, fileName: found?.fileName || id, size: found?.size, createTime: found?.createTime };
    });
  } catch {
    if (seq !== refreshSeq) return;
    readonlyFileNames.value = ids.map(id => ({ id, fileName: id }));
  }
}

onBeforeUnmount(() => {
  if (refreshTimer) clearTimeout(refreshTimer);
  disconnectRowResize();
  measureSeq++;
});

/** 紧凑模式：删除文件（复用 beforeRemove 的接口校验与值写回） */
async function handleCompactRemove(item: CompactFileItem) {
  if (!canUploadOrDelete.value || removingId.value) return;
  try {
    await ElMessageBox.confirm(`确定删除文件「${item.fileName}」？`, "提示", {
      confirmButtonText: "删除",
      cancelButtonText: "取消",
      type: "warning"
    });
  } catch {
    return;
  }
  const entry = idList.value.find(f => f.id === item.id);
  const target = fileList.value.find(f => f.uid === entry?.uid);
  if (!target) return;
  removingId.value = item.id;
  try {
    const removed = await beforeRemove(target);
    if (removed) {
      readonlyFileNames.value = readonlyFileNames.value.filter(f => f.id !== item.id);
      props.eventHandlers?.remove?.(target, fileList.value);
      props.eventHandlers?.change?.(target, fileList.value);
    }
  } finally {
    removingId.value = "";
  }
}

/** 文件大小格式化（后端 longAsString 下为字符串，统一 Number 处理） */
function formatFileSize(size?: number | string): string {
  const value = Number(size);
  if (size === undefined || size === null || size === "" || isNaN(value) || value < 0) return "--";
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

/** 上传时间格式化 */
function formatUploadTime(time?: string): string {
  if (!time) return "--";
  const value = dayjs(time);
  return value.isValid() ? value.format("YYYY-MM-DD HH:mm:ss") : "--";
}

/** 判断是否为图片 URL */
function isImageUrl(url: string): boolean {
  return /\.(jpg|jpeg|png|gif|bmp|webp|svg|ico)(\?.*)?$/i.test(url);
}

/** 只读模式：预览文件（图片走图片查看器，其他文件走站内预览弹窗） */
function handleReadonlyPreview(item: { id: string; fileName: string }) {
  if (isImageUrl(item.fileName)) {
    previewUrls.value = [
      buildFileUrl(
        `${componentProps.value.previewAction || "/api/common/file"}?id=${encodeURIComponent(item.id)}&&attachment=false`,
        uploadContext.value
      )
    ];
    previewIndex.value = 0;
    previewVisible.value = true;
    return;
  }
  void openDocumentPreview(item);
}

/** 只读模式：下载文件 */
function handleDownload(id: string) {
  const downloadUrl = buildFileUrl(
    `${componentProps.value.previewAction || "/api/common/file"}?id=${encodeURIComponent(id)}&&attachment=true`,
    uploadContext.value
  );
  window.open(downloadUrl, "_blank");
}
</script>

<style scoped>
/* 设计模式：禁止点击触发文件选择框，画布中仅展示样式（与 SelectUser 等组件一致） */
.is-design {
  pointer-events: none;
}
:deep(.el-form-item) {
  position: relative;
}
/* 横向排列：按钮、提示文字、文件列表同行展示，避免上下堆叠独占一行 */
:deep(.upload-inline) {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
:deep(.upload-inline .el-upload__tip) {
  margin-top: 0;
}
/* 文件列表使用 display:contents，使每个文件（li）直接成为根容器的 flex 子项，
   与按钮/提示文字同行排列，空间不足时单个文件单独换行 */
:deep(.upload-inline .el-upload-list) {
  display: contents;
}
/* 文件项：宽度自适应内容、不压缩，右侧预留成功图标位置 */
:deep(.upload-inline .el-upload-list__item) {
  width: auto;
  margin: 0;
  padding-right: 20px;
  flex-shrink: 0;
}
/* 文件信息区：宽度自适应内容，不再按百分比限制 */
:deep(.upload-inline .el-upload-list__item-info) {
  width: auto;
  margin-left: 0;
}
/* 文件名完整显示，不截断 */
:deep(.upload-inline .el-upload-list__item-file-name) {
  overflow: visible;
  text-overflow: clip;
  white-space: nowrap;
}
/* 上传进度条：Element Plus 默认定位在文件项 top:20px 且带百分比文字（top:-13px），
   在行内紧凑布局下会与文件名重叠。改为贴文件项底部的下划线式细进度条，隐藏百分比文字，
   进度由 onUploadProgress 实时上报，大文件可看到逐步前进 */
:deep(.upload-inline .el-upload-list__item .el-progress) {
  top: auto;
  bottom: 0;
  left: 0;
  width: 100%;
}
:deep(.upload-inline .el-upload-list__item .el-progress__text) {
  display: none;
}
.readonly-file-list {
  min-height: 32px;
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
}
.readonly-file-item {
  display: flex;
  align-items: center;
  gap: 4px;
}
.readonly-empty {
  color: var(--el-text-color-placeholder);
  font-size: 14px;
}
.disabled-file-list {
  background-color: var(--el-fill-color-light);
  padding: 8px;
  border-radius: 4px;
  opacity: 0.8;
  cursor: not-allowed;
}
.disabled-file-list .readonly-file-item {
  cursor: not-allowed;
}
.readonly-file-name {
  color: var(--el-text-color-regular);
  font-size: 14px;
  cursor: not-allowed;
}
/* 紧凑模式：单行摘要（无输入框边框） */
.compact-upload-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 32px;
}
.compact-upload-icon {
  flex-shrink: 0;
  color: var(--el-text-color-secondary);
}
.compact-upload-names {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 12px;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}
.compact-upload-name {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 4px;
  max-width: min(160px, 100%);
  overflow: hidden;
  color: var(--el-text-color-regular);
  font-size: 14px;
  line-height: 30px;
  white-space: nowrap;
}
.compact-upload-name-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.compact-upload-name-remove {
  flex-shrink: 0;
  visibility: hidden;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  cursor: pointer;
}
.compact-upload-name:hover .compact-upload-name-remove {
  visibility: visible;
}
.compact-upload-name-remove:hover {
  color: var(--el-color-danger);
}
.compact-upload-name.is-clickable {
  cursor: pointer;
}
.compact-upload-name.is-clickable:hover {
  text-decoration: underline;
}
.compact-upload-more {
  flex-shrink: 0;
  color: var(--el-color-primary);
  font-size: 14px;
  line-height: 30px;
  white-space: nowrap;
  cursor: pointer;
}
.compact-upload-more:hover {
  color: var(--el-color-primary);
  text-decoration: underline;
}
.compact-upload-trigger {
  flex-shrink: 0;
}
</style>

<style>
/* 预览未启用的说明文案较长，tooltip 需限宽换行 */
.upload-preview-tip-popper {
  max-width: 260px;
  white-space: normal;
  word-break: break-all;
}
/* 弹窗挂载到 body，scoped 样式无法命中，使用唯一类名限定作用域 */
.compact-upload-dialog-list {
  max-height: 420px;
  overflow-y: auto;
  border-top: 1px solid var(--el-border-color-lighter);
}
.compact-upload-dialog-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 4px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  color: var(--el-text-color-regular);
  font-size: 13px;
}
.compact-upload-dialog-icon {
  flex-shrink: 0;
  font-size: 18px;
  color: var(--el-text-color-secondary);
}
.compact-upload-dialog-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.compact-upload-dialog-actions {
  display: flex;
  flex-shrink: 0;
  justify-content: flex-end;
  gap: 4px;
  width: 60px;
}
.compact-upload-action {
  display: inline-flex;
}
.compact-upload-dialog-time {
  flex-shrink: 0;
  width: 150px;
  color: var(--el-text-color-secondary);
  text-align: right;
}
.compact-upload-dialog-size {
  flex-shrink: 0;
  width: 76px;
  color: var(--el-text-color-secondary);
  text-align: right;
}
.compact-upload-dialog-remove {
  flex-shrink: 0;
  width: 44px;
  text-align: right;
}
.compact-upload-dialog-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
</style>
