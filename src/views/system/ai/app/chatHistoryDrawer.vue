<template>
  <el-drawer v-model="visible" :title="`聊天记录 - ${appName}`" size="70%" destroy-on-close class="chat-history-drawer">
    <div class="history-body">
      <!-- 人员栏：应用下有聊天记录的人员（后端分页，滚动加载） -->
      <div class="user-pane">
        <div class="user-search">
          <el-input
            v-model="userKeyword"
            placeholder="搜索姓名/账号"
            clearable
            :prefix-icon="Search"
            @input="debouncedUserSearch"
            @keyup.enter="searchUsers"
            @clear="searchUsers"
          />
        </div>
        <div class="user-list" @scroll="onUserScroll">
          <div class="user-item" :class="{ 'is-active': !selectedUserId }" @click="selectUser(null)">
            <span class="user-name">全部人员</span>
          </div>
          <div
            v-for="user in users"
            :key="user.userId"
            class="user-item"
            :class="{ 'is-active': selectedUserId === user.userId }"
            @click="selectUser(user)"
          >
            <span class="user-name" :title="`${user.userName || '未知用户'}${user.account ? `（${user.account}）` : ''}`">
              {{ user.userName || "未知用户" }}
            </span>
            <span v-if="user.account" class="user-account">{{ user.account }}</span>
          </div>
          <div v-if="userLoading" class="user-list-tip">加载中...</div>
          <el-empty v-else-if="!users.length" description="暂无人员" :image-size="50" />
          <div v-else-if="userFinished" class="user-list-tip">没有更多了</div>
        </div>
      </div>
      <!-- 会话栏：应用下全部用户会话 -->
      <div class="session-pane">
        <div class="session-search">
          <el-input
            v-model="titleKeyword"
            placeholder="搜索会话标题"
            clearable
            :prefix-icon="Search"
            @keyup.enter="searchSessions"
            @clear="searchSessions"
          />
        </div>
        <div v-loading="sessionLoading" class="session-list">
          <template v-if="sessions.length">
            <div
              v-for="session in sessions"
              :key="session.id"
              class="session-item"
              :class="{ 'is-active': selectedSession?.id === session.id }"
              @click="selectSession(session)"
            >
              <div class="session-main">
                <div class="session-title" :title="session.title || '(无标题)'">{{ session.title || "(无标题)" }}</div>
                <div class="session-meta">
                  <span class="session-user">{{ session.userName || "未知用户" }}</span>
                  <span>·</span>
                  <span>{{ session.messageCount || 0 }} 条消息</span>
                </div>
                <div class="session-time">{{ session.lastTime || session.createTime || "" }}</div>
              </div>
              <el-popconfirm :hide-after="0" title="删除后聊天记录不可恢复，确定删除？" width="240" @confirm="deleteSession(session)">
                <template #reference>
                  <span class="session-delete" @click.stop>
                    <el-button v-auth="PERMS.AI_CHAT_DELETE" icon="Delete" link type="danger" />
                  </span>
                </template>
              </el-popconfirm>
            </div>
          </template>
          <el-empty v-else-if="!sessionLoading" description="该应用暂无聊天记录" :image-size="60" />
        </div>
        <div v-if="sessionTotal > 0" class="session-pagination">
          <el-pagination
            v-model:current-page="pageNum"
            :disabled="sessionLoading"
            :page-size="pageSize"
            :total="sessionTotal"
            layout="prev, pager, next"
            small
            @current-change="loadSessions"
          />
        </div>
      </div>
      <!-- 消息栏：选中会话的消息明细（只读渲染） -->
      <div v-loading="messageLoading" class="message-pane">
        <template v-if="selectedSession">
          <div class="message-head">
            <span class="message-head-user">{{ selectedSession.userName || "未知用户" }}</span>
            <span class="message-head-title">{{ selectedSession.title || "(无标题)" }}</span>
          </div>
          <div ref="messageListRef" class="message-list">
            <template v-if="messages.length">
              <div
                v-for="(message, index) in messages"
                :key="message.id"
                class="msg-row"
                :class="message.role === 'USER' ? 'is-user' : 'is-assistant'"
              >
                <div class="msg-bubble">
                  <template v-if="message.role === 'ASSISTANT'">
                    <div v-if="message.reasoning" class="msg-reasoning">
                      <div class="msg-reasoning-head" @click="toggleReasoning(index)">
                        <span>思考过程</span>
                        <el-icon class="msg-reasoning-arrow" :class="{ 'is-open': reasoningExpanded === index }"><ArrowDown /></el-icon>
                      </div>
                      <pre v-show="reasoningExpanded === index" class="msg-reasoning-body">{{ message.reasoning }}</pre>
                    </div>
                    <div class="markdown-body msg-markdown" v-html="renderMarkdown(message)"></div>
                    <div v-if="message.status !== 'OK'" class="msg-status">{{ statusText(message.status) }}</div>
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
                            <span v-if="reference.score" class="ref-score">相似度{{ (reference.score * 100).toFixed(0) }}%</span>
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
            <el-empty v-else-if="!messageLoading" description="会话暂无消息" :image-size="60" />
          </div>
        </template>
        <el-empty v-else class="message-empty" description="选择左侧会话查看聊天明细" :image-size="80" />
      </div>
    </div>
  </el-drawer>
</template>
<script lang="ts" setup>
import { nextTick, ref } from "vue";
import { useDebounceFn } from "@vueuse/core";
import { ElMessage } from "element-plus";
import { ArrowDown, ArrowRight, Document, Search } from "@element-plus/icons-vue";
import MarkdownIt from "markdown-it";
import "github-markdown-css/github-markdown.css";
import { aiChatApi } from "@/api/modules/system/ai";
import { getEnv } from "@/config/env";
import { sanitizeHtml } from "@/utils/sanitizeHtml";
import { renderImageMarks, stripImageMarks } from "@/utils/aiImageMark";
import { PERMS } from "@/utils/perms";

defineOptions({ name: "ChatHistoryDrawer" });

/** 历史消息（只读渲染，refsExpanded 为就地展开引用详情的临时状态） */
interface HistoryMessage extends AiChatMessage {
  refsExpanded?: boolean;
}

const md = new MarkdownIt({ html: false });
// markdown 渲染缓存：同一条消息内容与引用未变时复用上次渲染结果
const mdCache = new WeakMap<HistoryMessage, { content: string; references?: AiChatReference[]; html: string }>();

const visible = ref(false);
const appId = ref("");
const appName = ref("");
const sessions = ref<AiChatRecordSession[]>([]);
const sessionTotal = ref(0);
const pageNum = ref(1);
const pageSize = 20;
const sessionLoading = ref(false);
const titleKeyword = ref("");
const users = ref<AiChatRecordUser[]>([]);
const userTotal = ref(0);
const userPageNum = ref(1);
const userPageSize = 20;
const userLoading = ref(false);
const userFinished = ref(false);
const userKeyword = ref("");
const selectedUserId = ref<string | null>(null);
const selectedSession = ref<AiChatRecordSession | null>(null);
const messages = ref<HistoryMessage[]>([]);
const messageLoading = ref(false);
const messageListRef = ref<HTMLDivElement>();
/** 展开思考过程的消息索引（-1 为全部收起） */
const reasoningExpanded = ref(-1);
// 请求序号：响应回来仅当序号仍为最新时才写入，防快速翻页/快速切换会话时旧响应覆盖新响应
let sessionSeq = 0;
let messageSeq = 0;
let userSeq = 0;

/** 渲染助手消息 markdown（标记还原 + 白名单消毒两步法，与用户侧渲染管线一致） */
const renderMarkdown = (message: HistoryMessage) => {
  const content = message.content || "";
  const cached = mdCache.get(message);
  if (cached && cached.content === content && cached.references === message.references) return cached.html;
  const html = sanitizeHtml(renderImageMarks(md.render(content), flatImages(message), buildEmbedUrl));
  mdCache.set(message, { content, references: message.references, html });
  return html;
};

/** 引用配图的平铺列表（标记序号N对应第N张，与后端重编号口径一致） */
const flatImages = (message: HistoryMessage): AiChatReferenceImage[] =>
  (message.references || []).flatMap(reference => reference.images || []);

/** 内嵌图片（source=EMBED）的接口地址（管理端专用图片流端点，不依赖动态页权限） */
const buildEmbedUrl = (image: AiChatReferenceImage): string =>
  getEnv("VITE_API_URL") + "/aiChatRecord/image?imageId=" + String(image.imageId);

/** 非正常完成消息的状态提示（被中断/出错） */
const statusText = (status: AiChatMessageStatus) => {
  if (status === "INTERRUPTED") return "该回复生成被中断";
  if (status === "ERROR") return "该回复生成出错";
  return "";
};

/** 折叠/展开指定消息的思考过程 */
const toggleReasoning = (index: number) => {
  reasoningExpanded.value = reasoningExpanded.value === index ? -1 : index;
};

/** 加载会话列表（打开/翻页/搜索/删除后调用） */
const loadSessions = () => {
  if (!appId.value) return;
  sessionLoading.value = true;
  const seq = ++sessionSeq;
  const params: ReqAiChatRecordParams = { appId: appId.value, pageNum: pageNum.value, pageSize };
  const keyword = titleKeyword.value.trim();
  if (keyword) params.title = keyword;
  if (selectedUserId.value) params.userId = selectedUserId.value;
  aiChatApi()
    .getRecordList(params)
    .then(({ data: pageResult }) => {
      if (seq !== sessionSeq) return;
      sessions.value = pageResult.data;
      // 后端 Long 序列化为字符串（如 "86"），el-pagination 的 total 需数字类型
      sessionTotal.value = Number(pageResult.total);
    })
    .finally(() => {
      if (seq === sessionSeq) sessionLoading.value = false;
    });
};

/** 搜索会话标题（回车/清空触发）：重置回第一页再查询 */
const searchSessions = () => {
  pageNum.value = 1;
  loadSessions();
};

/** 加载人员列：reset=true 从第一页重载，否则追加下一页（滚动触底） */
const loadUsers = (reset = false) => {
  if (!appId.value) return;
  if (reset) {
    userPageNum.value = 1;
    userFinished.value = false;
  } else if (userLoading.value || userFinished.value) {
    return;
  }
  userLoading.value = true;
  const seq = ++userSeq;
  const params: ReqAiChatRecordUserParams = { appId: appId.value, pageNum: userPageNum.value, pageSize: userPageSize };
  const keyword = userKeyword.value.trim();
  if (keyword) params.keyword = keyword;
  aiChatApi()
    .getRecordUsers(params)
    .then(({ data: pageResult }) => {
      if (seq !== userSeq) return;
      const rows = pageResult.data || [];
      users.value = reset ? rows : [...users.value, ...rows];
      // 后端 Long 序列化为字符串，total 需转数字比较
      userTotal.value = Number(pageResult.total);
      userFinished.value = users.value.length >= userTotal.value;
    })
    .finally(() => {
      if (seq === userSeq) userLoading.value = false;
    });
};

/** 人员姓名/账号搜索（输入防抖走后端，基于全量人员） */
const debouncedUserSearch = useDebounceFn(() => loadUsers(true), 300);

/** 人员姓名/账号搜索立即触发（回车/清空） */
const searchUsers = () => loadUsers(true);

/** 人员列表滚动触底加载下一页 */
const onUserScroll = (event: Event) => {
  const el = event.target as HTMLElement;
  if (el.scrollHeight - el.scrollTop - el.clientHeight < 24) loadUsers();
};

/** 选中人员（null=全部人员），重置会话分页并按人员过滤 */
const selectUser = (user: AiChatRecordUser | null) => {
  const userId = user?.userId ?? null;
  if (selectedUserId.value === userId) return;
  selectedUserId.value = userId;
  pageNum.value = 1;
  loadSessions();
};

/** 选中会话并加载消息明细（管理端不校验会话归属） */
const selectSession = (session: AiChatRecordSession) => {
  selectedSession.value = session;
  messages.value = [];
  reasoningExpanded.value = -1;
  messageLoading.value = true;
  const seq = ++messageSeq;
  aiChatApi()
    .getRecordMessages(session.id)
    .then(({ data }) => {
      if (seq !== messageSeq) return;
      messages.value = data || [];
      scrollToBottom();
    })
    .finally(() => {
      if (seq === messageSeq) messageLoading.value = false;
    });
};

/** 消息区滚动到底部（历史明细默认展示最新） */
const scrollToBottom = async () => {
  await nextTick();
  if (messageListRef.value) messageListRef.value.scrollTop = messageListRef.value.scrollHeight;
};

/** 删除会话（级联删除消息不可恢复）：删除当前选中会话时清空明细，当页删空且非首页时回退一页 */
const deleteSession = (session: AiChatRecordSession) => {
  aiChatApi()
    .deleteRecordSession(session.id)
    .then(() => {
      ElMessage.success("删除成功！");
      if (selectedSession.value?.id === session.id) {
        selectedSession.value = null;
        messages.value = [];
      }
      if (sessions.value.length === 1 && pageNum.value > 1) pageNum.value -= 1;
      // 当前筛选人员的最后一个会话被删除：该人员已无聊天记录，回到全部人员
      if (selectedUserId.value && !titleKeyword.value.trim() && sessionTotal.value === 1) {
        selectedUserId.value = null;
        loadUsers(true);
      }
      loadSessions();
    });
};

const open = (row: AiAppVO) => {
  appId.value = row.id;
  appName.value = row.name;
  pageNum.value = 1;
  titleKeyword.value = "";
  sessions.value = [];
  sessionTotal.value = 0;
  selectedSession.value = null;
  messages.value = [];
  reasoningExpanded.value = -1;
  userKeyword.value = "";
  selectedUserId.value = null;
  users.value = [];
  userTotal.value = 0;
  userFinished.value = false;
  visible.value = true;
  loadUsers(true);
  loadSessions();
};

defineExpose({ open });
</script>
<style lang="scss">
/* el-drawer 默认 teleport 到 body，scoped 选择器在抽屉内部不可靠，统一用非 scoped + 前缀限定 */
.chat-history-drawer {
  .el-drawer__body {
    padding: 12px;
    overflow: hidden;
  }

  .history-body {
    display: flex;
    gap: 12px;
    height: 100%;
  }

  /* 左侧人员栏 */
  .user-pane {
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    width: 200px;
    padding-right: 12px;
    border-right: 1px solid var(--el-border-color-lighter);
  }

  .user-search {
    flex-shrink: 0;
    margin-bottom: 8px;
  }

  .user-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  .user-item {
    padding: 7px 10px;
    margin-bottom: 4px;
    font-size: 13px;
    color: var(--el-text-color-regular);
    cursor: pointer;
    border-radius: 6px;

    &:hover {
      background: var(--el-fill-color-light);
    }

    &.is-active {
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);

      .user-account {
        color: var(--el-color-primary-light-3);
      }
    }
  }

  .user-name {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .user-account {
    display: block;
    overflow: hidden;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .user-list-tip {
    padding: 6px 0;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
    text-align: center;
  }

  /* 左侧会话栏 */
  .session-pane {
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    width: 280px;
    padding-right: 12px;
    border-right: 1px solid var(--el-border-color-lighter);
  }

  .session-search {
    flex-shrink: 0;
    margin-bottom: 8px;
  }

  .session-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  .session-item {
    position: relative;
    padding: 8px 10px;
    margin-bottom: 6px;
    border-radius: 6px;
    cursor: pointer;

    &:hover {
      background: var(--el-fill-color-light);
    }

    &.is-active {
      background: var(--el-color-primary-light-9);
    }
  }

  .session-main {
    padding-right: 24px;
  }

  .session-title {
    overflow: hidden;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .session-meta {
    display: flex;
    gap: 4px;
    align-items: center;
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .session-time {
    margin-top: 2px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  .session-delete {
    position: absolute;
    top: 6px;
    right: 6px;
    visibility: hidden;
  }

  .session-item:hover .session-delete {
    visibility: visible;
  }

  .session-pagination {
    display: flex;
    flex-shrink: 0;
    justify-content: center;
    padding-top: 8px;
  }

  /* 右侧消息栏 */
  .message-pane {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .message-head {
    display: flex;
    flex-shrink: 0;
    gap: 8px;
    align-items: baseline;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .message-head-user {
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .message-head-title {
    overflow: hidden;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .message-list {
    flex: 1;
    min-height: 0;
    padding: 8px 4px 4px;
    overflow-y: auto;
  }

  .message-empty {
    flex: 1;
  }

  /* 消息渲染（与试聊抽屉同一套标记还原 + 消毒管线） */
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
}
</style>