<template>
  <!-- 静态示意：设计画布 / 设计器预览（不发起请求，交互由 rootStyle 关闭） -->
  <div v-if="isStatic" class="ai-chat-root" :style="rootStyle">
    <div class="ai-chat-header">
      <span class="ai-chat-title">{{ title }}</span>
      <div class="ai-chat-header-actions">
        <van-icon name="clock-o" />
        <van-icon name="plus" />
      </div>
    </div>
    <div class="ai-chat-body">
      <div v-if="welcome" class="ai-chat-msg is-assistant">
        <div class="ai-chat-bubble">{{ welcome }}</div>
      </div>
      <div v-if="!appId" class="ai-chat-design-tip">{{ isDesign ? "请在属性面板选择 AI 应用" : "未配置 AI 应用" }}</div>
    </div>
    <div class="ai-chat-input">
      <div class="ai-chat-input-fake">{{ placeholder }}</div>
      <van-button type="primary" size="small">发送</van-button>
    </div>
  </div>

  <!-- 无运行时动态页上下文（设计器预览等）：占位提示 -->
  <div v-else-if="!runtimePageId" class="ai-chat-root ai-chat-center" :style="rootStyle">
    <van-empty description="AI 助手需在动态页面中使用" />
  </div>

  <!-- 运行时 -->
  <div v-else class="ai-chat-root" :style="rootStyle">
    <div class="ai-chat-header">
      <span class="ai-chat-title">{{ title }}</span>
      <div class="ai-chat-header-actions">
        <van-icon name="clock-o" @click="openHistory" />
        <van-icon name="plus" @click="newSession" />
      </div>
    </div>

    <div ref="listRef" class="ai-chat-body" @scroll="onListScroll">
      <van-empty v-if="!appId" description="未配置 AI 应用" />
      <template v-else>
        <div v-if="!messages.length && welcome" class="ai-chat-msg is-assistant">
          <div class="ai-chat-bubble">{{ welcome }}</div>
        </div>
        <div
          v-for="(msg, idx) in messages"
          :key="idx"
          class="ai-chat-msg"
          :class="msg.role === 'USER' ? 'is-user' : 'is-assistant'"
        >
          <div class="ai-chat-bubble" :class="{ 'is-error': msg.status === 'ERROR' }">
            <div v-if="msg.reasoning" class="ai-chat-reasoning">
              <div class="ai-chat-reasoning-head" @click="toggleReasoning(idx)">
                <van-loading v-if="isThinking(msg)" size="14" />
                <span>{{ isThinking(msg) ? "思考中" : "思考完成" }}</span>
                <van-icon :name="reasoningExpanded === idx ? 'arrow-up' : 'arrow-down'" />
              </div>
              <pre v-show="reasoningExpanded === idx" class="ai-chat-reasoning-body">{{ msg.reasoning }}</pre>
            </div>
            <template v-if="msg.role === 'USER'">
              <div class="ai-chat-text">{{ msg.content }}</div>
            </template>
            <template v-else>
              <div v-if="msg.content" class="markdown-body ai-chat-markdown" v-html="renderMarkdown(msg)"></div>
              <span v-if="msg.streaming" class="ai-chat-cursor"></span>
              <div v-if="msg.stats" class="ai-chat-stats">{{ msg.stats }}</div>
            </template>
          </div>
          <div v-if="showReferences && msg.role === 'ASSISTANT' && msg.references && msg.references.length" class="ai-chat-refs">
            <div class="ai-chat-refs-toggle" @click="msg.refsExpanded = !msg.refsExpanded">
              <van-icon name="description" />
              <span>引用了 {{ msg.references.length }} 篇文档</span>
              <van-icon :name="msg.refsExpanded ? 'arrow-down' : 'arrow'" />
            </div>
            <div v-show="msg.refsExpanded" class="ai-chat-ref-list">
              <div v-for="(ref, ridx) in msg.references" :key="ref.chunkId || ridx" class="ai-chat-ref-item">
                <div class="ai-chat-ref-head">
                  <span class="ai-chat-ref-doc">{{ ref.docName || "知识片段" }}</span>
                  <span v-if="ref.score != null" class="ai-chat-ref-score">{{ Math.round(Math.min(1, Math.max(0, ref.score)) * 100) }}%</span>
                </div>
                <div v-if="ref.snippet" class="ai-chat-ref-snippet">{{ stripImageMarks(ref.snippet) }}</div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>

    <div class="ai-chat-input">
      <van-field
        v-model="input"
        type="textarea"
        rows="1"
        :autosize="{ minHeight: 38, maxHeight: 96 }"
        :placeholder="placeholder"
        :disabled="!appId"
      />
      <van-button v-if="streaming" type="danger" size="small" @click="stop">停止</van-button>
      <van-button v-else type="primary" size="small" :disabled="!canSend" @click="send">发送</van-button>
    </div>
  </div>

  <!-- 历史会话弹层（仅运行时） -->
  <van-popup v-if="!isStatic" v-model:show="historyVisible" position="bottom" round :style="{ height: '70%' }">
    <div class="ai-chat-session-panel">
      <div class="ai-chat-session-panel-head">历史会话</div>
      <div v-if="sessionsLoading" class="ai-chat-session-loading">
        <van-loading size="20" />
      </div>
      <van-empty v-else-if="!sessions.length" description="暂无历史会话" />
      <div v-else class="ai-chat-session-list">
        <div
          v-for="item in sessions"
          :key="item.id"
          class="ai-chat-session-item"
          :class="{ active: item.id === sessionId }"
          @click="openSession(item)"
        >
          <div class="ai-chat-session-info">
            <div class="ai-chat-session-title">{{ item.title || "未命名会话" }}</div>
            <div class="ai-chat-session-time">{{ item.lastTime || item.createTime || "" }}</div>
          </div>
          <van-icon name="delete-o" class="ai-chat-session-del" @click.stop="removeSession(item)" />
        </div>
      </div>
    </div>
  </van-popup>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, reactive, ref, watch } from "vue";
import { showConfirmDialog } from "vant";
import MarkdownIt from "markdown-it";
import "github-markdown-css/github-markdown.css";
import { sanitizeHtml } from "@/utils/sanitizeHtml";
import { renderImageMarks, stripImageMarks } from "@/utils/aiImageMark";
import { formatChatStats } from "@/utils/aiChatStats";
import { getEnv } from "@/config/env";
import { aiChatApi } from "@/api/modules/system/ai";
import { useDynamicPageId } from "../../hooks/useDynamicPageId";
import { useDesignerPreview } from "../../hooks/useDesignerPreview";
import { useAiChatStream } from "../ai/useAiChatStream";
import { buildAiChatRootStyle } from "../ai/chatRootStyle";
import type { ComponentSchema } from "../../types";

defineOptions({ name: "MobileAiChatRenderer" });

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

/** 会话消息条目（本地渲染态） */
interface ChatMessageItem {
  /** 消息角色 */
  role: AiChatRole;
  /** 消息文本内容（助手消息为 markdown 源文本，流式期间增量追加） */
  content: string;
  /** 检索引用（含配图，仅助手消息） */
  references?: AiChatReference[];
  /** 引用列表是否展开（就地展开详情） */
  refsExpanded?: boolean;
  /** 思考过程（仅助手消息，深度思考模型返回时） */
  reasoning?: string;
  /** 消息状态 */
  status: AiChatMessageStatus;
  /** 是否正在流式接收（界面展示光标，停止后置否） */
  streaming?: boolean;
  /** 生成统计行（正常完成后展示用时与平均速率，中断/异常无） */
  stats?: string;
}

const md = new MarkdownIt({ html: false });
// markdown 渲染缓存：流式增量只重渲染内容或引用变化的那条消息
const mdCache = new WeakMap<ChatMessageItem, { content: string; references?: AiChatReference[]; html: string }>();

const runtimePageId = useDynamicPageId();
const { streaming, send: sendStream, stop: stopStream } = useAiChatStream();

const appId = computed(() => String(props.schema.props?.appId || ""));
const title = computed(() => props.schema.props?.title || "AI 助手");
const welcome = computed(() => props.schema.props?.welcome || "");
const placeholder = computed(() => props.schema.props?.placeholder || "请输入问题");
const showReferences = computed(() => props.schema.props?.showReferences !== false);
const isDesign = computed(() => props.mode === "design");
const designerPreview = useDesignerPreview();
/** 静态示意：设计画布或设计器预览（无运行时上下文，不发请求） */
const isStatic = computed(() => isDesign.value || designerPreview);
const rootStyle = computed(() => buildAiChatRootStyle(props.style, props.schema.props?.height, isStatic.value));

const messages = ref<ChatMessageItem[]>([]);
const input = ref("");
const sessionId = ref<string | null>(null);
const listRef = ref<HTMLDivElement>();
const historyVisible = ref(false);
const sessions = ref<AiChatSession[]>([]);
const sessionsLoading = ref(false);
/** 展开思考过程的消息索引（-1 为全部收起） */
const reasoningExpanded = ref(-1);

const canSend = computed(() => !!appId.value && !!input.value.trim() && !streaming.value);

// 更换绑定的应用后重置会话上下文
watch(appId, () => {
  stopStream();
  messages.value = [];
  sessionId.value = null;
});

/** 渲染助手消息 markdown（标记还原 + 白名单消毒两步法，与 MarkdownRenderer 一致） */
function renderMarkdown(msg: ChatMessageItem): string {
  const content = msg.content || "";
  const cached = mdCache.get(msg);
  if (cached && cached.content === content && cached.references === msg.references) return cached.html;
  const html = sanitizeHtml(renderImageMarks(md.render(content), flatImages(msg), buildEmbedUrl));
  mdCache.set(msg, { content, references: msg.references, html });
  return html;
}

/** 引用配图的平铺列表（标记序号N对应第N张，与后端重编号口径一致） */
function flatImages(msg: ChatMessageItem): AiChatReferenceImage[] {
  return (msg.references || []).flatMap(reference => reference.images || []);
}

/** 内嵌图片（source=EMBED）的接口地址（按当前动态页面权限读取） */
function buildEmbedUrl(image: AiChatReferenceImage): string {
  return getEnv("VITE_API_URL") + "/aiChat/image?imageId=" + String(image.imageId) + "&pageId=" + String(runtimePageId.value || "");
}

/** 是否贴底跟随（用户上滚取消自动滚动，拖回底部恢复） */
const stickToBottom = ref(true);

/** 消息区滚动时按是否接近底部更新贴底状态 */
function onListScroll(): void {
  const el = listRef.value;
  if (el) stickToBottom.value = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
}

/** 滚动消息区到底部 */
function scrollToBottom(): void {
  if (!stickToBottom.value) return;
  nextTick(() => {
    const el = listRef.value;
    if (el) el.scrollTop = el.scrollHeight;
  });
}

/** 生成中消息的思考正文内框滚底（正文框自带 max-height 内滚，外层滚动覆盖不到；用户在内框上翻时不打扰） */
function scrollReasoningBody(): void {
  nextTick(() => {
    const bodies = listRef.value?.querySelectorAll(".ai-chat-reasoning-body");
    const el = bodies?.[bodies.length - 1] as HTMLElement | undefined;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 80) {
      el.scrollTop = el.scrollHeight;
    }
  });
}

/** 发送提问 */
async function send(): Promise<void> {
  const pageId = runtimePageId.value;
  const text = input.value.trim();
  if (!pageId || !appId.value || !text || streaming.value) return;
  input.value = "";
  messages.value.push({ role: "USER", content: text, status: "OK" });
  // 助手占位消息用 reactive 包裹后入列，保证流式增量对闭包引用可见
  const assistant = reactive<ChatMessageItem>({ role: "ASSISTANT", content: "", status: "OK", streaming: true });
  messages.value.push(assistant);
  stickToBottom.value = true;
  scrollToBottom();
  await sendStream(
    { pageId, appId: appId.value, sessionId: sessionId.value, content: text },
    {
      onMeta: id => {
        sessionId.value = id;
      },
      onReferences: refs => {
        assistant.references = refs;
        scrollToBottom();
      },
      onDelta: text => {
        // 正文首帧输出=思考已结束，立即收起思考过程
        if (!assistant.content && text) collapseReasoning(assistant);
        assistant.content += text;
        scrollToBottom();
      },
      onReasoning: text => {
        // 思考首帧自动展开正文，后续每帧滚动到底部跟随输出
        if (!assistant.reasoning) reasoningExpanded.value = messages.value.length - 1;
        assistant.reasoning = (assistant.reasoning || "") + text;
        scrollToBottom();
        scrollReasoningBody();
      },
      onDone: (_, usage, elapsedMs) => {
        assistant.stats = formatChatStats(elapsedMs, usage);
        finishAssistant(assistant);
      },
      onError: message => {
        assistant.streaming = false;
        assistant.status = "ERROR";
        assistant.content = assistant.content ? assistant.content + "\n\n> " + message : message;
        collapseReasoning(assistant);
        scrollToBottom();
      },
      onClose: () => finishAssistant(assistant)
    }
  );
}

/** 收尾助手消息（done 或流关闭时调用，幂等） */
function finishAssistant(msg: ChatMessageItem): void {
  if (!msg.streaming) return;
  msg.streaming = false;
  if (msg.status !== "ERROR") msg.status = "OK";
  if (!msg.content && !msg.references?.length) msg.content = "（无内容）";
  collapseReasoning(msg);
  scrollToBottom();
}

/** 思考结束后自动收起思考过程（仅当展开的正是该条消息时收起，不打扰用户手动操作） */
function collapseReasoning(msg: ChatMessageItem): void {
  if (reasoningExpanded.value === messages.value.indexOf(msg)) reasoningExpanded.value = -1;
}

/** 停止当前流（后端将未完成回答落库为已中断） */
function stop(): void {
  stopStream();
  const last = messages.value[messages.value.length - 1];
  if (last && last.streaming) {
    last.streaming = false;
    last.status = "INTERRUPTED";
    if (!last.content) last.content = "（已停止）";
    collapseReasoning(last);
  }
}

/** 开启新会话 */
function newSession(): void {
  stopStream();
  sessionId.value = null;
  messages.value = [];
  reasoningExpanded.value = -1;
  stickToBottom.value = true;
}

/** 打开历史会话面板（仅当前应用在当前页面的会话） */
async function openHistory(): Promise<void> {
  if (!runtimePageId.value || !appId.value) return;
  historyVisible.value = true;
  await loadSessions();
}

/** 加载历史会话列表 */
async function loadSessions(): Promise<void> {
  const pageId = runtimePageId.value;
  if (!pageId || !appId.value) return;
  sessionsLoading.value = true;
  try {
    const { data: page } = await aiChatApi().getSessions({ pageNum: 1, pageSize: 50, pageId, appId: appId.value });
    sessions.value = page?.data || [];
  } finally {
    sessionsLoading.value = false;
  }
}

/** 回看历史会话（含引用配图） */
async function openSession(item: AiChatSession): Promise<void> {
  const { data } = await aiChatApi().getMessages(item.id);
  stopStream();
  sessionId.value = item.id;
  messages.value = (data || []).map(msg =>
    reactive<ChatMessageItem>({
      role: msg.role,
      content: msg.content || "",
      references: msg.references,
      reasoning: msg.reasoning,
      status: msg.status
    })
  );
  historyVisible.value = false;
  stickToBottom.value = true;
  scrollToBottom();
}

/** 删除历史会话（当前正在回看的会话被删除时回到新会话态） */
function removeSession(item: AiChatSession): void {
  showConfirmDialog({ title: "删除会话", message: "删除后该会话的消息将无法恢复，确定删除？" })
    .then(async () => {
      await aiChatApi().deleteSession(item.id);
      if (sessionId.value === item.id) newSession();
      await loadSessions();
    })
    .catch(() => {});
}

/** 是否处于思考阶段（流式接收中且正文未开始输出） */
function isThinking(msg: ChatMessageItem): boolean {
  return !!msg.streaming && !msg.content;
}

/** 折叠/展开指定消息的思考过程 */
function toggleReasoning(idx: number): void {
  reasoningExpanded.value = reasoningExpanded.value === idx ? -1 : idx;
}

onUnmounted(() => {
  stopStream();
});
</script>

<style scoped lang="scss">
.ai-chat-root {
  display: flex;
  flex-direction: column;
  width: 100%;
  border: 1px solid #ebedf0;
  border-radius: 8px;
  overflow: hidden;
  background: #fff;
  box-sizing: border-box;
}
.ai-chat-center {
  align-items: center;
  justify-content: center;
}
.ai-chat-header {
  flex-shrink: 0;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  border-bottom: 1px solid #ebedf0;
}
.ai-chat-title {
  font-size: 15px;
  font-weight: 600;
  color: #323233;
}
.ai-chat-header-actions {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 18px;
  color: #646566;
}
.ai-chat-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  -webkit-overflow-scrolling: touch;
}
.ai-chat-msg {
  display: flex;
  flex-direction: column;
  &.is-user {
    align-items: flex-end;
  }
  &.is-assistant {
    align-items: flex-start;
  }
}
.ai-chat-bubble {
  max-width: 88%;
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 14px;
  line-height: 1.6;
  word-break: break-word;
  .is-user & {
    background: #1989fa;
    color: #fff;
  }
  .is-assistant & {
    background: #f7f8fa;
    color: #323233;
  }
  &.is-error {
    border: 1px solid #ee0a24;
  }
}
.ai-chat-text {
  white-space: pre-wrap;
}
.ai-chat-markdown {
  background: transparent;
  font-size: 14px;
  p {
    margin: 0.35em 0;
  }
}
.ai-chat-cursor {
  display: inline-block;
  width: 2px;
  height: 14px;
  margin-left: 2px;
  vertical-align: text-bottom;
  background: #1989fa;
  animation: ai-chat-blink 1s steps(1) infinite;
}
@keyframes ai-chat-blink {
  50% {
    opacity: 0;
  }
}
.ai-chat-stats {
  margin-top: 6px;
  font-size: 12px;
  color: #969799;
}
.ai-chat-reasoning {
  margin-bottom: 6px;
}
.ai-chat-reasoning-head {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  line-height: 1;
  color: #969799;

  :deep(.van-loading),
  :deep(.van-icon) {
    flex-shrink: 0;
  }
}
.ai-chat-reasoning-body {
  margin: 6px 0 0;
  padding: 6px 8px;
  font-size: 12px;
  line-height: 1.5;
  color: #646566;
  background: #f2f3f5;
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 160px;
  overflow-y: auto;
}
.ai-chat-refs {
  max-width: 88%;
  margin-top: 6px;
}
.ai-chat-refs-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  font-size: 12px;
  color: #646566;
  background: #ebedf0;
  border-radius: 999px;
  user-select: none;

  :deep(.van-icon) {
    font-size: 13px;
  }
}
.ai-chat-ref-list {
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ai-chat-ref-item {
  background: #f7f8fa;
  border: 1px solid #ebedf0;
  border-radius: 6px;
  padding: 6px 10px;
}
.ai-chat-ref-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ai-chat-ref-doc {
  font-size: 12px;
  color: #969799;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ai-chat-ref-score {
  flex-shrink: 0;
  font-size: 12px;
  color: #1989fa;
}
.ai-chat-ref-snippet {
  margin-top: 4px;
  font-size: 12px;
  color: #646566;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}
.ai-chat-input {
  flex-shrink: 0;
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 8px 10px;
  border-top: 1px solid #ebedf0;
  :deep(.van-field) {
    flex: 1;
    padding: 6px 10px;
    background: #f7f8fa;
    border-radius: 6px;
  }
  :deep(.van-button) {
    flex-shrink: 0;
  }
}
.ai-chat-input-fake {
  flex: 1;
  padding: 8px 10px;
  font-size: 14px;
  color: #c8c9cc;
  background: #f7f8fa;
  border-radius: 6px;
}
.ai-chat-design-tip {
  align-self: center;
  padding: 6px 12px;
  font-size: 12px;
  color: #969799;
  border: 1px dashed #dcdee0;
  border-radius: 4px;
}
.ai-chat-session-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.ai-chat-session-panel-head {
  flex-shrink: 0;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  font-weight: 600;
  color: #323233;
  border-bottom: 1px solid #ebedf0;
}
.ai-chat-session-loading {
  padding: 24px 0;
  display: flex;
  justify-content: center;
}
.ai-chat-session-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 6px 10px;
}
.ai-chat-session-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 8px;
  border-radius: 6px;
  &.active {
    background: #e8f3ff;
  }
}
.ai-chat-session-info {
  flex: 1;
  min-width: 0;
}
.ai-chat-session-title {
  font-size: 14px;
  color: #323233;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ai-chat-session-time {
  margin-top: 2px;
  font-size: 12px;
  color: #969799;
}
.ai-chat-session-del {
  flex-shrink: 0;
  font-size: 18px;
  color: #969799;
}
</style>
