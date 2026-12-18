<template>
  <div class="log-container">
    <el-row class="mb5">
      <el-button circle plain type="primary" @click="started ? stop() : start()"
        ><Icon :icon="started ? 'carbon:stop' : 'mdi:play'" width="20"
      /></el-button>
      <el-button circle plain type="danger" @click="logMsgRef?.clear(false)"><Icon icon="mdi:delete" width="20" /></el-button>
      <el-tooltip v-if="authStore.isSuperAdmin" content="下载进程日志" placement="top">
        <el-button circle plain type="primary" @click="exportVisible = true">
          <Icon icon="mdi:tray-arrow-down" width="20" />
        </el-button>
      </el-tooltip>
      <el-form-item class="ml10 mb0" label="显示行数">
        <el-input-number v-model="limit" :max="100000" :min="1" />
      </el-form-item>
    </el-row>
    <div ref="logWrapperRef" class="log-wrapper">
      <LogMsg ref="logMsgRef" :height="height" :limit="limit" :show-time="false" />
    </div>
    <LogExportDialog v-model="exportVisible" />
  </div>
</template>
<script lang="ts" setup>
import { getEnv } from "@/config/env";
import LogMsg from "@/components/LogMsg/index.vue";
import { EventSourceMessage, fetchEventSource } from "@microsoft/fetch-event-source";
import { onMounted, onUnmounted, ref } from "vue";
import { fingerprintId } from "@/utils/fingerprintUtil";
import { logApi } from "@/api/modules/platform/log";
import { useAuthStore } from "@/stores/modules/auth";
import LogExportDialog from "./LogExportDialog.vue";
import { Icon } from "@iconify/vue/offline";

const authStore = useAuthStore();
const exportVisible = ref(false);
const logMsgRef = ref<InstanceType<typeof LogMsg>>();
let controller: AbortController | null = null;
const started = ref(false);
const logWrapperRef = ref<HTMLDivElement>();
const height = ref(200);
let wrapperResizeObserver: ResizeObserver | null = null;
const limit = ref(5000);
let timerId: number | null = null;

// 消息缓冲区和批量提交
let messageBuffer: (EventSourceMessage | string)[] = [];
let flushTimer: number | null = null;
const FLUSH_INTERVAL = 100; // 每100ms批量提交一次

const flushMessages = () => {
  if (messageBuffer.length === 0) {
    flushTimer = null;
    return;
  }

  // 使用 pushBatch 批量添加
  const batch = messageBuffer;
  messageBuffer = [];
  flushTimer = null;

  logMsgRef.value?.pushBatch(batch);
};
//为了性能考虑，后端的日志不会一直主动发布，需要定期调用接口确保日志在使用期间一直发布
const renewal = () => {
  if (timerId) {
    clearInterval(timerId as any);
  }
  timerId = setInterval(() => {
    logApi()
      .renewal()
      .then(() => {});
  }, 5000) as any;
};

const start = () => {
  try {
    // 创建新的 AbortController，避免重用已中止的 controller
    controller = new AbortController();
    logApi()
      .renewal()
      .then(() => {});
    renewal();
    fetchEventSource(getEnv("VITE_API_URL") + "/log/realTime", {
      method: "POST",
      body: null,
      headers: {
        browserId: fingerprintId
      },
      signal: controller!.signal,
      openWhenHidden: true, //如果是false，切换浏览器页签后连接就关闭了
      async onopen(response) {
        // 克隆响应流以避免干扰库的处理
        const clonedResponse = response.clone();
        const reader = clonedResponse?.body?.getReader();
        // 获取响应流中的数据，当接口因权限校验、字段校验等原因返回了错误时，由于其返回内容为json格式，非SSE格式，会导致无法知晓接口返回的错误
        // 故在此读取body内容进行判断，接口返回报错信息，则它肯定是一次性发出的，所以不需要循环读取流数据
        reader?.read().then(({ value }) => {
          const result = new TextDecoder().decode(value);
          // 返回的字符串以{code开头则是json，进行解析
          if (result.startsWith('{"code"')) {
            const json = JSON.parse(result);
            const title = json.title ? json.title + "：" : "";
            const msg = json.msg ? json.msg : "";
            logMsgRef.value?.push(title + msg);
          }
        });
      },
      onmessage(msg) {
        // 将消息加入缓冲区，批量提交以提高性能
        messageBuffer.push(msg);
        if (flushTimer === null) {
          flushTimer = window.setTimeout(flushMessages, FLUSH_INTERVAL);
        }
      },
      onclose() {
        // 清理 flushTimer
        if (flushTimer !== null) {
          clearTimeout(flushTimer);
          flushTimer = null;
        }
        // 提交剩余缓冲消息
        flushMessages();

        const msg = "连接已关闭";
        started.value = false;
        logMsgRef.value?.push(msg);
        logMsgRef.value?.finish();
      },
      onerror(err) {
        console.log("onerror", err);
        // 清理 flushTimer
        if (flushTimer !== null) {
          clearTimeout(flushTimer);
          flushTimer = null;
        }
        logMsgRef.value?.finish();
        throw err;
      }
    }).then(() => {});
    started.value = true;
    logMsgRef.value?.start(false);
  } catch (error) {
    console.log("error", error);
  }
};
const stop = () => {
  try {
    // 清理 flushTimer
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    // 提交剩余缓冲消息
    flushMessages();
    controller?.abort();
    clearInterval(timerId as any);
    timerId = null;
    started.value = false;
    logMsgRef.value?.finish();
  } catch (error) {
    console.log("error", error);
  }
};
onMounted(() => {
  if (logWrapperRef.value) {
    height.value = logWrapperRef.value.clientHeight;
    wrapperResizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        height.value = entry.contentRect.height;
      }
    });
    wrapperResizeObserver.observe(logWrapperRef.value);
  }
});
onUnmounted(() => {
  // 清理 flushTimer
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  stop();
  if (wrapperResizeObserver) {
    wrapperResizeObserver.disconnect();
    wrapperResizeObserver = null;
  }
});
</script>
<style lang="scss" scoped>
.log-container {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}
.log-wrapper {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
</style>
