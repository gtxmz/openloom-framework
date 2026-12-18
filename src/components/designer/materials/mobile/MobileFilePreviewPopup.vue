<template>
  <van-popup
    v-model:show="visible"
    position="bottom"
    :style="{ height: '100%' }"
    :z-index="VANT_Z_INDEX"
    :teleport="resolveVantTeleport()"
    :close-on-click-overlay="false"
    class="m-file-preview-popup"
    @closed="handleClosed"
  >
    <div class="m-file-preview">
      <div class="m-file-preview-header">
        <van-icon name="arrow-left" class="m-file-preview-back" aria-label="关闭" @click="visible = false" />
        <span class="m-file-preview-title">{{ fileName || "文件预览" }}</span>
        <van-button
          v-if="downloadUrl"
          size="mini"
          type="primary"
          plain
          class="m-file-preview-download"
          @click="handleDownload"
        >下载</van-button>
      </div>
      <div class="m-file-preview-body">
        <iframe
          v-if="url && !failed"
          :key="`preview-frame-${frameKey}`"
          :src="url"
          class="m-file-preview-frame"
          frameborder="0"
          allowfullscreen
          @load="handleLoad"
          @error="handleError"
        />
        <div v-if="!loaded && !failed" class="m-file-preview-loading">
          <van-loading size="24px" vertical>正在加载预览</van-loading>
        </div>
        <van-empty v-if="failed" description="预览加载失败，可能是预览服务不可用或该文件格式不支持">
          <van-button v-if="downloadUrl" size="small" type="primary" @click="handleDownload">下载文件</van-button>
          <van-button size="small" class="m-file-preview-retry" @click="handleRetry">重试</van-button>
        </van-empty>
      </div>
    </div>
  </van-popup>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import { VANT_Z_INDEX, resolveVantTeleport } from "./vantLayer";

defineOptions({ name: "MobileFilePreviewPopup" });

/** 弹层显隐 */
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
.m-file-preview {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background-color: var(--van-background, #fff);
}
.m-file-preview-header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 10px 12px;
  border-bottom: 1px solid var(--van-border-color, #ebedf0);
}
.m-file-preview-back {
  flex-shrink: 0;
  font-size: 20px;
  color: var(--van-text-color, #323233);
}
.m-file-preview-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 15px;
  font-weight: 600;
  color: var(--van-text-color, #323233);
  white-space: nowrap;
  text-overflow: ellipsis;
}
.m-file-preview-download {
  flex-shrink: 0;
}
.m-file-preview-body {
  position: relative;
  flex: 1;
  min-height: 0;
  width: 100%;
}
.m-file-preview-frame {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}
.m-file-preview-loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.m-file-preview-retry {
  margin-left: 8px;
}
</style>