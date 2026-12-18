<template>
  <el-drawer
    v-model="visible"
    :title="`试聊 - ${appName}`"
    size="50%"
    destroy-on-close
    :close-on-click-modal="false"
    class="test-chat-drawer"
    @closed="onClosed"
  >
    <div class="chat-body">
      <el-alert title="试聊仅用于调试应用效果，不会保存会话记录" type="info" :closable="false" show-icon class="chat-tip" />
      <!-- 消息区 -->
      <div ref="messagesRef" class="chat-messages" @scroll="onListScroll">
        <template v-if="messages.length">
          <div
            v-for="(message, index) in messages"
            :key="index"
            class="msg-row"
            :class="message.role === 'USER' ? 'is-user' : 'is-assistant'"
          >
            <div class="msg-bubble">
              <template v-if="message.role === 'ASSISTANT'">
                <div v-if="message.reasoning" class="msg-reasoning">
                  <div class="msg-reasoning-head" @click="toggleReasoning(index)">
                    <el-icon v-if="isThinking(message)" class="is-loading"><Loading /></el-icon>
                    <span>{{ isThinking(message) ? "思考中" : "思考完成" }}</span>
                    <el-icon class="msg-reasoning-arrow" :class="{ 'is-open': reasoningExpanded === index }"><ArrowDown /></el-icon>
                  </div>
                  <pre v-show="reasoningExpanded === index" class="msg-reasoning-body">{{ message.reasoning }}</pre>
                </div>
                <span v-if="message.status === 'loading' && !message.content" class="msg-status">正在生成...</span>
                <template v-else>
                  <div class="markdown-body msg-markdown" v-html="renderMarkdown(message)"></div>
                  <span v-if="message.status === 'loading'" class="msg-cursor"></span>
                </template>
                <div v-if="message.stats" class="msg-stats">{{ message.stats }}</div>
                <div v-if="message.references?.length" class="msg-refs">
                  <div class="msg-refs-toggle" @click="message.refsExpanded = !message.refsExpanded">
                    <el-icon><Document /></el-icon>
                    <span>引用了 {{ message.references.length }} 篇文档</span>
                    <el-icon class="msg-refs-arrow" :class="{ 'is-open': message.refsExpanded }"><ArrowRight /></el-icon>
                  </div>
                  <div v-show="message.refsExpanded" class="ref-list">
                    <div v-for="reference in message.references" :key="reference.chunkId" class="ref-item">
                      <div class="ref-title">
                        {{ reference.docName || "知识片段" }}
                        <span v-if="reference.score" class="ref-score">
                          相似度{{ (reference.score * 100).toFixed(0) }}%
                        </span>
                      </div>
                      <div class="ref-snippet">{{ stripImageMarks(reference.snippet) }}</div>
                    </div>
                  </div>
                </div>
              </template>
              <template v-else>{{ message.content }}</template>
            </div>
          </div>
        </template>
        <el-empty v-else description="输入问题开始试聊" :image-size="60" />
      </div>
      <!-- 输入区 -->
      <div class="chat-input">
        <el-input
          v-model="input"
          :autosize="{ minRows: 2, maxRows: 5 }"
          placeholder="输入问题，Enter发送，Shift+Enter换行"
          resize="none"
          type="textarea"
          @keydown="onKeydown"
        />
        <el-button v-if="sending" type="danger" @click="stop">停 止</el-button>
        <el-button v-else :disabled="!input.trim()" type="primary" @click="send">发 送</el-button>
      </div>
    </div>
  </el-drawer>
</template>
<script lang="ts" setup>
import { nextTick, reactive, ref } from "vue";
import { EventSourceMessage, fetchEventSource } from "@microsoft/fetch-event-source";
import { ArrowDown, ArrowRight, Document, Loading } from "@element-plus/icons-vue";
import MarkdownIt from "markdown-it";
import "github-markdown-css/github-markdown.css";
import { getEnv } from "@/config/env";
import { fingerprintId } from "@/utils/fingerprintUtil";
import { sanitizeHtml } from "@/utils/sanitizeHtml";
import { renderImageMarks, stripImageMarks } from "@/utils/aiImageMark";
import { formatChatStats } from "@/utils/aiChatStats";

interface TestChatMessage {
  role: "USER" | "ASSISTANT";
  content: string;
  references?: AiChatReference[];
  /** 思考过程（仅助手消息，深度思考模型返回时） */
  reasoning?: string;
  /** 引用列表是否展开（就地展开详情） */
  refsExpanded?: boolean;
  status: "loading" | "ok" | "error";
  /** 生成统计行（正常完成后展示用时与平均速率，中断/异常无） */
  stats?: string;
}

const md = new MarkdownIt({ html: false });
// markdown 渲染缓存：流式增量只重渲染内容或引用变化的那条消息
const mdCache = new WeakMap<TestChatMessage, { content: string; references?: AiChatReference[]; html: string }>();

const visible = ref(false);
const appName = ref("");
const currentAppId = ref("");
const messages = ref<TestChatMessage[]>([]);
const input = ref("");
const sending = ref(false);
const messagesRef = ref<HTMLDivElement>();
let controller: AbortController | null = null;
/** 展开思考过程的消息索引（-1 为全部收起） */
const reasoningExpanded = ref(-1);

/** 渲染助手消息 markdown（标记还原 + 白名单消毒两步法，与运行时组件一致） */
const renderMarkdown = (message: TestChatMessage) => {
  const content = message.content || "";
  const cached = mdCache.get(message);
  if (cached && cached.content === content && cached.references === message.references) return cached.html;
  const html = sanitizeHtml(renderImageMarks(md.render(content), flatImages(message), buildEmbedUrl));
  mdCache.set(message, { content, references: message.references, html });
  return html;
};

/** 引用配图的平铺列表（标记序号N对应第N张，与后端重编号口径一致） */
const flatImages = (message: TestChatMessage): AiChatReferenceImage[] =>
  (message.references || []).flatMap(reference => reference.images || []);

/** 内嵌图片（source=EMBED）的接口地址 */
const buildEmbedUrl = (image: AiChatReferenceImage): string =>
  getEnv("VITE_API_URL") + "/aiKbDoc/image?imageId=" + String(image.imageId);

/** 是否处于思考阶段（流式接收中且正文未开始输出） */
const isThinking = (message: TestChatMessage) => message.status === "loading" && !message.content;

/** 折叠/展开指定消息的思考过程 */
const toggleReasoning = (index: number) => {
  reasoningExpanded.value = reasoningExpanded.value === index ? -1 : index;
};

/** 是否贴底跟随（用户上滚取消自动滚动，拖回底部恢复） */
const stickToBottom = ref(true);

/** 消息区滚动时按是否接近底部更新贴底状态 */
const onListScroll = () => {
  const el = messagesRef.value;
  if (el) stickToBottom.value = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
};

const scrollToBottom = async () => {
  if (!stickToBottom.value) return;
  await nextTick();
  if (messagesRef.value) {
    messagesRef.value.scrollTop = messagesRef.value.scrollHeight;
  }
};

/** 生成中消息的思考正文内框滚底（正文框自带 max-height 内滚，外层滚动覆盖不到；用户在内框上翻时不打扰） */
const scrollReasoningBody = async () => {
  await nextTick();
  const bodies = messagesRef.value?.querySelectorAll(".msg-reasoning-body");
  const el = bodies?.[bodies.length - 1] as HTMLElement | undefined;
  if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 80) {
    el.scrollTop = el.scrollHeight;
  }
};

const open = (row: AiAppVO) => {
  currentAppId.value = row.id;
  appName.value = row.name;
  messages.value = [];
  input.value = "";
  sending.value = false;
  reasoningExpanded.value = -1;
  stickToBottom.value = true;
  visible.value = true;
};
const onClosed = () => {
  controller?.abort();
  controller = null;
  sending.value = false;
};
const stop = () => {
  controller?.abort();
};
const onKeydown = (event: Event | KeyboardEvent) => {
  if (!(event instanceof KeyboardEvent)) return;
  //输入法组合期间的Enter用于确认候选词，不触发发送
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  send();
};
const send = async () => {
  const content = input.value.trim();
  if (!content || sending.value) return;
  messages.value.push({ role: "USER", content, status: "ok" });
  const assistantMsg = reactive<TestChatMessage>({ role: "ASSISTANT", content: "", status: "loading" });
  messages.value.push(assistantMsg);
  input.value = "";
  sending.value = true;
  stickToBottom.value = true;
  scrollToBottom();
  const currentController = new AbortController();
  controller = currentController;
  // 生成窗口计时：首个增量帧到达时开始，done 帧结算
  let firstFrameAt = 0;
  try {
    await fetchEventSource(getEnv("VITE_API_URL") + "/aiChat/test", {
      method: "POST",
      headers: { "Content-Type": "application/json", browserId: fingerprintId },
      body: JSON.stringify({ appId: currentAppId.value, content }),
      signal: currentController.signal,
      openWhenHidden: true,
      async onopen(response) {
        // 校验失败时后端返回JSON（非SSE）：读首块内容判 {"code 解析错误信息
        const reader = response.clone().body?.getReader();
        reader?.read().then(({ value }) => {
          if (!value) return;
          const result = new TextDecoder().decode(value);
          if (result.startsWith('{"code"')) {
            const json = JSON.parse(result);
            assistantMsg.status = "error";
            assistantMsg.content = (json.title ? json.title + "：" : "") + (json.msg || "对话失败");
            sending.value = false;
          }
        });
      },
      onmessage(msg: EventSourceMessage) {
        const frame = JSON.parse(msg.data) as AiChatFrame;
        if (firstFrameAt === 0 && frame.content && (frame.type === "delta" || frame.type === "reasoning")) {
          firstFrameAt = performance.now();
        }
        switch (frame.type) {
          case "delta":
            // 正文首帧输出=思考已结束，立即收起思考过程
            if (!assistantMsg.content && frame.content) collapseReasoning(assistantMsg);
            assistantMsg.content += frame.content || "";
            scrollToBottom();
            break;
          case "reasoning":
            // 思考首帧自动展开正文，后续每帧滚动到底部跟随输出
            if (!assistantMsg.reasoning) reasoningExpanded.value = messages.value.length - 1;
            assistantMsg.reasoning = (assistantMsg.reasoning || "") + (frame.content || "");
            scrollToBottom();
            scrollReasoningBody();
            break;
          case "references":
            assistantMsg.references = frame.references || [];
            break;
          case "done":
            assistantMsg.status = "ok";
            assistantMsg.stats = formatChatStats(firstFrameAt ? Math.round(performance.now() - firstFrameAt) : undefined, frame.usage);
            sending.value = false;
            collapseReasoning(assistantMsg);
            scrollToBottom();
            break;
          case "error":
            assistantMsg.status = "error";
            assistantMsg.content = assistantMsg.content || frame.content || "生成失败";
            sending.value = false;
            collapseReasoning(assistantMsg);
            break;
        }
      },
      onclose() {
        //流已结束但未收到done帧（异常断开）：保留已生成内容
        if (assistantMsg.status === "loading") {
          assistantMsg.status = assistantMsg.content ? "ok" : "error";
          if (!assistantMsg.content) assistantMsg.content = "连接已断开";
          sending.value = false;
          collapseReasoning(assistantMsg);
        }
      },
      onerror(err) {
        //抛出错误阻止库自动重试
        throw err;
      }
    });
  } catch (e) {
    if (assistantMsg.status === "loading") {
      assistantMsg.status = assistantMsg.content ? "ok" : "error";
      if (!assistantMsg.content) {
        assistantMsg.content = currentController.signal.aborted ? "已停止" : "请求失败，请重试";
      }
    }
    sending.value = false;
    collapseReasoning(assistantMsg);
  }
};
/** 思考结束后自动收起思考过程（仅当展开的正是该条消息时收起，不打扰用户对其他消息的手动操作） */
const collapseReasoning = (message: TestChatMessage) => {
  if (reasoningExpanded.value === messages.value.indexOf(message)) reasoningExpanded.value = -1;
};
defineExpose({ open });
</script>
<style lang="scss">
/* el-drawer 默认 teleport 到 body，scoped 选择器在抽屉内部不可靠，统一用非 scoped + 前缀限定 */
.test-chat-drawer {
  .el-drawer__body {
    padding: 12px;
    overflow: hidden;
  }

  .chat-body {
    display: flex;
    flex-direction: column;
    gap: 8px;
    height: 100%;
  }

  .chat-tip {
    flex-shrink: 0;
  }

  .chat-messages {
    flex: 1;
    min-height: 0;
    padding: 4px;
    overflow-y: auto;
  }

  .msg-row {
    display: flex;
    margin-bottom: 12px;

    &.is-user {
      justify-content: flex-end;
    }
  }

  .msg-bubble {
    max-width: 85%;
    padding: 8px 12px;
    font-size: 13px;
    line-height: 1.6;
    word-break: break-word;
    border-radius: 8px;
  }

  .msg-row.is-user .msg-bubble {
    background: var(--el-color-primary-light-9);
    white-space: pre-wrap;
  }

  .msg-row.is-assistant .msg-bubble {
    background: var(--el-fill-color-light);
  }

  .msg-status {
    color: var(--el-text-color-secondary);
  }

  .msg-stats {
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .msg-markdown {
    background: transparent;
    font-size: 13px;

    p {
      margin: 0.35em 0;
    }
  }

  .msg-cursor {
    display: inline-block;
    width: 2px;
    height: 13px;
    margin-left: 2px;
    vertical-align: text-bottom;
    background: var(--el-color-primary);
    animation: test-chat-blink 1s steps(1) infinite;
  }

  .msg-reasoning {
    margin-bottom: 6px;
  }

  .msg-reasoning-head {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    line-height: 1;
    color: var(--el-text-color-secondary);
    cursor: pointer;
    user-select: none;

    .el-icon {
      flex-shrink: 0;
    }
  }

  .msg-reasoning-arrow {
    font-size: 12px;
    transition: transform 0.2s;

    &.is-open {
      transform: rotate(180deg);
    }
  }

  .msg-reasoning-body {
    margin: 6px 0 0;
    padding: 6px 8px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color);
    border-radius: 4px;
    white-space: pre-wrap;
    word-break: break-word;
    max-height: 200px;
    overflow-y: auto;
  }

  .msg-refs {
    padding-top: 8px;
    margin-top: 8px;
    border-top: 1px dashed var(--el-border-color);
  }

  .msg-refs-toggle {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 10px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 999px;
    cursor: pointer;
    user-select: none;

    &:hover {
      color: var(--el-color-primary);
      border-color: var(--el-color-primary-light-7);
    }
  }

  .msg-refs-arrow {
    font-size: 12px;
    transition: transform 0.2s;

    &.is-open {
      transform: rotate(90deg);
    }
  }

  .ref-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 8px;
  }

  .ref-item {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .ref-title {
    font-weight: 600;
    color: var(--el-text-color-regular);
  }

  .ref-score {
    margin-left: 6px;
    font-weight: 400;
    color: var(--el-text-color-placeholder);
  }

  .ref-snippet {
    display: -webkit-box;
    margin-top: 2px;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .chat-input {
    display: flex;
    flex-shrink: 0;
    gap: 8px;
    align-items: flex-end;
  }
}

@keyframes test-chat-blink {
  50% {
    opacity: 0;
  }
}
</style>
