<template>
  <el-dialog
    v-model="visible"
    :title="isEdit ? '编辑接口（代码类型）' : '新增接口（代码类型）'"
    width="75%"
    destroy-on-close
    draggable
    align-center
    :close-on-click-modal="false"
    class="api-code-dialog"
  >
    <!-- 接口名称 -->
    <div class="name-bar">
      <span class="name-label">接口名称：</span>
      <el-input v-model="apiName" placeholder="请输入接口名称" style="width: 300px" />
      <span class="name-label" style="margin-left: 16px">缓存时长（秒）：</span>
      <el-input-number
        v-model="cacheDuration"
        :min="0"
        :step="1"
        :precision="0"
        controls-position="right"
        placeholder="空=全局默认"
        style="width: 150px"
      />
      <span class="cache-hint">空=全局默认，0=禁用</span>
    </div>

    <div class="dialog-body">
      <!-- 左侧面板 -->
      <div class="left-panel">
        <div class="hint-section">
          <div class="section-title">可用参数 <span class="section-hint">（点击插入）</span></div>
          <div class="hint-list">
            <div class="hint-item">
              <code class="hint-code" @click="insertAtCursor('formData')">formData</code>
              <span class="hint-type">object</span>
              <span class="hint-desc">表单数据对象</span>
            </div>
            <div class="hint-item">
              <code class="hint-code" @click="insertAtCursor('api')">api</code>
              <span class="hint-type">ComponentAPI</span>
              <span class="hint-desc">组件操作 API</span>
            </div>
            <div class="hint-item">
              <code class="hint-code" @click="insertAtCursor('http')">http</code>
              <span class="hint-type">RequestHttp</span>
              <span class="hint-desc">HTTP 请求实例</span>
            </div>
            <div class="hint-item">
              <code class="hint-code" @click="insertAtCursor('params')">params</code>
              <span class="hint-type">object</span>
              <span class="hint-desc">调用方传入的额外参数（如表格分页/搜索参数）</span>
            </div>
          </div>

          <div class="section-title">组件操作 API <span class="section-hint">（点击插入）</span></div>
          <div class="hint-list hint-list-vertical">
            <div class="hint-item">
              <span class="hint-desc">获取组件当前值</span>
              <code class="hint-code" @click="insertAtCursor('api.getValue()')"
                >api.getValue(<span class="code-params">id:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">设置组件值</span>
              <code class="hint-code" @click="insertAtCursor('api.setValue()')"
                >api.setValue(<span class="code-params">id:</span><span class="code-type">string</span>,
                <span class="code-params">value:</span><span class="code-type">any</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">读取组件属性</span>
              <code class="hint-code" @click="insertAtCursor('api.getProp()')"
                >api.getProp(<span class="code-params">id:</span><span class="code-type">string</span>,
                <span class="code-params">propName:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">获取组件schema</span>
              <code class="hint-code" @click="insertAtCursor('api.getSchema()')"
                >api.getSchema(<span class="code-params">id:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">滚动定位到组件</span>
              <code class="hint-code" @click="insertAtCursor('api.scrollTo()')"
                >api.scrollTo(<span class="code-params">id:</span><span class="code-type">string</span>,
                <span class="code-params">options?:</span><span class="code-type">ScrollIntoViewOptions</span>)</code
              >
            </div>
          </div>

          <div class="section-title">消息提示 <span class="section-hint">（点击插入）</span></div>
          <div class="hint-list hint-list-vertical">
            <div class="hint-item">
              <span class="hint-desc">普通消息</span>
              <code class="hint-code" @click="insertAtCursor('api.message()')"
                >api.message(<span class="code-params">msg:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">成功消息</span>
              <code class="hint-code" @click="insertAtCursor('api.message.success()')"
                >api.message.success(<span class="code-params">msg:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">警告消息</span>
              <code class="hint-code" @click="insertAtCursor('api.message.warning()')"
                >api.message.warning(<span class="code-params">msg:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">信息消息</span>
              <code class="hint-code" @click="insertAtCursor('api.message.info()')"
                >api.message.info(<span class="code-params">msg:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">错误消息</span>
              <code class="hint-code" @click="insertAtCursor('api.message.error()')"
                >api.message.error(<span class="code-params">msg:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">关闭所有消息</span>
              <code class="hint-code" @click="insertAtCursor('api.message.closeAll()')">api.message.closeAll()</code>
            </div>
          </div>

          <div class="section-title">对话框 <span class="section-hint">（点击插入）</span></div>
          <div class="hint-list hint-list-vertical">
            <div class="hint-item">
              <span class="hint-desc">确认对话框（返回 Promise&lt;boolean&gt;）</span>
              <code class="hint-code" @click="insertAtCursor('api.dialog.confirm()')"
                >api.dialog.confirm(<span class="code-params">msg:</span><span class="code-type">string</span>,
                <span class="code-params">title?:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">输入对话框（返回 Promise&lt;string&gt;）</span>
              <code class="hint-code" @click="insertAtCursor('api.dialog.prompt()')"
                >api.dialog.prompt(<span class="code-params">msg:</span><span class="code-type">string</span>,
                <span class="code-params">title?:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">提示对话框（返回 Promise&lt;void&gt;）</span>
              <code class="hint-code" @click="insertAtCursor('api.dialog.alert()')"
                >api.dialog.alert(<span class="code-params">msg:</span><span class="code-type">string</span>,
                <span class="code-params">title?:</span><span class="code-type">string</span>)</code
              >
            </div>
          </div>

          <div class="section-title">通知 <span class="section-hint">（点击插入）</span></div>
          <div class="hint-list hint-list-vertical">
            <div class="hint-item">
              <span class="hint-desc">普通通知</span>
              <code class="hint-code" @click="insertAtCursor('api.notify()')"
                >api.notify(<span class="code-params">options:</span><span class="code-type">object</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">成功通知</span>
              <code class="hint-code" @click="insertAtCursor('api.notify.success()')"
                >api.notify.success(<span class="code-params">msg:</span><span class="code-type">string</span>,
                <span class="code-params">title?:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">警告通知</span>
              <code class="hint-code" @click="insertAtCursor('api.notify.warning()')"
                >api.notify.warning(<span class="code-params">msg:</span><span class="code-type">string</span>,
                <span class="code-params">title?:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">信息通知</span>
              <code class="hint-code" @click="insertAtCursor('api.notify.info()')"
                >api.notify.info(<span class="code-params">msg:</span><span class="code-type">string</span>,
                <span class="code-params">title?:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">错误通知</span>
              <code class="hint-code" @click="insertAtCursor('api.notify.error()')"
                >api.notify.error(<span class="code-params">msg:</span><span class="code-type">string</span>,
                <span class="code-params">title?:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">关闭所有通知</span>
              <code class="hint-code" @click="insertAtCursor('api.notify.closeAll()')">api.notify.closeAll()</code>
            </div>
          </div>

          <div class="section-title">HTTP 请求方法 <span class="section-hint">（点击插入）</span></div>
          <div class="hint-list hint-list-vertical">
            <div class="hint-item">
              <span class="hint-desc">发送 GET 请求</span>
              <code class="hint-code" @click="insertAtCursor('http.get()')"
                >http.get(<span class="code-params">url:</span><span class="code-type">string</span>,
                <span class="code-params">params:</span><span class="code-type">object</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">发送 POST 请求</span>
              <code class="hint-code" @click="insertAtCursor('http.post()')"
                >http.post(<span class="code-params">url:</span><span class="code-type">string</span>,
                <span class="code-params">data:</span><span class="code-type">object</span>)</code
              >
            </div>
          </div>

          <div class="section-title">要求</div>
          <div class="requirement-tip">函数必须有返回值（<code>return</code>），返回的数据将作为接口调用结果。</div>

          <div class="section-title">示例代码</div>
          <pre class="code-example" v-html="highlightedExampleCode" />

          <div class="section-title" style="margin-top: 12px">scrollTo 说明</div>
          <div class="code-example" v-html="highlightedScrollToDoc" />
        </div>

        <!-- 组件树 -->
        <div class="tree-section">
          <div class="section-title">组件列表 <span class="section-hint">（点击插入ID）</span></div>
          <el-scrollbar class="tree-scroll">
            <el-tree
              :data="componentTreeData"
              node-key="id"
              :props="{ label: 'label', children: 'children' }"
              default-expand-all
              :expand-on-click-node="false"
            >
              <template #default="{ data }">
                <span
                  class="tree-node"
                  :class="{ 'is-highlighted': highlightedTreeNodeId === data.id }"
                  @mouseenter="onTreeNodeHoverEnter(data)"
                  @mouseleave="onTreeNodeHoverLeave()"
                >
                  <span class="node-label" :class="{ 'is-hidden': data.hidden }">{{ data.label || data.type }}</span>
                  <span class="node-id">{{ data.id }}</span>
                  <span v-if="data.field" class="node-field">{{ data.field }}</span>
                  <span class="node-actions">
                    <el-tooltip effect="dark" content="插入组件ID" placement="top" :enterable="false">
                      <Icon
                        class="insert-btn"
                        icon="carbon:container-image-push"
                        width="20"
                        @click.stop="insertIdAtCursor(data.id)"
                      />
                    </el-tooltip>
                  </span>
                </span>
              </template>
            </el-tree>
          </el-scrollbar>
        </div>
      </div>

      <!-- 右侧编辑器 -->
      <div class="right-panel">
        <MonacoEditor
          ref="monacoRef"
          v-model="codeContent"
          language="javascript"
          height="100%"
          :minimap="false"
          :completion-provider="completionProvider"
          :hover-provider="hoverProvider"
          @editor-ready="onEditorReady"
        />
      </div>
    </div>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" @click="handleConfirm">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, watch, computed, onBeforeUnmount } from "vue";
import { ElMessage } from "element-plus";
import * as monaco from "@/components/MonacoEditor/monaco";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import type { CompletionProviderConfig } from "@/components/MonacoEditor/index.vue";
import type { HoverProviderConfig } from "@/components/MonacoEditor/index.vue";
import { useDesigner } from "../hooks/useDesigner";
import { flattenComponentList, buildComponentTreeData } from "../utils/componentTree";
import { provideApiCompletion } from "../utils/codeCompletion";
import { useComponentCodeHighlight } from "../hooks/useComponentCodeHighlight";
import { Icon } from "@iconify/vue/dist/offline";

defineOptions({ name: "ApiCodeDialog" });

const visible = defineModel<boolean>("visible", { default: false });

const props = defineProps<{
  initialName?: string;
  initialCode?: string;
  initialCacheDuration?: number;
  isEdit?: boolean;
  /** 已有接口名称列表（用于重复校验） */
  existingNames?: string[];
}>();

const emit = defineEmits<{
  confirm: [data: { name: string; code: string; cacheDuration?: number }];
}>();

const designerStore = useDesigner();

const apiName = ref("");
const codeContent = ref("");
const cacheDuration = ref<number | undefined>(undefined);
const monacoRef = ref<InstanceType<typeof MonacoEditor> | null>(null);

/** 监听对话框打开/关闭（光标监听由 editorReady 回调挂载，不依赖时序） */
watch(visible, val => {
  if (val) {
    apiName.value = props.initialName || "";
    codeContent.value = props.initialCode || "";
    cacheDuration.value = props.initialCacheDuration;
    // 重建编辑器前清掉上一轮可能残留的错误标记
    clearErrors();
  } else {
    // 对话框关闭时清理高亮状态与错误标记
    resetHighlight();
    clearErrors();
  }
});

/** 组件树数据（额外子组件保留完整子树） */
const componentTreeData = computed(() =>
  buildComponentTreeData(designerStore.pageSchema.components, { recurseExtraChildren: true })
);

/** 示例代码 */
const exampleCode = `// 代码类型接口必须返回数据
// params 包含调用方传入的额外参数（如 ProTable 的分页/搜索参数）
// 例如：params.pageNum, params.pageSize, 以及搜索表单字段
async function fetchData() {
  const res = await http.get("/api/users", {
    pageNum: params.pageNum || 1,
    pageSize: params.pageSize || 25,
    ...params
  });
  return res.data;
}
// 滚动定位：api.scrollTo(id, options?) 滚动页面使组件可见
api.scrollTo("input1", { behavior: "smooth", block: "center" });
return fetchData();`;

/** 简单 JS 高亮 */
function highlightJS(code: string): string {
  const keywords = new Set([
    "const",
    "let",
    "var",
    "function",
    "return",
    "if",
    "else",
    "for",
    "while",
    "async",
    "await",
    "new",
    "try",
    "catch"
  ]);
  const literals = new Set(["true", "false", "null", "undefined"]);
  const isIdChar = (c: string) => /[a-zA-Z_$\d]/.test(c);
  const result: string[] = [];
  let i = 0;
  while (i < code.length) {
    const ch = code[i];
    if (ch === "/" && code[i + 1] === "/") {
      let end = code.indexOf("\n", i);
      if (end === -1) end = code.length;
      result.push(`<span class="hl-comment">${escapeHtml(code.slice(i, end))}</span>`);
      i = end;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      let j = i + 1;
      while (j < code.length && code[j] !== quote) {
        if (code[j] === "\\") j++;
        j++;
      }
      j++;
      result.push(`<span class="hl-string">${escapeHtml(code.slice(i, j))}</span>`);
      i = j;
      continue;
    }
    if (/\d/.test(ch)) {
      let j = i;
      while (j < code.length && /[\d.]/.test(code[j])) j++;
      result.push(`<span class="hl-number">${code.slice(i, j)}</span>`);
      i = j;
      continue;
    }
    if (/[a-zA-Z_$]/.test(ch)) {
      let j = i;
      while (j < code.length && isIdChar(code[j])) j++;
      const word = code.slice(i, j);
      if (keywords.has(word)) result.push(`<span class="hl-keyword">${word}</span>`);
      else if (literals.has(word)) result.push(`<span class="hl-literal">${word}</span>`);
      else if (j < code.length && code[j] === "(") result.push(`<span class="hl-function">${escapeHtml(word)}</span>`);
      else result.push(escapeHtml(word));
      i = j;
      continue;
    }
    result.push(escapeHtml(ch));
    i++;
  }
  return result.join("");
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const highlightedExampleCode = computed(() => highlightJS(exampleCode));

/** api.scrollTo 使用说明（高亮，与 EventCodeDialog 一致） */
const scrollToDoc = `// api.scrollTo(id: string, options?: ScrollIntoViewOptions)
//
// 滚动页面使组件可见
//
// 参数：
//   id      - 组件ID；动态行/卡片列表/循环容器内的重复组件
//             使用复合键 \${容器ID}_\${行索引}_\${组件ID}（行索引从 0 开始；负索引 -N 表示倒数第 N 行，-1 为最后一行）
//   options - 可选，滚动行为，不传等同 scrollIntoView(true)（滚到元素顶部）
//             block    垂直对齐：start / center / end / nearest
//             behavior 滚动方式：auto / instant / smooth
//             inline   水平对齐：start / center / end / nearest
//
// 示例：
api.scrollTo("input1"); // 滚动到组件顶部
api.scrollTo("input1", { behavior: "smooth", block: "center" }); // 平滑滚动并居中
api.scrollTo("rows1_2_input1"); // 滚动到动态行rows1第3行(索引2)中的组件`;

const highlightedScrollToDoc = computed(() => highlightJS(scrollToDoc));

// ============================================================
// Monaco Provider：自动补全（可用变量 / api 方法 / 组件 ID / 导出方法）
// ============================================================

/** 扁平化组件列表（用于组件 ID 提示与 ID→type 反查，含标签/头部/底部子组件） */
const flatComponents = computed(() => flattenComponentList(designerStore.pageSchema.components, true));

const completionProvider = computed<CompletionProviderConfig>(() => ({
  triggerCharacters: ['"', "'", "(", "."],
  provideCompletionItems: (model: monaco.editor.ITextModel, position: monaco.Position) => {
    const lineContent = model.getLineContent(position.lineNumber);
    const textBefore = lineContent.substring(0, position.column - 1);
    const word = model.getWordUntilPosition(position);
    const range = {
      startLineNumber: position.lineNumber,
      startColumn: word.startColumn,
      endLineNumber: position.lineNumber,
      endColumn: word.endColumn
    };

    // api 相关提示统一由共享模块处理（方法列表 / message、dialog、notify 子方法 /
    // callMethod 第二参数组件方法 / api.xxx( 第一参数组件 ID）
    const apiCompletion = provideApiCompletion(textBefore, model, position, flatComponents.value, {
      device: designerStore.device
    });
    if (apiCompletion) return apiCompletion;

    // http. 后面 → 提示请求方法
    if (textBefore.match(/http\.(\w*)$/)) {
      return {
        suggestions: [
          {
            label: "get",
            kind: monaco.languages.CompletionItemKind.Method,
            insertText: 'get("${1}")',
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            detail: "发送 GET 请求",
            documentation: {
              value: "**http.get(url: string, params: object)**\n\n发送 GET 请求\n\n- `url`: 请求地址\n- `params`: 查询参数对象"
            },
            sortText: "0",
            range
          },
          {
            label: "post",
            kind: monaco.languages.CompletionItemKind.Method,
            insertText: 'post("${1}")',
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            detail: "发送 POST 请求",
            documentation: {
              value: "**http.post(url: string, data: object)**\n\n发送 POST 请求\n\n- `url`: 请求地址\n- `data`: 请求体对象"
            },
            sortText: "1",
            range
          }
        ]
      };
    }

    // 默认：提示可用变量（formData / api / http / params）
    return {
      suggestions: [
        {
          label: "formData",
          kind: monaco.languages.CompletionItemKind.Variable,
          insertText: "formData",
          detail: "object — 表单数据对象",
          documentation: {
            value: "**formData** — 表单数据对象\n\n当前页面所有表单字段的数据，可通过字段名读取，如 `formData.userName`"
          },
          sortText: "0",
          range
        },
        {
          label: "api",
          kind: monaco.languages.CompletionItemKind.Variable,
          insertText: "api",
          detail: "ComponentAPI — 组件操作 API",
          documentation: {
            value:
              "**api** — 组件操作 API\n\n- `api.getValue(id)` 获取组件值\n- `api.setValue(id, value)` 设置组件值\n- `api.getProp(id, propName)` 读取属性\n- `api.getSchema(id)` 获取 schema\n- `api.callMethod(id, method, ...args)` 调用组件方法\n- `api.scrollTo(id, options?)` 滚动定位到组件\n- `api.message` / `api.dialog` / `api.notify` 提示类\n\n动态行/卡片列表/循环容器内的重复组件支持复合键 `${容器ID}_${行索引}_${组件ID}` 按行操作（负索引 -N 表示倒数第 N 行，-1 为最后一行），如 `api.setDisabled('容器ID_0_组件ID', true)`"
          },
          sortText: "1",
          range
        },
        {
          label: "http",
          kind: monaco.languages.CompletionItemKind.Variable,
          insertText: "http",
          detail: "RequestHttp — HTTP 请求实例",
          documentation: {
            value: "**http** — HTTP 请求实例\n\n- `http.get(url, params)` GET 请求\n- `http.post(url, data)` POST 请求"
          },
          sortText: "2",
          range
        },
        {
          label: "params",
          kind: monaco.languages.CompletionItemKind.Variable,
          insertText: "params",
          detail: "object — 调用方传入的额外参数",
          documentation: {
            value:
              "**params** — 调用方传入的额外参数\n\n如表格组件的分页/搜索参数：`params.pageNum`、`params.pageSize` 及搜索表单字段"
          },
          sortText: "3",
          range
        }
      ]
    };
  }
}));

/** 代码类型接口的可用变量悬停说明（与候选文档同一口径） */
const API_VAR_HOVER: Record<string, string> = {
  formData: "**formData** — 表单数据对象\n\n当前页面所有表单字段的数据，可通过字段名读取，如 `formData.userName`",
  api: "**api** — 组件操作 API\n\n- `api.getValue(id)` 获取组件值\n- `api.setValue(id, value)` 设置组件值\n- `api.getProp(id, propName)` 读取属性\n- `api.getSchema(id)` 获取 schema\n- `api.callMethod(id, method, ...args)` 调用组件方法\n- `api.scrollTo(id, options?)` 滚动定位到组件",
  http: "**http** — HTTP 请求实例\n\n- `http.get(url, params)` GET 请求\n- `http.post(url, data)` POST 请求",
  params: "**params** — 调用方传入的额外参数\n\n如表格组件的分页/搜索参数：`params.pageNum`、`params.pageSize` 及搜索表单字段"
};

/** 悬停提示：可用变量说明 + 组件 ID 的标签/类型/字段名 */
const hoverProvider = computed<HoverProviderConfig>(() => ({
  provideHover: (model: monaco.editor.ITextModel, position: monaco.Position) => {
    const word = model.getWordAtPosition(position);
    if (!word) return null;
    const range = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn);
    const variableDoc = API_VAR_HOVER[word.word];
    if (variableDoc) {
      return { range, contents: [{ value: variableDoc }] };
    }
    const comp = flatComponents.value.find(c => c.id === word.word);
    if (comp) {
      return {
        range,
        contents: [
          { value: `**${comp.label || comp.type}**` },
          { value: `类型: \`${comp.type}\`` },
          { value: `ID: \`${comp.id}\`` },
          ...(comp.field ? [{ value: `字段名: \`${comp.field}\`` }] : [])
        ]
      };
    }
    return null;
  }
}));

// ============================================================
// 组件树 ↔ 代码 双向高亮（共享 composable，与事件动作编辑器一致）
// ============================================================
const {
  highlightedTreeNodeId,
  setupCursorListener,
  onTreeNodeHoverEnter,
  onTreeNodeHoverLeave,
  insertIdAtCursor,
  resetHighlight
} = useComponentCodeHighlight(() => monacoRef.value?.getEditor() ?? null, flatComponents);

/** MonacoEditor 编辑器创建完成回调：挂载光标监听（对话框为 destroy-on-close 惰性渲染，
 * 不能在 watch(visible) 中按固定时序取实例，否则取到 null 导致监听器永远未挂载）；
 * 同时挂载失焦校验，让错误标记在离开编辑器时立即更新 */
function onEditorReady(editor: monaco.editor.IStandaloneCodeEditor) {
  setupCursorListener(editor);
  editor.onDidBlurEditorText(() => {
    const code = codeContent.value;
    if (!code.trim()) {
      clearErrors();
      return;
    }
    showErrorsInEditor(validateCode(code));
  });
}

/** 在光标位置插入文本 */
function insertAtCursor(text: string) {
  const editor = monacoRef.value?.getEditor();
  if (!editor) return;
  editor.trigger("keyboard", "type", { text });
  editor.focus();
}

/** AsyncFunction 构造器，用于校验用户代码是否支持 await */
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

/** 代码错误（与 Monaco marker 同构） */
interface ApiCodeError {
  /** 错误说明（直接展示在标记悬浮提示中） */
  message: string;
  /** 起始行（从 1 开始） */
  startLine: number;
  /** 起始列（从 1 开始） */
  startCol: number;
  /** 结束行 */
  endLine: number;
  /** 结束列 */
  endCol: number;
}

/**
 * 语法错误定位结果
 *
 * `col === 1` 且 `wholeLine === true` 表示只能确定到行、无法确定到列。
 */
interface SyntaxErrorLocation {
  /** 错误行（从 1 开始） */
  line: number;
  /** 错误列（从 1 开始）；无法确定时为 1 */
  col: number;
  /** 是否只能整行标记 */
  wholeLine?: boolean;
}

/**
 * 按运行时的参数列表试编译函数体
 *
 * @param body 待编译的函数体源码
 * @returns 语法合法为 true
 */
function compilesAsyncBody(body: string): boolean {
  try {
    // 参数列表与运行时 executeCodeApi 保持一致，允许顶层 return/await
    new AsyncFunction("formData", "api", "http", "params", body);
    return true;
  } catch {
    return false;
  }
}

/**
 * 定位语法错误所在行与列
 *
 * V8 的 AsyncFunction 对语法错误只给消息、不给行列（实测 message 形如 `Unexpected token ';'`，
 * stack 也只有 `<anonymous>` 而无位置），因此按「从具体到宽泛」三层启发定位：
 * 1. 消息里的错误 token 在全文只出现一次时，直接定位到该 token（精确到列）；
 * 2. 单行移除法：删掉某行后整段即可编译，说明该行引入了错误（覆盖拼写、多余符号等单行错误，
 *    且不会因跨行块结构而误判）；
 * 3. 前缀试编译：取首个编译失败的前缀行（未闭合括号/字符串等结构性问题，错误起于该行）。
 * 三层都拿不到列时整行标记，完全不定位时返回 null，不臆造位置。
 *
 * @param error 构造 AsyncFunction 时抛出的语法错误
 * @param lines 按行拆分后的源码
 * @returns 定位结果；无法判断错误行时返回 null
 */
function locateSyntaxError(error: SyntaxError, lines: string[]): SyntaxErrorLocation | null {
  const token = /Unexpected token '([^']*)'/.exec(error.message)?.[1];

  // 第一层：错误 token 全文唯一 → 直接精确定位
  if (token) {
    const hits: { line: number; col: number }[] = [];
    lines.forEach((text, index) => {
      let from = 0;
      while (from <= text.length) {
        const at = text.indexOf(token, from);
        if (at < 0) break;
        hits.push({ line: index + 1, col: at + 1 });
        from = at + Math.max(1, token.length);
      }
    });
    if (hits.length === 1) return hits[0];
  }

  // 第二层：单行移除法（删掉任一行后整段合法，则被删行即错误行）
  for (let i = 0; i < lines.length; i++) {
    const rest = lines.filter((_line, index) => index !== i).join("\n");
    if (!compilesAsyncBody(rest)) continue;
    const text = lines[i] ?? "";
    const at = token ? text.indexOf(token) : -1;
    return at >= 0 ? { line: i + 1, col: at + 1 } : { line: i + 1, col: 1, wholeLine: true };
  }

  // 第三层：首个编译失败的前缀行（结构未闭合时归因于结构起始行）
  for (let i = 1; i <= lines.length; i++) {
    if (!compilesAsyncBody(lines.slice(0, i).join("\n"))) {
      return { line: i, col: 1, wholeLine: true };
    }
  }
  return null;
}

/**
 * 校验代码
 *
 * 语法检查沿用运行时的参数列表（formData/api/http/params），保证校验口径与执行一致；
 * 能定位到列时标记对应字符，只能定位到行时整行标记，完全不定位时不标位置。
 *
 * @param code 待校验的代码
 * @returns 结构化错误列表（空数组表示通过）
 */
function validateCode(code: string): ApiCodeError[] {
  const errors: ApiCodeError[] = [];
  const lines = code.split("\n");
  // 语法检查
  try {
    // 与运行时 executeCodeApi 的参数列表保持一致（formData/api/http/params）
    new AsyncFunction("formData", "api", "http", "params", code);
  } catch (e: unknown) {
    if (e instanceof SyntaxError) {
      const loc = locateSyntaxError(e, lines);
      if (loc) {
        const lineLength = lines[loc.line - 1]?.length ?? 0;
        errors.push({
          message: `语法错误: ${e.message}`,
          startLine: loc.line,
          startCol: loc.col,
          endLine: loc.line,
          // 精确到列时标记该字符本身；只能定位到行时覆盖整行，避免误导位置
          endCol: loc.wholeLine ? lineLength + 1 : Math.min(loc.col + 1, lineLength + 1)
        });
      } else {
        // 连错误行都无法确定（极端情况）：不标位置，只保留消息
        errors.push({
          message: `语法错误: ${e.message}`,
          startLine: 1,
          startCol: 1,
          endLine: 1,
          endCol: (lines[0]?.length ?? 0) + 1
        });
      }
    }
  }
  // 检查是否有 return 语句
  if (!/\breturn\b/.test(code)) {
    // return 缺失属于整体性问题，没有语法行列可比对，标记首行整行
    errors.push({
      message: "函数必须有返回值：请添加 return 语句返回接口数据",
      startLine: 1,
      startCol: 1,
      endLine: 1,
      endCol: (lines[0]?.length ?? 0) + 1
    });
  }
  return errors;
}

/**
 * 在编辑器中显示错误标记
 *
 * owner 固定为 api-code-validator，避免与事件编辑器的标记互相清除。
 *
 * @param errors 结构化错误列表
 */
function showErrorsInEditor(errors: ApiCodeError[]) {
  const editor = monacoRef.value?.getEditor();
  const model = editor?.getModel();
  if (!editor || !model) return;
  const markers: monaco.editor.IMarkerData[] = errors.map(err => ({
    severity: monaco.MarkerSeverity.Error,
    message: err.message,
    startLineNumber: err.startLine,
    startColumn: err.startCol,
    endLineNumber: err.endLine,
    endColumn: err.endCol
  }));
  monaco.editor.setModelMarkers(model, "api-code-validator", markers);
}

/** 清除编辑器中的错误标记（owner 与显示时一致） */
function clearErrors() {
  const editor = monacoRef.value?.getEditor();
  const model = editor?.getModel();
  if (!editor || !model) return;
  monaco.editor.setModelMarkers(model, "api-code-validator", []);
}

// 实时校验代码（防抖 500ms，与事件动作编辑器一致）
let validateTimer: ReturnType<typeof setTimeout> | null = null;

watch(codeContent, newCode => {
  if (validateTimer) clearTimeout(validateTimer);
  validateTimer = setTimeout(() => {
    if (!newCode.trim()) {
      clearErrors();
      return;
    }
    showErrorsInEditor(validateCode(newCode));
  }, 500);
});

// 对话框卸载时清理未触发的校验计时器
onBeforeUnmount(() => {
  if (validateTimer) clearTimeout(validateTimer);
  validateTimer = null;
});

/** 确定 */
function handleConfirm() {
  const trimmedName = apiName.value.trim();
  if (!trimmedName) {
    ElMessage.warning("请输入接口名称");
    return;
  }
  if (props.existingNames?.includes(trimmedName)) {
    ElMessage.warning("接口名称已存在，请修改");
    return;
  }
  const errors = validateCode(codeContent.value);
  if (errors.length > 0) {
    showErrorsInEditor(errors);
    // 定位到首个错误，便于直接修改
    const first = errors[0];
    const editor = monacoRef.value?.getEditor();
    editor?.setPosition({ lineNumber: first.startLine, column: first.startCol });
    editor?.revealLineInCenterIfOutsideViewport(first.startLine);
    editor?.focus();
    ElMessage.error(errors.map(err => err.message).join("\n"));
    return;
  }
  clearErrors();
  emit("confirm", { name: trimmedName, code: codeContent.value, cacheDuration: cacheDuration.value });
  visible.value = false;
}
</script>

<style scoped lang="scss">
.name-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;

  .name-label {
    font-size: 14px;
    color: #606266;
    white-space: nowrap;
  }

  .cache-hint {
    font-size: 12px;
    color: #909399;
    white-space: nowrap;
  }
}

.dialog-body {
  display: flex;
  height: 100%;
  gap: 0;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  overflow: hidden;
}

.left-panel {
  width: 360px;
  flex-shrink: 0;
  border-right: 1px solid #dcdfe6;
  display: flex;
  flex-direction: column;
  background: #fafafa;
}

.hint-section {
  flex: 1;
  overflow-y: auto;
  padding: 14px;
  border-bottom: 1px solid #ebeef5;

  .section-title {
    font-size: 14px;
    font-weight: 600;
    color: #303133;
    margin-bottom: 8px;
    margin-top: 12px;

    &:first-child {
      margin-top: 0;
    }

    .section-hint {
      font-size: 11px;
      font-weight: 400;
      color: #909399;
    }
  }

  .hint-list {
    margin-bottom: 4px;
  }

  .hint-item {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    margin-bottom: 4px;
    font-size: 14px;
    line-height: 1.6;
  }

  .hint-list-vertical .hint-item {
    flex-direction: column;
    gap: 2px;
    margin-bottom: 8px;
  }

  .hint-code {
    flex-shrink: 0;
    font-family: monospace;
    font-size: 14px;
    color: #409eff;
    background: #ecf5ff;
    padding: 0 4px;
    border-radius: 2px;
    white-space: nowrap;
    cursor: pointer;
    transition: background 0.15s;

    &:hover {
      background: #d9ecff;
    }
  }

  .hint-type {
    flex-shrink: 0;
    font-family: monospace;
    font-size: 12px;
    color: #909399;
    font-style: italic;
  }

  .hint-desc {
    color: #606266;
    font-size: 14px;
  }

  .requirement-tip {
    font-size: 13px;
    color: #e6a23c;
    background: #fdf6ec;
    padding: 8px 10px;
    border-radius: 4px;
    border: 1px solid #faecd8;
    line-height: 1.6;

    code {
      color: #e6a23c;
      font-weight: 600;
    }
  }

  .code-example {
    font-family: "JetBrains Mono", "Consolas", monospace;
    font-size: 13px;
    line-height: 1.6;
    white-space: pre-wrap;
    word-break: break-all;
    padding: 10px 12px;
    margin: 0;
    border-radius: 4px;
    border: 1px solid #c9c9c9;
    background: #ffffff;
    color: #080808;

    :deep(.hl-keyword) {
      color: #0033b3;
      font-weight: 600;
    }
    :deep(.hl-string) {
      color: #067d17;
    }
    :deep(.hl-comment) {
      color: #8c8c8c;
      font-style: italic;
    }
    :deep(.hl-number) {
      color: #1750eb;
    }
    :deep(.hl-literal) {
      color: #0033b3;
    }
    :deep(.hl-function) {
      color: #00627a;
    }
  }

  .code-params {
    color: #909090;
  }
  .code-type {
    color: #ff8c00;
  }
}

.tree-section {
  height: 400px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;

  .section-title {
    font-size: 14px;
    font-weight: 600;
    color: #303133;
    padding: 8px 12px;
    border-bottom: 1px solid #ebeef5;
    flex-shrink: 0;

    .section-hint {
      font-size: 11px;
      font-weight: 400;
      color: #909399;
    }
  }

  .tree-scroll {
    flex: 1;
    overflow: auto;
  }

  :deep(.el-tree) {
    background: transparent;
    padding: 4px 0;

    .el-tree-node__content {
      height: 28px;
    }
  }
}

.tree-node {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  cursor: pointer;
  border-radius: 3px;
  transition: background 0.15s;

  &.is-highlighted {
    background: var(--el-color-primary-light-7, #d9ecff);
  }

  .node-label {
    color: #303133;
    white-space: nowrap;

    &.is-hidden {
      opacity: 0.45;
      text-decoration: line-through;
    }
  }

  .node-id {
    color: #a8abb2;
    font-size: 11px;
    font-family: "Consolas", monospace;
  }

  .node-field {
    color: #67c23a;
    font-size: 11px;
    font-family: "Consolas", monospace;
    background: rgba(103, 194, 58, 0.1);
    padding: 0 3px;
    border-radius: 2px;
  }

  .node-actions {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-left: 8px;

    .insert-btn {
      font-size: 14px;
      color: #909399;
      cursor: pointer;
      opacity: 0;
      transition:
        opacity 0.2s,
        color 0.2s;

      &:hover {
        color: #409eff;
      }
    }
  }

  &:hover .node-actions .insert-btn {
    opacity: 1;
  }
}

.right-panel {
  flex: 1;
  min-width: 0;
  overflow: hidden;
}
</style>
<style lang="scss">
.api-code-dialog {
  display: flex;
  flex-direction: column;
  height: 94vh;

  .el-dialog__header,
  .el-dialog__footer {
    flex-shrink: 0;
  }

  .el-dialog__body {
    flex: 1;
    min-height: 0;
    padding: 12px 16px;
    overflow: hidden;
  }
}
</style>
