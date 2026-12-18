<template>
  <el-drawer
    v-model="visible"
    :title="`文档管理 - ${kbName}`"
    size="70%"
    destroy-on-close
    :close-on-click-modal="false"
    class="kb-doc-drawer"
    @closed="onClosed"
  >
    <div class="kb-doc-body">
      <!-- 上传区 -->
      <div v-auth="PERMS.AI_KB_DOC_EDIT" class="upload-area">
        <el-upload
          ref="uploadRef"
          v-model:file-list="fileList"
          accept=".txt,.md,.html,.docx,.doc,.xls,.xlsx,.ppt,.pptx,.pdf"
          action="#"
          :auto-upload="false"
          :drag="true"
          multiple
        >
          <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
          <div class="el-upload__text">将文件拖到此处，或<em>点击上传</em></div>
          <template #tip>
            <div class="el-upload__tip">支持 txt、md、html、doc/docx、xls/xlsx、ppt/pptx、pdf 格式；上传后自动后台解析、分块并向量化</div>
          </template>
        </el-upload>
        <div class="upload-actions">
          <el-button :disabled="fileList.length === 0" :loading="uploading" type="primary" @click="handleUpload">
            开始上传
          </el-button>
        </div>
      </div>
      <!-- 文档列表 -->
      <div class="table-area">
        <ProTable ref="proTableRef" :columns="columns" :pagination="true" :request-api="loadDocs">
          <template #operation="{ row }: { row: AiKbDoc }">
            <el-tooltip
              :enterable="false"
              :content="row.status === 'ENCODING' ? '编码中，请等待完成' : '重新编码'"
              effect="dark"
              placement="top"
            >
              <span class="minBtn">
                <el-button
                  v-auth="PERMS.AI_KB_DOC_EDIT"
                  :disabled="row.status === 'ENCODING'"
                  :loading="reencodingId === row.id"
                  icon="Refresh"
                  link
                  type="primary"
                  @click="reencode(row)"
                />
              </span>
            </el-tooltip>
            <el-popconfirm
              :hide-after="0"
              :title="`确定删除文件[${row.fileName}]？对应编码数据将一并删除`"
              width="300"
              @confirm="deleteDoc(row)"
            >
              <template #reference>
                <span class="minBtn">
                  <el-button
                    v-auth="PERMS.AI_KB_DOC_DELETE"
                    :loading="deletingId === row.id"
                    icon="Delete"
                    link
                    type="danger"
                  />
                </span>
              </template>
            </el-popconfirm>
          </template>
        </ProTable>
      </div>
    </div>
    <!-- 图片预览 -->
    <el-dialog
      v-model="imageVisible"
      title="文档图片"
      width="800px"
      destroy-on-close
      :close-on-click-modal="false"
      class="kb-image-dialog"
    >
      <div v-if="imageList.length" class="image-grid">
        <el-image
          v-for="(image, index) in imageList"
          :key="index"
          :src="imageSrc(image)"
          fit="cover"
          @click="openPreview(index)"
        />
      </div>
      <el-empty v-else description="该文档未抽取到图片" :image-size="60" />
      <el-image-viewer
        v-if="previewVisible"
        :url-list="previewUrls"
        :initial-index="previewIndex"
        teleported
        @close="previewVisible = false"
      />
    </el-dialog>
  </el-drawer>
</template>
<script lang="tsx" setup>
import { computed, onUnmounted, reactive, ref } from "vue";
import { ElMessage, UploadInstance, UploadRawFile, UploadUserFile } from "element-plus";
import { UploadFilled } from "@element-plus/icons-vue";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { aiKbDocApi } from "@/api/modules/system/ai";
import { PERMS } from "@/utils/perms";
import { getEnv } from "@/config/env";

const visible = ref(false);
const kbName = ref("");
const currentKbId = ref("");
const uploadRef = ref<UploadInstance>();
const fileList = ref<UploadUserFile[]>([]);
const uploading = ref(false);
const proTableRef = ref<ProTableInstance>();
const reencodingId = ref("");
const deletingId = ref("");

const DOC_STATUS_MAP: Record<AiKbDocStatus, { label: string; type: "info" | "warning" | "success" | "danger" }> = {
  PENDING: { label: "待编码", type: "info" },
  ENCODING: { label: "编码中", type: "warning" },
  READY: { label: "已完成", type: "success" },
  FAILED: { label: "失败", type: "danger" }
};
const renderStatus = (row: AiKbDoc) => {
  const config = DOC_STATUS_MAP[row.status];
  if (row.status === "FAILED" && row.errorMsg) {
    return (
      <el-tooltip content={row.errorMsg} effect="dark" placement="top">
        <el-tag type={config.type}>{config.label}</el-tag>
      </el-tooltip>
    );
  }
  return <el-tag type={config.type}>{config.label}</el-tag>;
};
const formatSize = (size?: string) => {
  const bytes = Number(size);
  if (!size || Number.isNaN(bytes)) return "-";
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
};
const renderImageCount = (row: AiKbDoc) => {
  const count = row.imageCount || 0;
  if (!count) return "-";
  return (
    <el-button link type="primary" onClick={() => openImages(row)}>
      {count}
    </el-button>
  );
};
const columns = reactive<ColumnProps<AiKbDoc>[]>([
  { prop: "fileName", label: "文件名", minWidth: 200, showOverflowTooltip: true, search: { el: "input" } },
  {
    prop: "status",
    label: "状态",
    width: 100,
    search: { el: "select" },
    enum: [
      { label: "待编码", value: "PENDING" },
      { label: "编码中", value: "ENCODING" },
      { label: "已完成", value: "READY" },
      { label: "失败", value: "FAILED" }
    ],
    render: scope => renderStatus(scope.row)
  },
  { prop: "chunkCount", label: "分块数", width: 80 },
  { prop: "imageCount", label: "图片数", width: 80, render: scope => renderImageCount(scope.row) },
  { prop: "size", label: "大小", width: 100, render: scope => formatSize(scope.row.size) },
  { prop: "createTime", label: "上传时间", width: 170 },
  { prop: "operation", label: "操作", width: 100, fixed: "right" }
]);

//文档列表请求（注入当前知识库id）
const loadDocs = (params: ReqAiKbDocParams) => {
  return aiKbDocApi().getList({ ...params, kbId: currentKbId.value });
};
//编码状态轮询：存在待编码/编码中的文档时每3秒刷新，全部到达终态后停止
let pollTimer: number | null = null;
const stopPolling = () => {
  if (pollTimer !== null) {
    window.clearInterval(pollTimer);
    pollTimer = null;
  }
};
const startPolling = () => {
  stopPolling();
  pollTimer = window.setInterval(async () => {
    try {
      const { data } = await aiKbDocApi().getList({ kbId: currentKbId.value, pageNum: 1, pageSize: 500 });
      proTableRef.value?.getTableList();
      if (!data.data.some(doc => doc.status === "PENDING" || doc.status === "ENCODING")) {
        stopPolling();
      }
    } catch (e) {
      //轮询失败即停止，避免持续报错（失败提示全局已弹）
      stopPolling();
    }
  }, 3000);
};
const open = (row: AiKbVO) => {
  currentKbId.value = row.id;
  kbName.value = row.name;
  fileList.value = [];
  visible.value = true;
  //无条件启动轮询：首轮检查到全部终态会自动停止，容纳打开时已有编码中任务的场景
  startPolling();
};
const onClosed = () => {
  stopPolling();
  fileList.value = [];
  imageVisible.value = false;
};
const handleUpload = async () => {
  const files = fileList.value.map(item => item.raw).filter((file): file is UploadRawFile => !!file);
  if (!files.length) return;
  uploading.value = true;
  try {
    await aiKbDocApi().upload(currentKbId.value, files);
    ElMessage.success("上传成功，文档将自动编码");
    fileList.value = [];
    proTableRef.value?.getTableList();
    startPolling();
  } catch (e) {
    /* 失败提示全局已弹 */
  }
  uploading.value = false;
};
const reencode = (row: AiKbDoc) => {
  reencodingId.value = row.id;
  aiKbDocApi()
    .reencode(row.id)
    .then(() => {
      ElMessage.success("已开始重新编码");
      proTableRef.value?.getTableList();
      startPolling();
    })
    .finally(() => (reencodingId.value = ""));
};
const deleteDoc = (row: AiKbDoc) => {
  deletingId.value = row.id;
  aiKbDocApi()
    .delete([row.id])
    .then(() => {
      ElMessage.success("删除成功！");
      proTableRef.value?.getTableList();
    })
    .finally(() => (deletingId.value = ""));
};

//文档图片预览
const imageVisible = ref(false);
const imageList = ref<AiChatReferenceImage[]>([]);
const previewVisible = ref(false);
const previewIndex = ref(0);
const previewUrls = computed(() => imageList.value.map(image => imageSrc(image)));
const imageSrc = (image: AiChatReferenceImage) =>
  image.source === "URL" ? image.url || "" : getEnv("VITE_API_URL") + "/aiKbDoc/image?imageId=" + String(image.imageId);
const openImages = async (row: AiKbDoc) => {
  const { data } = await aiKbDocApi().getImages(row.id);
  imageList.value = data;
  imageVisible.value = true;
};
const openPreview = (index: number) => {
  previewIndex.value = index;
  previewVisible.value = true;
};

onUnmounted(stopPolling);
defineExpose({ open });
</script>
<style lang="scss">
/* el-drawer 默认 teleport 到 body，scoped 选择器在抽屉内部不可靠，统一用非 scoped + 前缀限定 */
.kb-doc-drawer {
  .el-drawer__body {
    padding: 12px;
    overflow: hidden;
  }

  .kb-doc-body {
    display: flex;
    flex-direction: column;
    gap: 12px;
    height: 100%;
  }

  .upload-area {
    display: flex;
    flex-shrink: 0;
    gap: 12px;
    align-items: flex-start;
    padding: 8px 12px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;

    .el-upload {
      flex: 1;
      min-width: 0;
    }

    .el-upload-dragger {
      padding: 6px 12px;
    }

    .el-icon--upload {
      margin-bottom: 4px;
      font-size: 36px;
    }
  }

  .upload-actions {
    align-self: center;
    flex-shrink: 0;
  }

  .table-area {
    flex: 1;
    min-height: 0;
  }
}

.kb-image-dialog {
  .image-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    max-height: 60vh;
    overflow-y: auto;
  }

  .el-image {
    width: 120px;
    height: 120px;
    cursor: pointer;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;
  }
}
</style>
