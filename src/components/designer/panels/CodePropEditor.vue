<template>
  <el-dialog
    v-model="visible"
    :title="title || '代码编辑器'"
    width="80%"
    destroy-on-close
    draggable
    :close-on-click-modal="false"
    class="code-prop-dialog"
  >
    <div class="dialog-body">
      <!-- 左侧面板：参数说明 -->
      <div class="left-panel">
        <div class="hint-section">
          <template v-if="signature">
            <div class="section-title">函数签名</div>
            <div class="code-example" v-html="highlightedSignature" />
          </template>

          <div class="section-title">参数说明 <span class="section-hint">（点击插入）</span></div>
          <div class="hint-list">
            <div v-for="param in params" :key="param.name" class="hint-item">
              <code class="hint-code" @click="insertAtCursor(param.name)">{{ param.name }}</code>
              <span class="hint-type">{{ param.type }}</span>
              <span class="hint-desc">{{ param.description }}</span>
            </div>
          </div>

          <!-- 代码片段插入（当传入 insertSnippets 时显示） -->
          <template v-if="insertSnippets?.length">
            <div class="hint-divider" />

            <div class="section-title">插入代码片段 <span class="section-hint">（选中插入光标处）</span></div>
            <el-select
              v-model="selectedSnippet"
              class="snippet-select"
              size="small"
              filterable
              placeholder="搜索并选择组件"
              @change="onSnippetChange"
            >
              <el-option-group v-for="group in snippetGroups" :key="group.name" :label="group.name">
                <el-option v-for="item in group.items" :key="item.label" :label="item.label" :value="item.snippet" />
              </el-option-group>
            </el-select>
          </template>

          <!-- API 方法说明（当 enableApiCompletion 时显示） -->
          <template v-if="enableApiCompletion">
            <div class="hint-divider" />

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
                <span class="hint-desc">设置只读</span>
                <code class="hint-code" @click="insertAtCursor('api.setReadonly()')"
                  >api.setReadonly(<span class="code-params">id:</span><span class="code-type">string</span>,
                  <span class="code-params">readonly:</span><span class="code-type">boolean</span>)</code
                >
              </div>
              <div class="hint-item">
                <span class="hint-desc">设置禁用</span>
                <code class="hint-code" @click="insertAtCursor('api.setDisabled()')"
                  >api.setDisabled(<span class="code-params">id:</span><span class="code-type">string</span>,
                  <span class="code-params">disabled:</span><span class="code-type">boolean</span>)</code
                >
              </div>
              <div class="hint-item">
                <span class="hint-desc">设置显示/隐藏</span>
                <code class="hint-code" @click="insertAtCursor('api.setVisible()')"
                  >api.setVisible(<span class="code-params">id:</span><span class="code-type">string</span>,
                  <span class="code-params">visible:</span><span class="code-type">boolean</span>)</code
                >
              </div>
              <div class="hint-item">
                <span class="hint-desc">设置加载状态</span>
                <code class="hint-code" @click="insertAtCursor('api.setLoading()')"
                  >api.setLoading(<span class="code-params">id:</span><span class="code-type">string</span>,
                  <span class="code-params">loading:</span><span class="code-type">boolean</span>)</code
                >
              </div>
              <div class="hint-item">
                <span class="hint-desc">通用属性设置</span>
                <code class="hint-code" @click="insertAtCursor('api.setProp()')"
                  >api.setProp(<span class="code-params">id:</span><span class="code-type">string</span>,
                  <span class="code-params">prop:</span><span class="code-type">string</span>,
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
                <span class="hint-desc">调用组件暴露的方法</span>
                <code class="hint-code" @click="insertAtCursor('api.callMethod()')"
                  >api.callMethod(<span class="code-params">id:</span><span class="code-type">string</span>,
                  <span class="code-params">method:</span><span class="code-type">string</span>, ...args)</code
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

            <div class="hint-divider" />
            <div class="hint-item hint-warning">
              <span>⚠️ 如果目标组件已锁定（locked: true），set 类操作将被拦截并提示警告</span>
            </div>
          </template>

          <div class="hint-divider" />

          <div class="section-title">返回值</div>
          <div class="hint-list">
            <div class="hint-item">
              <span class="hint-desc">{{ returnDesc || "返回 boolean 类型值" }}</span>
            </div>
          </div>

          <template v-if="exampleList.length">
            <div class="section-title">示例</div>
            <div v-for="(item, index) in exampleList" :key="index" class="example-block">
              <div v-if="item.title" class="example-title">{{ item.title }}</div>
              <div class="code-example code-example-wrap" v-html="highlightExample(item.code)" />
            </div>
          </template>
        </div>

        <!-- 组件树（当 enableComponentTree 时显示） -->
        <div v-if="enableComponentTree" class="tree-section">
          <div class="section-title">组件列表</div>
          <el-scrollbar class="tree-scroll">
            <el-tree :data="componentTreeData" node-key="id" :props="treeProps" default-expand-all :expand-on-click-node="false">
              <template #default="{ data }">
                <span
                  class="tree-node"
                  :class="{ 'is-highlighted': highlightedTreeNodeId === data.id }"
                  @mouseenter="onTreeNodeHoverEnter(data)"
                  @mouseleave="onTreeNodeHoverLeave()"
                >
                  <el-tooltip placement="right" :show-after="400" :teleported="true">
                    <template #content>
                      <div>{{ data.label || data.type }}</div>
                      <div>类型: {{ data.type }} | ID: {{ data.id }}</div>
                      <div v-if="data.field">字段名: {{ data.field }}</div>
                      <div v-if="data.hidden">状态: 已隐藏</div>
                    </template>
                    <span class="node-label" :class="{ 'is-hidden': data.hidden }">{{ data.label || data.type }}</span>
                  </el-tooltip>
                  <span class="node-id">{{ data.id }}</span>
                  <span v-if="data.field" class="node-field">{{ data.field }}</span>
                  <span class="node-actions">
                    <el-tooltip effect="dark" content="插入组件ID" placement="top" :enterable="false">
                      <el-button text class="insert-btn" @click.stop="insertIdAtCursor(data.id)">
                        <Icon icon="carbon:container-image-push" width="18" />
                      </el-button>
                    </el-tooltip>
                    <el-tooltip effect="dark" content="复制组件ID" placement="top" :enterable="false">
                      <el-button text class="copy-btn" @click.stop="copyId(data.id)">
                        <Icon icon="mdi:content-copy" width="14" />
                      </el-button>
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
          :hover-provider="enableApiCompletion ? hoverProvider : undefined"
          @editor-ready="onEditorReady"
        />
      </div>
    </div>

    <template #footer>
      <el-button @click="handleCancel">取消</el-button>
      <el-button type="primary" @click="handleConfirm">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, watch, computed, nextTick } from "vue";
import { ElMessage } from "element-plus";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import type { CompletionProviderConfig, HoverProviderConfig } from "@/components/MonacoEditor/index.vue";
import * as monaco from "@/components/MonacoEditor/monaco";
import { useDesigner } from "../hooks/useDesigner";
import { flattenComponentList, buildComponentTreeData, type ComponentTreeNode } from "../utils/componentTree";
import { provideApiCompletion } from "../utils/codeCompletion";
import { useComponentCodeHighlight } from "../hooks/useComponentCodeHighlight";
import { Icon } from "@iconify/vue/dist/offline";

defineOptions({ name: "CodePropEditor" });

const visible = defineModel<boolean>("visible", { default: false });

const props = defineProps<{
  /** 初始代码内容 */
  initialCode?: string;
  /** 对话框标题 */
  title?: string;
  /** 函数签名（显示在左侧面板） */
  signature?: string;
  /** 参数说明列表 */
  params?: Array<{ name: string; type: string; description: string }>;
  /** 示例代码（单段，兼容旧用法） */
  example?: string;
  /** 多段示例代码（每段可带标题），与 example 合并展示 */
  examples?: Array<{ title?: string; code: string }>;
  /** 返回值说明 */
  returnDesc?: string;
  /** 是否启用 api 对象自动补全和左侧 API 方法说明 */
  enableApiCompletion?: boolean;
  /** 是否启用 self 对象自动补全（当前按钮操作） */
  enableSelfCompletion?: boolean;
  /** 是否显示组件树面板（复制/插入组件ID、双向高亮联动） */
  enableComponentTree?: boolean;
  /** 可插入的代码片段（按分组展示），选中后在光标处插入 */
  insertSnippets?: Array<{ group: string; label: string; snippet: string }>;
  /** 语法预检形参名（expression 模式下作为外层形参注入） */
  validateParams?: string[];
  /** 语法预检模式：body=函数体（默认），expression=函数表达式 */
  validateMode?: "body" | "expression";
  /** Monaco 诊断 owner（多编辑器并存时避免互相清除标记，默认 code-prop-validator） */
  markerOwner?: string;
  /** 是否提供 formData.<字段> 补全 */
  enableFormDataCompletion?: boolean;
}>();

const emit = defineEmits<{
  confirm: [code: string];
}>();

const monacoRef = ref<InstanceType<typeof MonacoEditor> | null>(null);
const codeContent = ref("");

// ============================================================
// 组件树（当 enableComponentTree 为 true 时启用）
// ============================================================

const designerStore = useDesigner();

const components = computed(() => {
  if (!props.enableComponentTree) return [];
  return flattenComponentList(designerStore.pageSchema.components);
});

const componentTreeData = computed<ComponentTreeNode[]>(() => {
  if (!props.enableComponentTree) return [];
  return buildComponentTreeData(designerStore.pageSchema.components);
});

const treeProps = {
  children: "children",
  label: "label"
};

// ============================================================
// 代码片段插入（insertSnippets）
// ============================================================

const selectedSnippet = ref("");

const snippetGroups = computed(() => {
  const groups = new Map<string, Array<{ label: string; snippet: string }>>();
  for (const item of props.insertSnippets ?? []) {
    const items = groups.get(item.group) ?? [];
    items.push(item);
    groups.set(item.group, items);
  }
  return Array.from(groups, ([name, items]) => ({ name, items }));
});

function onSnippetChange(snippet: string) {
  if (!snippet) return;
  insertAtCursor(snippet);
  selectedSnippet.value = "";
}

// 组件树 ↔ 代码双向高亮联动（共享 composable）
const {
  highlightedTreeNodeId,
  setupCursorListener,
  onTreeNodeHoverEnter,
  onTreeNodeHoverLeave,
  insertIdAtCursor,
  resetHighlight
} = useComponentCodeHighlight(() => monacoRef.value?.getEditor() ?? null, components);

/** 复制组件 ID 到剪贴板 */
async function copyId(id: string) {
  try {
    await navigator.clipboard.writeText(id);
    ElMessage.success("已复制组件 ID: " + id);
  } catch {
    ElMessage.error("复制失败");
  }
}

/** 简易 JS 语法高亮 */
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
    "new",
    "typeof",
    "null",
    "undefined",
    "true",
    "false"
  ]);
  const isIdChar = (c: string) => /[a-zA-Z_$\d]/.test(c);
  const result: string[] = [];
  let i = 0;
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1];
    if (ch === "/" && next === "/") {
      let end = code.indexOf("\n", i);
      if (end === -1) end = code.length;
      result.push(`<span class="hl-comment">${esc(code.slice(i, end))}</span>`);
      i = end;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      let j = i + 1;
      while (j < code.length) {
        if (code[j] === "\\") {
          j += 2;
          continue;
        }
        if (code[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      result.push(`<span class="hl-string">${esc(code.slice(i, j))}</span>`);
      i = j;
      continue;
    }
    if (/\d/.test(ch) || (ch === "." && /\d/.test(next || ""))) {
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
      if (keywords.has(word)) {
        result.push(`<span class="hl-keyword">${word}</span>`);
      } else {
        let k = j;
        while (k < code.length && /\s/.test(code[k])) k++;
        if (code[k] === "(") {
          result.push(`<span class="hl-function">${word}</span>`);
        } else if (i > 0 && code[i - 1] === ".") {
          result.push(`<span class="hl-property">${word}</span>`);
        } else {
          result.push(esc(word));
        }
      }
      i = j;
      continue;
    }
    result.push(esc(ch));
    i++;
  }
  return result.join("");
}

const highlightedSignature = computed(() => highlightJS(props.signature || ""));

/** 左侧示例列表：单段 example 在前，多段 examples 依次追加 */
const exampleList = computed<Array<{ title?: string; code: string }>>(() => {
  const list: Array<{ title?: string; code: string }> = [];
  if (props.example) list.push({ code: props.example });
  if (props.examples?.length) list.push(...props.examples);
  return list;
});

function highlightExample(code: string): string {
  return highlightJS(code);
}

/** MonacoEditor 编辑器创建完成回调：挂载光标监听（对话框为 destroy-on-close 惰性渲染，
 * 不能在 watch(visible) 中按固定时序取实例，否则取到 null 导致监听器永远未挂载） */
function onEditorReady(editor: monaco.editor.IStandaloneCodeEditor) {
  if (props.enableComponentTree) {
    setupCursorListener(editor);
  }
}

// 对话框生命周期
watch(visible, async val => {
  if (val) {
    codeContent.value = props.initialCode || "";
    await nextTick();
    clearErrors();
  } else {
    // 清理组件树状态
    resetHighlight();
    clearErrors();
  }
});

function insertAtCursor(text: string) {
  const editor = monacoRef.value?.getEditor();
  if (!editor) return;
  const position = editor.getPosition();
  if (position === null) return;
  editor.executeEdits("insert-hint", [
    {
      range: new monaco.Range(position.lineNumber, position.column, position.lineNumber, position.column),
      text,
      forceMoveMarkers: true
    }
  ]);
  editor.focus();
}

// ============================================================
// 代码校验
// ============================================================

interface CodeError {
  message: string;
  startLine: number;
  startCol: number;
  endLine: number;
  endCol: number;
}

/** AsyncFunction 构造器，用于校验用户代码是否支持 await */
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function validateCode(code: string): CodeError[] {
  const errors: CodeError[] = [];
  try {
    if (props.validateMode === "expression") {
      // 与运行时同句式：形参注入 + return (表达式)
      new Function(...(props.validateParams || []), `return (${code});`);
    } else {
      new AsyncFunction(code);
    }
  } catch (e: unknown) {
    if (e instanceof SyntaxError) {
      const match = e.message.match(/\((\d+):(\d+)\)/);
      if (match) {
        const line = parseInt(match[1]);
        // expression 模式函数体首行带 "return (" 前缀，列号需回退
        const rawCol = parseInt(match[2]);
        const col = props.validateMode === "expression" && line === 1 ? Math.max(1, rawCol - "return (".length) : rawCol;
        errors.push({
          message: `语法错误: ${e.message}`,
          startLine: line,
          startCol: col,
          endLine: line,
          endCol: col + 1
        });
      } else {
        errors.push({ message: `语法错误: ${e.message}`, startLine: 1, startCol: 1, endLine: 1, endCol: 2 });
      }
    }
  }
  return errors;
}

/** 诊断 owner：多个代码弹窗共用 Monaco 时各自独立，避免互相清除标记 */
const markerOwner = computed(() => props.markerOwner || "code-prop-validator");

function showErrorsInEditor(errors: CodeError[]) {
  const editor = monacoRef.value?.getEditor();
  if (!editor) return;
  const model = editor.getModel();
  if (!model) return;
  const monaco = (window as any).monaco;
  if (!monaco) return;
  const markers = errors.map((err: CodeError) => ({
    severity: monaco.MarkerSeverity.Error,
    message: err.message,
    startLineNumber: err.startLine,
    startColumn: err.startCol,
    endLineNumber: err.endLine,
    endColumn: err.endCol
  }));
  monaco.editor.setModelMarkers(model, markerOwner.value, markers);
}

function clearErrors() {
  const editor = monacoRef.value?.getEditor();
  if (!editor) return;
  const model = editor.getModel();
  if (!model) return;
  const monaco = (window as any).monaco;
  if (!monaco) return;
  monaco.editor.setModelMarkers(model, markerOwner.value, []);
}

// ============================================================
// Monaco Provider：自动补全（函数参数始终提示；api 相关提示仅在 enableApiCompletion 时生效）
// ============================================================

/** 表单字段候选：formData.<字段> 补全数据源（按 schema.field 去重） */
const formFields = computed<string[]>(() => {
  if (!props.enableFormDataCompletion) return [];
  const fields = flattenComponentList(designerStore.pageSchema.components)
    .map(component => component.field)
    .filter((field): field is string => !!field);
  return [...new Set(fields)];
});

const completionProvider = computed<CompletionProviderConfig>(() => ({
  triggerCharacters: ['"', "'", "(", "."],
  provideCompletionItems: (model: monaco.editor.ITextModel, position: monaco.Position) => {
    const lineContent = model.getLineContent(position.lineNumber);
    const textBefore = lineContent.substring(0, position.column - 1);

    // api 相关提示统一由共享模块处理（api. 方法列表 / message、dialog、notify 子方法 /
    // callMethod 第二参数组件方法 / api.xxx( 第一参数组件 ID，api 分支受 enableApiCompletion 门控）
    const apiCompletion = provideApiCompletion(textBefore, model, position, components.value, {
      enableApi: !!props.enableApiCompletion,
      device: designerStore.device
    });
    if (apiCompletion) return apiCompletion;

    // callApi( 第一参 → 提示接口管理中已定义的接口 ID
    if (props.enableApiCompletion) {
      const callApiMatch = textBefore.match(/callApi\(\s*(["'][^"']*)?$/);
      if (callApiMatch) {
        const word = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endLineNumber: position.lineNumber,
          endColumn: word.endColumn
        };
        const hasQuote = /["']/.test(textBefore.slice(textBefore.lastIndexOf("(") + 1));
        const apis = designerStore.pageSchema.apis || [];
        return {
          suggestions: apis.map((apiDef, idx) => {
            const insertText = hasQuote ? apiDef.id : `"${apiDef.id}"`;
            const typeLabel = apiDef.type === "config" ? "配置" : "代码";
            return {
              label: `${apiDef.name} (${apiDef.id})`,
              kind: monaco.languages.CompletionItemKind.Value,
              insertText,
              detail: `${typeLabel} | ID: ${apiDef.id}`,
              documentation: {
                value: [
                  `**${apiDef.name}**`,
                  ``,
                  `类型: \`${typeLabel}\``,
                  ``,
                  `ID: \`${apiDef.id}\``
                ].join("\n")
              },
              sortText: String(idx),
              range
            };
          })
        };
      }
    }

    // formData.<字段> → 提示当前表单字段
    if (props.enableFormDataCompletion) {
      const formDataMatch = textBefore.match(/formData\.(\w*)$/);
      if (formDataMatch) {
        const word = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endLineNumber: position.lineNumber,
          endColumn: word.endColumn
        };
        return {
          suggestions: formFields.value.map((field, idx) => ({
            label: field,
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: field,
            detail: "表单字段",
            documentation: { value: `**formData.${field}**\n\n当前表单中字段名为 \`${field}\` 的值` },
            sortText: String(idx),
            range
          }))
        };
      }
    }

    // self. 后面 → 提示 self 对象方法（仅在 enableSelfCompletion 时）
    if (props.enableSelfCompletion) {
      const selfDotMatch = textBefore.match(/self\.(\w*)$/);
      if (selfDotMatch) {
        const word = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endLineNumber: position.lineNumber,
          endColumn: word.endColumn
        };
        return {
          suggestions: [
            {
              label: "setIcon",
              kind: monaco.languages.CompletionItemKind.Method,
              insertText: 'setIcon("${1}")',
              insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              detail: "设置按钮图标（运行时生效，刷新后恢复）",
              documentation: {
                value:
                  "**setIcon(icon: string)**\n\n设置当前按钮图标（运行时生效，页面刷新后恢复原图标）\n\n- `icon`: 图标名称，如 `ep:check`、`ep:close`"
              },
              sortText: "0",
              range
            },
            {
              label: "getIcon",
              kind: monaco.languages.CompletionItemKind.Method,
              insertText: "getIcon()",
              detail: "获取按钮当前图标字符串",
              documentation: {
                value: "**getIcon(): string**\n\n返回当前按钮图标字符串（优先返回运行时覆盖的图标，否则返回配置的原图标）"
              },
              sortText: "1",
              range
            },
            {
              label: "componentId",
              kind: monaco.languages.CompletionItemKind.Property,
              insertText: "componentId",
              detail: "当前组件ID",
              documentation: {
                value:
                  "**self.componentId: string**\n\n当前按钮所属组件的 ID，可配合 api.callMethod(self.componentId, '方法名') 调用本组件暴露的方法（如业务列表的 openCreateForm/openEditForm/hasPerm/getSelectedRows/refresh）"
              },
              sortText: "2",
              range
            }
          ]
        };
      }
    }

    // 普通位置 → 提示可用参数（fallback）
    const word = model.getWordUntilPosition(position);
    const range = {
      startLineNumber: position.lineNumber,
      startColumn: word.startColumn,
      endLineNumber: position.lineNumber,
      endColumn: word.endColumn
    };
    const paramSuggestions = (props.params || []).map((param, idx) => ({
      label: param.name,
      kind: monaco.languages.CompletionItemKind.Variable,
      insertText: param.name,
      detail: param.description,
      documentation: { value: `**${param.name}** — ${param.description}\n\n类型: \`${param.type}\`` },
      sortText: String(idx),
      range
    }));
    const fallbackSuggestions = [...paramSuggestions];
    // 启用 api 补全时，追加 api 变量提示
    if (props.enableApiCompletion) {
      fallbackSuggestions.push({
        label: "api",
        kind: monaco.languages.CompletionItemKind.Variable,
        insertText: "api",
        detail: "组件操作 API",
        documentation: {
          value:
            "**api** — 组件操作接口\n\n**组件操作：**\n- `api.getValue(id)` 获取组件值\n- `api.setValue(id, value)` 设置组件值\n- `api.setReadonly(id, true)` 设置只读\n- `api.setDisabled(id, true)` 设置禁用\n- `api.setVisible(id, true)` 设置显示/隐藏\n- `api.setLoading(id, true)` 设置加载状态\n- `api.setProp(id, prop, value)` 通用属性设置\n- `api.getSchema(id)` 获取组件schema\n- `api.callMethod(id, method, ...args)` 调用组件暴露的方法\n- `api.scrollTo(id, options?)` 滚动定位到组件\n\n**消息提示：**\n- `api.message(msg)` / `api.message.success(msg)` / `warning` / `info` / `error`\n- `api.message.closeAll()` 关闭所有消息\n\n**对话框：**\n- `api.dialog.confirm(msg, title?)` 确认框，返回 true/false\n- `api.dialog.prompt(msg, title?)` 输入框，返回输入内容\n- `api.dialog.alert(msg, title?)` 提示框\n\n**通知：**\n- `api.notify(options)` / `api.notify.success(msg, title?)` / `warning` / `info` / `error`\n- `api.notify.closeAll()` 关闭所有通知"
        },
        sortText: String(paramSuggestions.length),
        range
      });
    }
    // 启用 self 补全时，追加 self 变量提示
    if (props.enableSelfCompletion) {
      fallbackSuggestions.push({
        label: "self",
        kind: monaco.languages.CompletionItemKind.Variable,
        insertText: "self",
        detail: "当前按钮对象",
        documentation: {
          value:
            "**self** — 当前按钮对象\n\n- `self.componentId` 当前按钮所属组件的 ID\n- `self.setIcon(icon)` 设置按钮图标（运行时生效，刷新后恢复）\n- `self.getIcon()` 获取当前图标字符串"
        },
        sortText: String(paramSuggestions.length + 1),
        range
      });
    }
    return { suggestions: fallbackSuggestions };
  }
}));

// ============================================================
// Monaco Provider：悬停提示
// ============================================================

const hoverProvider = computed<HoverProviderConfig>(() => ({
  provideHover: (_model: monaco.editor.ITextModel, _position: monaco.Position) => {
    // 预留悬停提示扩展点，当前无特殊逻辑
    return null;
  }
}));

function handleCancel() {
  visible.value = false;
}

function handleConfirm() {
  const errors = validateCode(codeContent.value);
  if (errors.length > 0) {
    showErrorsInEditor(errors);
    ElMessage.warning(`代码存在 ${errors.length} 个错误，请修正后再保存`);
    return;
  }
  clearErrors();
  emit("confirm", codeContent.value);
  visible.value = false;
}
</script>

<style scoped lang="scss">
.dialog-body {
  display: flex;
  height: 100%;
  gap: 0;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  overflow: hidden;
}

.left-panel {
  width: 380px;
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

  .snippet-select {
    width: 100%;
  }

  .hint-list-vertical .hint-item {
    flex-direction: column;
    gap: 2px;
    margin-bottom: 8px;
  }

  .hint-item {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    margin-bottom: 4px;
    font-size: 14px;
    line-height: 1.6;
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

  .hint-divider {
    height: 1px;
    background: #ebeef5;
    margin: 8px 0;
  }

  .hint-warning {
    color: #e6a23c;
    font-size: 12px;
    padding: 4px 0;
  }

  .example-block {
    margin-bottom: 10px;

    &:last-child {
      margin-bottom: 0;
    }
  }

  .example-title {
    font-size: 12px;
    color: #606266;
    margin-bottom: 4px;
  }

  .code-example {
    font-family: "JetBrains Mono", "Consolas", monospace;
    font-size: 13px;
    line-height: 1.6;
    white-space: pre;
    overflow-x: auto;
    padding: 10px 12px;
    margin: 0;
    border-radius: 4px;
    border: 1px solid #c9c9c9;
    background: #ffffff;
    color: #080808;

    &.code-example-wrap {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }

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
    :deep(.hl-function) {
      color: #00627a;
    }
    :deep(.hl-property) {
      color: #871094;
    }
  }
}

.tree-section {
  height: 300px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  border-top: 1px solid #ebeef5;

  .section-title {
    font-size: 14px;
    font-weight: 600;
    color: #303133;
    padding: 8px 12px;
    border-bottom: 1px solid #ebeef5;
    flex-shrink: 0;
  }

  .tree-scroll {
    flex: 1;
    overflow: auto;

    :deep(.el-scrollbar__wrap) {
      overflow-x: auto;
    }
  }

  :deep(.el-tree) {
    background: transparent;

    .el-tree-node__content {
      height: 28px;
      padding-right: 8px;
    }
  }

  :deep(.el-scrollbar__view) {
    min-width: 100%;
    display: inline-block;
  }
}

.tree-node {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 14px;
  cursor: pointer;
  border-radius: 3px;
  transition: background 0.15s;
  box-sizing: border-box;

  &.is-highlighted {
    background: var(--el-color-primary-light-7, #d9ecff);
  }

  &:hover {
    background: var(--el-color-primary-light-8, #ecf5ff);
  }

  .node-label {
    color: #303133;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex-shrink: 1;
    min-width: 0;

    &.is-hidden {
      opacity: 0.45;
      text-decoration: line-through;
    }
  }

  .node-id {
    color: #a8abb2;
    font-size: 11px;
    font-family: "Consolas", monospace;
    flex-shrink: 0;
    white-space: nowrap;
  }

  .node-field {
    color: #67c23a;
    font-size: 11px;
    font-family: "Consolas", monospace;
    flex-shrink: 0;
    white-space: nowrap;
    background: rgba(103, 194, 58, 0.1);
    padding: 0 3px;
    border-radius: 2px;
  }

  .node-actions {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;

    .insert-btn,
    .copy-btn {
      padding: 2px;
      min-height: auto;
      color: #909399;
      opacity: 0;
      transition:
        opacity 0.2s,
        color 0.2s;
      margin-left: 10px;
      &:hover {
        color: #409eff;
      }
    }
  }

  &:hover .node-actions .insert-btn,
  &:hover .node-actions .copy-btn {
    opacity: 1;
  }
}

.right-panel {
  flex: 1;
  min-width: 0;
  display: flex;

  :deep(.editorContainer) {
    flex: 1;
    height: 100% !important;
  }
}

.code-params {
  color: #909090;
}
.code-type {
  color: #ff8c00;
}
</style>

<style lang="scss">
.code-prop-dialog {
  --el-dialog-margin-top: 5vh;
  margin-bottom: 5vh;

  .el-dialog__body {
    height: calc(90vh - 124px);
    padding: 12px 16px;
    overflow: hidden;
  }
}
</style>
