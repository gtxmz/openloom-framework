<template>
  <div :class="['payload-panel', { 'is-fill': fill }]">
    <!-- 未转存：展示大小后维持原有 JSON 树展示 -->
    <template v-if="!inPayload">
      <div v-if="size !== undefined && size !== null" class="payload-toolbar">
        <span class="payload-meta">{{ sizeText }} · 直接存于日志表</span>
      </div>
      <el-scrollbar class="payload-scroll">
        <VueJsonPretty :data="plainData" :deep="3" showIcon showLength showLine showLineNumber />
      </el-scrollbar>
    </template>
    <!-- 已转存：先提示大小，按需加载全文 -->
    <div v-else-if="!loaded" class="payload-placeholder">
      <p class="payload-tip">{{ label }}过大（{{ sizeText }}），已转存为独立正文文件，完整内容需单独加载。</p>
      <el-button v-if="loader" :loading="loading" type="primary" @click="load">查看完整内容</el-button>
    </div>
    <template v-else>
      <div class="payload-toolbar">
        <span class="payload-meta">{{ sizeText }} · {{ contentLength }} 字符</span>
        <div class="payload-actions">
          <el-button link type="primary" @click="copy">复制</el-button>
          <el-button v-if="jsonCandidate" link type="primary" :loading="switching" @click="toggleJson">
            {{ view === "json" ? "文本视图" : "JSON 视图" }}
          </el-button>
        </div>
      </div>
      <el-scrollbar class="payload-scroll">
        <VueJsonPretty v-if="view === 'json'" :data="jsonData" :deep="3" showIcon showLength showLine showLineNumber />
        <pre v-else class="payload-text">{{ content }}</pre>
      </el-scrollbar>
    </template>
  </div>
</template>
<script lang="ts" setup>
import { computed, nextTick, ref, watch } from "vue";
import VueJsonPretty from "vue-json-pretty";
import "vue-json-pretty/lib/styles.css";
import { ElMessage } from "element-plus";
import { formatBytes } from "@/views/system/monitor/monitorFormat";
import { copy2Clipboard } from "@/utils/clipboard";

const props = withDefaults(
  defineProps<{
    /** 库中保存的正文（未转存时为原文，转存时为提示串） */
    text?: string;
    /** 是否已转存为独立正文文件 */
    inPayload?: boolean;
    /** 正文原始字节数（UTF-8） */
    size?: number;
    /** 正文名称，用于提示文案 */
    label?: string;
    /** 拉取完整正文 */
    loader?: () => Promise<string>;
    /** 撑满父容器剩余高度（父级需为纵向 flex 容器并提供确定高度），滚动由面板内部承担 */
    fill?: boolean;
  }>(),
  { label: "正文", fill: false }
);

const plainData = ref<any>(null);
const content = ref("");
const loaded = ref(false);
const loading = ref(false);
const switching = ref(false);
const view = ref<"text" | "json">("text");
const jsonData = ref<any>(null);
const jsonCandidate = ref(false);

const sizeText = computed(() => formatBytes(props.size));
const contentLength = computed(() => content.value.length.toLocaleString());

const parsePlain = (text?: string) => {
  if (text === undefined || text === null || text === "") {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const looksLikeJson = (text: string) => {
  const trimmed = text.trim();
  if (trimmed.length < 2) {
    return false;
  }
  const first = trimmed[0];
  const last = trimmed[trimmed.length - 1];
  return (first === "{" && last === "}") || (first === "[" && last === "]");
};

const reset = () => {
  content.value = "";
  loaded.value = false;
  loading.value = false;
  switching.value = false;
  view.value = "text";
  jsonData.value = null;
  jsonCandidate.value = false;
};

watch(
  () => [props.text, props.inPayload],
  () => {
    reset();
    plainData.value = props.inPayload ? null : parsePlain(props.text);
  },
  { immediate: true }
);

const load = () => {
  if (!props.loader) {
    return;
  }
  loading.value = true;
  props
    .loader()
    .then(text => {
      content.value = text ?? "";
      jsonCandidate.value = looksLikeJson(content.value);
      loaded.value = true;
    })
    .catch(() => {
      // 错误提示由请求拦截器统一给出，保留按钮供重试
    })
    .finally(() => {
      loading.value = false;
    });
};

const copy = () => copy2Clipboard(content.value);

const toggleJson = async () => {
  if (view.value === "json") {
    view.value = "text";
    return;
  }
  if (jsonData.value !== null) {
    view.value = "json";
    return;
  }
  switching.value = true;
  // 先让加载态完成一次绘制，再执行可能耗时的大对象解析
  await nextTick();
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  try {
    const data = JSON.parse(content.value);
    if (data === null || typeof data !== "object") {
      throw new Error("非对象或数组");
    }
    jsonData.value = data;
    view.value = "json";
  } catch {
    jsonCandidate.value = false;
    ElMessage.warning("该正文不是合法的 JSON，无法切换到 JSON 视图");
  } finally {
    switching.value = false;
  }
};
</script>
<style lang="scss" scoped>
.payload-panel {
  display: flex;
  flex-direction: column;
  height: 550px;

  &.is-fill {
    flex: 1;
    height: auto;
    min-height: 0;
  }
}

.payload-scroll {
  flex: 1;
  min-height: 0;
}

.payload-placeholder {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 0 24px;
  color: var(--el-text-color-secondary);
  text-align: center;
}

.payload-tip {
  margin: 0;
  line-height: 1.8;
}

.payload-toolbar {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  padding: 0 8px 8px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.payload-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.payload-text {
  width: 100%;
  margin: 0;
  padding: 0 8px;
  box-sizing: border-box;
  font-family: var(--el-font-family-mono, "JetBrains Mono", Consolas, monospace);
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
