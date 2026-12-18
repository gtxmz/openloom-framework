<template>
  <el-dialog
    v-model="visible"
    title="Y轴界限编辑器"
    width="70%"
    destroy-on-close
    draggable
    :close-on-click-modal="false"
    class="yaxis-limit-dialog"
  >
    <div class="dialog-body">
      <!-- 左侧面板：参数说明 -->
      <div class="left-panel">
        <div class="hint-section">
          <div class="section-title">函数签名</div>
          <div class="code-example" v-html="highlightedSignature" />

          <div class="section-title">参数说明 <span class="section-hint">（点击插入）</span></div>
          <div class="hint-list">
            <div v-for="param in funcParams" :key="param.name" class="hint-item">
              <code class="hint-code" @click="insertAtCursor(param.name)">{{ param.name }}</code>
              <span class="hint-type">{{ param.type }}</span>
              <span class="hint-desc">{{ param.description }}</span>
            </div>
          </div>

          <div class="hint-divider" />

          <div class="section-title">ctx 属性详情 <span class="section-hint">（点击插入）</span></div>
          <div class="hint-list">
            <div v-for="prop in ctxProps" :key="prop.name" class="hint-item">
              <code class="hint-code" @click="insertAtCursor('ctx.' + prop.name)">ctx.{{ prop.name }}</code>
              <span class="hint-type">{{ prop.type }}</span>
              <span class="hint-desc">{{ prop.description }}</span>
            </div>
          </div>

          <div class="hint-divider" />

          <div class="section-title">返回值</div>
          <div class="hint-list">
            <div class="hint-item">
              <span class="hint-type">number</span>
              <span class="hint-desc"
                >返回一个数值作为 Y 轴的 {{ limitType === "min" ? "最小值" : "最大值" }}，返回 null/undefined 表示不限制</span
              >
            </div>
          </div>

          <div class="section-title">示例</div>
          <div class="code-example" v-html="highlightedExample" />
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
import * as monaco from "@/components/MonacoEditor/monaco";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import type { CompletionProviderConfig } from "@/components/MonacoEditor/index.vue";

defineOptions({ name: "YAxisLimitEditor" });

const visible = defineModel<boolean>("visible", { default: false });

const props = defineProps<{
  /** 初始代码内容 */
  initialCode?: string;
  /** 界限类型：min 或 max */
  limitType?: "min" | "max";
  /** Y轴索引：0=左轴，1=右轴 */
  axisIndex?: number;
  /** Y轴名称 */
  axisName?: string;
}>();

const emit = defineEmits<{
  confirm: [code: string];
}>();

const monacoRef = ref<InstanceType<typeof MonacoEditor> | null>(null);
const codeContent = ref("");

// 函数参数定义
const funcParams = [{ name: "ctx", type: "object", description: "图表上下文对象，包含以下属性" }];

// ctx 属性详情
const ctxProps = [
  { name: "primaryData", type: "any[]", description: "主系列数据（Y轴数据）" },
  { name: "secondaryData", type: "any[]", description: "X轴类目数据" },
  { name: "resolvedSeriesData", type: "any[][]", description: "多系列解析后的数据（每个系列独立的数据数组）" },
  { name: "props", type: "object", description: "当前图表组件的所有属性配置" },
  { name: "axisIndex", type: "number", description: "当前Y轴索引（0=左轴，1=右轴）" },
  { name: "seriesConfig", type: "object[]", description: "解析后的系列配置数组" }
];

const axisLabel = computed(() => {
  const idx = props.axisIndex ?? 0;
  const name = props.axisName;
  if (name) return `${name}（${idx === 0 ? "左" : "右"}Y轴）`;
  return idx === 0 ? "左Y轴" : "右Y轴";
});

const limitLabel = computed(() => (props.limitType === "min" ? "最小值（min）" : "最大值（max）"));

// 函数签名
const signatureCode = computed(() => {
  return `function(ctx) {\n  // ctx.primaryData  — 主系列数据\n  // ctx.axisIndex    — ${props.axisIndex ?? 0}（${axisLabel.value}）\n  // 返回: number | null\n  return 0; // ${limitLabel.value}\n}`;
});

// 示例代码
const exampleCode = computed(() => {
  const lines: string[] = [];
  lines.push(`// 示例1：固定值`);
  lines.push(`return 0;`);
  lines.push(``);
  lines.push(`// 示例2：根据数据动态计算`);
  lines.push(`const data = ctx.primaryData || [];`);
  lines.push(`if (!data.length) return null;`);
  lines.push(`const max = Math.max(...data.filter(v => typeof v === 'number'));`);
  lines.push(`return Math.ceil(max * 1.2); // 上限留20%余量`);
  lines.push(``);
  lines.push(`// 示例3：根据多系列数据计算`);
  lines.push(`const allData = (ctx.resolvedSeriesData || []).flat();`);
  lines.push(`return Math.floor(Math.min(...allData) * 0.9);`);
  return lines.join("\n");
});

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
    "undefined"
  ]);
  const isIdChar = (c: string) => /[a-zA-Z_$\d]/.test(c);
  const result: string[] = [];
  let i = 0;
  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1];
    if (ch === "/" && next === "/") {
      let end = code.indexOf("\n", i);
      if (end === -1) end = code.length;
      result.push(`<span class="hl-comment">${escapeHtml(code.slice(i, end))}</span>`);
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
      result.push(`<span class="hl-string">${escapeHtml(code.slice(i, j))}</span>`);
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
          result.push(escapeHtml(word));
        }
      }
      i = j;
      continue;
    }
    result.push(escapeHtml(ch));
    i++;
  }
  return result.join("");
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const highlightedSignature = computed(() => highlightJS(signatureCode.value));
const highlightedExample = computed(() => highlightJS(exampleCode.value));

// 对话框生命周期
watch(visible, async val => {
  if (val) {
    codeContent.value = props.initialCode || "";
    await nextTick();
    clearErrors();
  } else {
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
// Monaco Provider：自动补全
// ============================================================

const completionProvider = computed<CompletionProviderConfig>(() => ({
  triggerCharacters: [".", "("],
  provideCompletionItems: (model: monaco.editor.ITextModel, position: monaco.Position) => {
    const lineContent = model.getLineContent(position.lineNumber);
    const textBefore = lineContent.substring(0, position.column - 1);

    // ctx. 后面提示属性列表
    const ctxDotMatch = textBefore.match(/ctx\.(\w*)$/);
    if (ctxDotMatch) {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endLineNumber: position.lineNumber,
        endColumn: word.endColumn
      };
      return {
        suggestions: ctxProps.map((prop, idx) => ({
          label: prop.name,
          kind: monaco.languages.CompletionItemKind.Property,
          insertText: prop.name,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          detail: prop.type,
          documentation: { value: `**ctx.${prop.name}**\n\n类型: \`${prop.type}\`\n\n${prop.description}` },
          sortText: String(idx),
          range
        }))
      };
    }

    // 普通位置提示 ctx 参数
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
          label: "ctx",
          kind: monaco.languages.CompletionItemKind.Variable,
          insertText: "ctx",
          detail: "图表上下文",
          documentation: {
            value:
              "**ctx** — 图表上下文对象\n\n" + ctxProps.map(p => `- \`ctx.${p.name}\` (${p.type}): ${p.description}`).join("\n")
          },
          sortText: "0",
          range
        },
        {
          label: "Math",
          kind: monaco.languages.CompletionItemKind.Module,
          insertText: "Math",
          detail: "数学对象",
          documentation: {
            value:
              "**Math** — 数学对象\n\n- `Math.max(...values)` 最大值\n- `Math.min(...values)` 最小值\n- `Math.ceil(n)` 向上取整\n- `Math.floor(n)` 向下取整\n- `Math.round(n)` 四舍五入"
          },
          sortText: "1",
          range
        }
      ]
    };
  }
}));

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

/** 校验代码，返回错误列表 */
function validateCode(code: string): CodeError[] {
  const errors: CodeError[] = [];

  // 1. 语法检查
  try {
    new Function("ctx", code);
  } catch (e: unknown) {
    if (e instanceof SyntaxError) {
      const match = e.message.match(/\((\d+):(\d+)\)/);
      if (match) {
        errors.push({
          message: `语法错误: ${e.message}`,
          startLine: parseInt(match[1]),
          startCol: parseInt(match[2]),
          endLine: parseInt(match[1]),
          endCol: parseInt(match[2]) + 1
        });
      } else {
        errors.push({
          message: `语法错误: ${e.message}`,
          startLine: 1,
          startCol: 1,
          endLine: 1,
          endCol: 2
        });
      }
    }
  }

  // 2. 返回值类型检查：用模拟 ctx 执行函数，检查返回值是否为 number/null/undefined
  if (errors.length === 0) {
    try {
      const fn = new Function("ctx", code);
      const mockCtx = {
        primaryData: [1, 2, 3],
        secondaryData: ["a", "b", "c"],
        resolvedSeriesData: [[1, 2, 3]],
        props: {},
        axisIndex: props.axisIndex ?? 0,
        seriesConfig: []
      };
      const result = fn(mockCtx);
      if (result !== null && result !== undefined && typeof result !== "number") {
        errors.push({
          message: `返回值类型错误: 函数应返回 number | null | undefined，实际返回 ${typeof result}`,
          startLine: 1,
          startCol: 1,
          endLine: 1,
          endCol: 2
        });
      }
    } catch {
      // 运行时错误不阻塞保存，仅语法错误阻塞
    }
  }

  // 3. 禁止重定义保留参数
  const lines = code.split("\n");
  lines.forEach((line, lineIndex) => {
    const redefinePattern = /\b(var|let|const|function)\s+([\w$]+)/g;
    for (const match of line.matchAll(redefinePattern)) {
      const varName = match[2];
      if (varName === "ctx") {
        errors.push({
          message: `"ctx" 是保留参数名，不能重新定义`,
          startLine: lineIndex + 1,
          startCol: (match.index ?? 0) + 1,
          endLine: lineIndex + 1,
          endCol: (match.index ?? 0) + match[0].length + 1
        });
      }
    }
  });

  return errors;
}

/** 在编辑器中显示错误标记 */
function showErrorsInEditor(errors: CodeError[]) {
  const editor = monacoRef.value?.getEditor();
  if (!editor) return;
  const model = editor.getModel();
  if (!model) return;

  const markers: monaco.editor.IMarkerData[] = errors.map(err => ({
    severity: monaco.MarkerSeverity.Error,
    message: err.message,
    startLineNumber: err.startLine,
    startColumn: err.startCol,
    endLineNumber: err.endLine,
    endColumn: err.endCol
  }));

  monaco.editor.setModelMarkers(model, "yaxis-limit-validator", markers);
}

/** 清除编辑器中的错误标记 */
function clearErrors() {
  const editor = monacoRef.value?.getEditor();
  if (!editor) return;
  const model = editor.getModel();
  if (!model) return;
  monaco.editor.setModelMarkers(model, "yaxis-limit-validator", []);
}

// 实时校验代码（debounce 500ms）
let validateTimer: ReturnType<typeof setTimeout> | null = null;

watch(codeContent, newCode => {
  if (validateTimer) clearTimeout(validateTimer);
  validateTimer = setTimeout(() => {
    if (!newCode.trim()) {
      clearErrors();
      return;
    }
    const errors = validateCode(newCode);
    showErrorsInEditor(errors);
  }, 500);
});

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

  .hint-divider {
    height: 1px;
    background: #ebeef5;
    margin: 8px 0;
  }

  .hint-desc {
    color: #606266;
    font-size: 14px;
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
    :deep(.hl-property) {
      color: #871094;
    }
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
</style>

<style lang="scss">
.yaxis-limit-dialog {
  --el-dialog-margin-top: 3vh;
  margin-bottom: 3vh;

  .el-dialog__body {
    height: calc(80vh - 124px);
    padding: 12px 16px;
    overflow: hidden;
  }
}
</style>
