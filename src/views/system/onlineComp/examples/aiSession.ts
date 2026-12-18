import type { OnlineCompExample } from "./types";

const PC_SOURCE = `<template>
  <div class="ai-session">
    <el-alert
      v-if="!appId"
      type="warning"
      :closable="false"
      show-icon
      title="请在属性面板选择已发布的 AI 应用"
    />
    <div class="ai-session__body">
      <aside class="ai-session__list">
        <div class="ai-session__head">
          <span class="ai-session__head-title">历史会话</span>
          <el-button link size="small" :loading="sessionLoading" @click="loadSessions">刷新</el-button>
        </div>
        <div
          v-for="item in sessions"
          :key="item.id"
          class="ai-session__item"
          :class="{ 'is-active': item.id === sessionId }"
          @click="openSession(item.id)"
        >
          <span class="ai-session__title">{{ item.title || "未命名会话" }}</span>
          <el-button link type="danger" size="small" @click.stop="removeSession(item.id)">删除</el-button>
        </div>
        <el-empty v-if="!sessions.length" description="暂无会话" :image-size="50" />
      </aside>
      <section class="ai-session__chat">
        <div class="ai-session__messages">
          <div
            v-for="msg in messages"
            :key="msg.id"
            class="ai-session__msg"
            :class="msg.role === 'USER' ? 'is-user' : 'is-assistant'"
          >
            <span class="ai-session__role">{{ msg.role === "USER" ? "我" : "AI" }}</span>
            <div class="ai-session__content">{{ msg.content }}</div>
          </div>
          <el-empty v-if="!messages.length" description="选择会话或直接提问" :image-size="50" />
        </div>
        <div class="ai-session__input">
          <el-input
            v-model="input"
            :disabled="streaming || !appId"
            placeholder="输入问题，回车发送"
            @keyup.enter="send"
          />
          <el-button type="primary" :loading="streaming" :disabled="!appId || !input.trim()" @click="send">
            发送
          </el-button>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { onlineComponentSdk as sdk } from "@open-loom.com/sdk";

interface AiSession {
  id: string;
  title?: string;
}

interface AiMessage {
  id: string;
  sessionId: string;
  seq: number;
  role: "USER" | "ASSISTANT";
  content?: string;
  status: "OK" | "INTERRUPTED" | "ERROR";
}

interface OnlineHost {
  pageId?: string;
}

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    appId?: string;
    pageSize?: number;
    __host?: OnlineHost;
  }>(),
  {
    modelValue: "",
    appId: "",
    pageSize: 20,
    __host: () => ({})
  }
);

const emit = defineEmits<{ "update:modelValue": [value: string]; change: [value: string] }>();

const sessions = ref<AiSession[]>([]);
const messages = ref<AiMessage[]>([]);
const sessionId = ref<string | null>(props.modelValue || null);
const input = ref("");
const streaming = ref(false);
const sessionLoading = ref(false);

const pageId = computed(() => props.__host?.pageId || undefined);

async function loadSessions() {
  if (!props.appId) return;
  sessionLoading.value = true;
  try {
    const page = await sdk.ai.sessions({
      appId: props.appId,
      pageId: pageId.value,
      pageNum: 1,
      pageSize: props.pageSize
    });
    sessions.value = page.list;
  } finally {
    sessionLoading.value = false;
  }
}

async function openSession(id: string) {
  sessionId.value = id;
  emit("update:modelValue", id);
  emit("change", id);
  messages.value = await sdk.ai.messages(id);
}

async function removeSession(id: string) {
  try {
    await sdk.ui.confirm("删除后不可恢复，确定删除该会话？");
  } catch {
    return;
  }
  await sdk.ai.deleteSession(id);
  sessions.value = sessions.value.filter(item => item.id !== id);
  if (sessionId.value === id) {
    sessionId.value = null;
    messages.value = [];
    emit("update:modelValue", "");
  }
}

function send() {
  const content = input.value.trim();
  if (!content || streaming.value || !props.appId) return;
  input.value = "";
  const stamp = Date.now();
  messages.value = [
    ...messages.value,
    { id: "local-" + stamp, sessionId: sessionId.value ?? "", seq: 0, role: "USER", content, status: "OK" },
    { id: "reply-" + stamp, sessionId: sessionId.value ?? "", seq: 0, role: "ASSISTANT", content: "", status: "OK" }
  ];
  const replyIndex = messages.value.length - 1;
  streaming.value = true;
  const handle = sdk.ai.chatStream(
    { appId: props.appId, sessionId: sessionId.value, content, pageId: pageId.value },
    {
      onMeta: id => {
        sessionId.value = id;
        emit("update:modelValue", id);
      },
      onDelta: text => {
        const item = messages.value[replyIndex];
        if (item) item.content = (item.content ?? "") + text;
      },
      onDone: () => {
        streaming.value = false;
        void loadSessions();
      },
      onError: message => {
        const item = messages.value[replyIndex];
        if (item) {
          item.content = item.content || message;
          item.status = "ERROR";
        }
        streaming.value = false;
      },
      onClose: () => {
        streaming.value = false;
      }
    }
  );
  void handle.done.finally(() => {
    streaming.value = false;
  });
}

onMounted(() => {
  void loadSessions();
});
<\/script>

<style scoped>
.ai-session {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  height: 420px;
}
.ai-session__body {
  display: flex;
  flex: 1;
  min-height: 0;
  border: 1px solid #ebeef5;
  border-radius: 6px;
  overflow: hidden;
}
.ai-session__list {
  width: 200px;
  flex: none;
  border-right: 1px solid #ebeef5;
  overflow-y: auto;
  background: #fafafa;
}
.ai-session__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border-bottom: 1px solid #ebeef5;
}
.ai-session__head-title {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}
.ai-session__item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  cursor: pointer;
  border-bottom: 1px solid #f2f3f5;
}
.ai-session__item.is-active {
  background: #ecf5ff;
}
.ai-session__title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  color: #606266;
}
.ai-session__chat {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
}
.ai-session__messages {
  flex: 1;
  min-height: 0;
  padding: 10px;
  overflow-y: auto;
}
.ai-session__msg {
  margin-bottom: 10px;
}
.ai-session__role {
  display: inline-block;
  margin-bottom: 2px;
  font-size: 12px;
  color: #909399;
}
.ai-session__content {
  padding: 8px 10px;
  border-radius: 6px;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  background: #f4f4f5;
  color: #303133;
}
.ai-session__msg.is-user .ai-session__content {
  background: #ecf5ff;
}
.ai-session__input {
  display: flex;
  gap: 8px;
  padding: 8px;
  border-top: 1px solid #ebeef5;
}
</style>
`;

const MOBILE_SOURCE = `<template>
  <div class="ai-session">
    <van-notice-bar v-if="!appId" left-icon="info-o" text="请在属性面板选择已发布的 AI 应用" />
    <div class="ai-session__sessions">
      <div class="ai-session__head">
        <span>历史会话</span>
        <van-icon name="replay" @click="loadSessions" />
      </div>
      <div
        v-for="item in sessions"
        :key="item.id"
        class="ai-session__item"
        :class="{ 'is-active': item.id === sessionId }"
        @click="openSession(item.id)"
      >
        <span class="ai-session__title">{{ item.title || "未命名会话" }}</span>
        <van-icon name="delete-o" @click.stop="removeSession(item.id)" />
      </div>
      <div v-if="!sessions.length" class="ai-session__empty">暂无会话</div>
    </div>
    <div class="ai-session__messages">
      <div
        v-for="msg in messages"
        :key="msg.id"
        class="ai-session__msg"
        :class="msg.role === 'USER' ? 'is-user' : 'is-assistant'"
      >
        <div class="ai-session__content">{{ msg.content }}</div>
      </div>
      <div v-if="!messages.length" class="ai-session__empty">选择会话或直接提问</div>
    </div>
    <div class="ai-session__input">
      <van-field v-model="input" placeholder="输入问题" :disabled="streaming || !appId" />
      <van-button size="small" type="primary" :loading="streaming" :disabled="!appId || !input.trim()" @click="send">
        发送
      </van-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { onlineComponentSdk as sdk } from "@open-loom.com/sdk";

interface AiSession {
  id: string;
  title?: string;
}

interface AiMessage {
  id: string;
  sessionId: string;
  seq: number;
  role: "USER" | "ASSISTANT";
  content?: string;
  status: "OK" | "INTERRUPTED" | "ERROR";
}

interface OnlineHost {
  pageId?: string;
}

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    appId?: string;
    pageSize?: number;
    __host?: OnlineHost;
  }>(),
  {
    modelValue: "",
    appId: "",
    pageSize: 20,
    __host: () => ({})
  }
);

const emit = defineEmits<{ "update:modelValue": [value: string]; change: [value: string] }>();

const sessions = ref<AiSession[]>([]);
const messages = ref<AiMessage[]>([]);
const sessionId = ref<string | null>(props.modelValue || null);
const input = ref("");
const streaming = ref(false);

const pageId = computed(() => props.__host?.pageId || undefined);

async function loadSessions() {
  if (!props.appId) return;
  const page = await sdk.ai.sessions({
    appId: props.appId,
    pageId: pageId.value,
    pageNum: 1,
    pageSize: props.pageSize
  });
  sessions.value = page.list;
}

async function openSession(id: string) {
  sessionId.value = id;
  emit("update:modelValue", id);
  messages.value = await sdk.ai.messages(id);
}

async function removeSession(id: string) {
  try {
    await sdk.ui.confirm("删除后不可恢复，确定删除该会话？");
  } catch {
    return;
  }
  await sdk.ai.deleteSession(id);
  sessions.value = sessions.value.filter(item => item.id !== id);
  if (sessionId.value === id) {
    sessionId.value = null;
    messages.value = [];
    emit("update:modelValue", "");
  }
}

function send() {
  const content = input.value.trim();
  if (!content || streaming.value || !props.appId) return;
  input.value = "";
  const stamp = Date.now();
  messages.value = [
    ...messages.value,
    { id: "local-" + stamp, sessionId: sessionId.value ?? "", seq: 0, role: "USER", content, status: "OK" },
    { id: "reply-" + stamp, sessionId: sessionId.value ?? "", seq: 0, role: "ASSISTANT", content: "", status: "OK" }
  ];
  const replyIndex = messages.value.length - 1;
  streaming.value = true;
  const handle = sdk.ai.chatStream(
    { appId: props.appId, sessionId: sessionId.value, content, pageId: pageId.value },
    {
      onMeta: id => {
        sessionId.value = id;
        emit("update:modelValue", id);
      },
      onDelta: text => {
        const item = messages.value[replyIndex];
        if (item) item.content = (item.content ?? "") + text;
      },
      onDone: () => {
        streaming.value = false;
        void loadSessions();
      },
      onError: message => {
        const item = messages.value[replyIndex];
        if (item) {
          item.content = item.content || message;
          item.status = "ERROR";
        }
        streaming.value = false;
      },
      onClose: () => {
        streaming.value = false;
      }
    }
  );
  void handle.done.finally(() => {
    streaming.value = false;
  });
}

onMounted(() => {
  void loadSessions();
});
<\/script>

<style scoped>
.ai-session {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}
.ai-session__sessions {
  max-height: 180px;
  overflow-y: auto;
  border: 1px solid #ebedf0;
  border-radius: 8px;
}
.ai-session__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  font-size: 13px;
  color: #323233;
  background: #f7f8fa;
}
.ai-session__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  font-size: 14px;
  color: #323233;
  border-top: 1px solid #f2f3f5;
}
.ai-session__item.is-active {
  color: #1989fa;
  background: #ecf5ff;
}
.ai-session__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ai-session__messages {
  min-height: 200px;
  max-height: 320px;
  overflow-y: auto;
  padding: 8px 0;
}
.ai-session__msg {
  display: flex;
  margin-bottom: 10px;
}
.ai-session__msg.is-user {
  justify-content: flex-end;
}
.ai-session__content {
  max-width: 80%;
  padding: 8px 12px;
  border-radius: 10px;
  font-size: 14px;
  line-height: 1.6;
  white-space: pre-wrap;
  background: #f2f3f5;
  color: #323233;
}
.ai-session__msg.is-user .ai-session__content {
  background: #1989fa;
  color: #fff;
}
.ai-session__empty {
  padding: 20px 0;
  text-align: center;
  font-size: 13px;
  color: #969799;
}
.ai-session__input {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
`;

const META = JSON.stringify(
  {
    isContainer: false,
    respondsTo: [],
    slots: [],
    defaultSchema: { props: { appId: "", pageSize: 20 } },
    propConfigs: [
      { name: "appId", label: "AI 应用", type: "ai-app-select", placeholder: "选择已发布的应用" },
      { name: "pageSize", label: "会话条数", type: "number", defaultValue: 20 }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "会话切换",
        description: "当前会话 ID 变化时触发",
        params: [{ name: "value", type: "string", description: "会话 ID" }]
      }
    ],
    methods: []
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "ai-session",
  name: "AI 历史会话",
  code: "ai-session",
  description:
    "AI 对话：sdk.ai.sessions 拉历史会话、messages 回显消息、deleteSession 删除会话，chatStream 流式续聊并自动刷新会话列表。",
  meta: META,
  sourcePc: PC_SOURCE,
  sourceMobile: MOBILE_SOURCE
};

export default example;
