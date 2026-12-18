<template>
  <el-dialog
    v-model="visible"
    class="file-preview-dialog"
    append-to-body
    destroy-on-close
    width="80%"
    :close-on-click-modal="false"
    @closed="handleClosed"
  >
    <template #header>
      <div class="file-preview-header">
        <el-tooltip
          :content="fileName || '文件预览'"
          placement="top"
          popper-class="file-preview-title-popper"
          :show-after="300"
        >
          <span class="file-preview-title">{{ fileName || "文件预览" }}</span>
        </el-tooltip>
        <el-tooltip v-if="downloadUrl" content="下载" placement="top" :show-after="300">
          <el-button
            link
            type="primary"
            :icon="Download"
            aria-label="下载"
            class="file-preview-download"
            @click="handleDownload"
          />
        </el-tooltip>
      </div>
    </template>
    <div v-loading="!loaded && !failed" class="file-preview-body">
      <iframe
        v-if="url && !failed"
        :key="`preview-frame-${frameKey}`"
        :src="url"
        class="file-preview-frame"
        frameborder="0"
        allowfullscreen
        @load="handleLoad"
        @error="handleError"
      />
      <el-empty
        v-if="failed"
        description="预览加载失败，可能是预览服务不可用或该文件格式不支持"
        :image-size="80"
      >
        <el-button v-if="downloadUrl" type="primary" @click="handleDownload">下载文件</el-button>
        <el-button @click="handleRetry">重试</el-button>
      </el-empty>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import { Download } from "@element-plus/icons-vue";

defineOptions({ name: "FilePreviewDialog" });

/** 弹窗显隐 */
const visible = defineModel<boolean>({ default: false });

const props = defineProps<{
  /** 后端签发的在线预览地址 */
  url: string;
  /** 文件名，用于标题展示 */
  fileName?: string;
  /** 下载地址，预览失败时供用户兜底获取文件 */
  downloadUrl?: string;
}>();

/** 首次转换可能耗时较久，超过该时长仍未加载完成即判为失败并给出降级入口 */
const LOAD_TIMEOUT = 90000;

const loaded = ref(false);
const failed = ref(false);
/** 递增强制重建 iframe，用于失败后重试 */
const frameKey = ref(0);
let timer: ReturnType<typeof setTimeout> | null = null;

function clearTimer() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}

function startTimer() {
  clearTimer();
  timer = setTimeout(() => {
    if (!loaded.value) failed.value = true;
  }, LOAD_TIMEOUT);
}

watch(
  () => props.url,
  val => {
    loaded.value = false;
    failed.value = false;
    clearTimer();
    if (val && visible.value) startTimer();
  },
  { immediate: true }
);

watch(visible, val => {
  if (val && props.url && !loaded.value && !failed.value) startTimer();
  if (!val) clearTimer();
});

function handleLoad() {
  loaded.value = true;
  clearTimer();
}

function handleError() {
  failed.value = true;
  clearTimer();
}

function handleRetry() {
  failed.value = false;
  loaded.value = false;
  frameKey.value++;
  startTimer();
}

function handleDownload() {
  if (props.downloadUrl) window.open(props.downloadUrl, "_blank");
}

function handleClosed() {
  clearTimer();
  loaded.value = false;
  failed.value = false;
}

onBeforeUnmount(clearTimer);
</script>

<style scoped>
.file-preview-header {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}
.file-preview-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--el-text-color-primary);
  font-size: 16px;
  font-weight: 600;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.file-preview-download {
  flex-shrink: 0;
  font-size: 20px;
}
.file-preview-body {
  position: relative;
  width: 100%;
  height: 100%;
}
.file-preview-frame {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}
</style>

<style>
/* 弹窗挂载到 body，内部结构样式须用唯一类名限定的非 scoped 规则 */
.file-preview-dialog {
  --el-dialog-margin-top: 5vh;
  margin-bottom: 5vh;
}
.file-preview-dialog .el-dialog__body {
  height: calc(90vh - 70px);
  padding: 0;
  overflow: hidden;
}
/* 全局 element.scss 把 .el-dialog__header 的 padding 统一压到 10px，EP 为绝对定位关闭按钮
   （.el-dialog__headerbtn，48×48、right:0，DOM 上盖在 header 插槽之上）预留的 show-close 右侧留白因此失效。
   这里按关闭按钮实际占位恢复安全区：48px 热区 + 8px 间距，否则头部右侧按钮会被它压住并抢走点击。
   选择器带 .el-dialog 提升特异性，确保稳定覆盖全局同类名规则，不依赖样式注入顺序 */
.el-dialog.file-preview-dialog .el-dialog__header {
  padding-right: 56px;
}
/* 文件名 tooltip 挂载到 body，scoped 无法命中，用唯一类名限定作用域并允许长文案换行 */
.file-preview-title-popper {
  max-width: 420px;
  white-space: normal;
  word-break: break-all;
}
</style>