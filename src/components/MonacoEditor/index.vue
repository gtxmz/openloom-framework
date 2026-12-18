<template>
  <div ref="editorContainer" class="editorContainer" />
</template>

<script lang="ts" setup>
import * as monaco from "@/components/MonacoEditor/monaco.lite";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { JS_SPEC } from "./jsMonarch";
import { registerOpenloomThemes } from "./theme";
import { attachScriptAnalysis, detachScriptAnalysis, provideAnalysisCompletions, scheduleDiagnostics } from "./scriptAnalysis";

/** CompletionItemProvider 接口（简化版，用于 props 传递） */
export interface CompletionProviderConfig {
  triggerCharacters?: string[];
  provideCompletionItems: (
    model: monaco.editor.ITextModel,
    position: monaco.Position
  ) => monaco.languages.ProviderResult<monaco.languages.CompletionList>;
}

/** HoverProvider 接口（简化版，用于 props 传递） */
export interface HoverProviderConfig {
  provideHover: (
    model: monaco.editor.ITextModel,
    position: monaco.Position
  ) => monaco.languages.ProviderResult<monaco.languages.Hover>;
}

/** 诊断标记项（行列从 1 开始，右开区间） */
export interface DiagnosticMarkerItem {
  severity: "error" | "warning";
  message: string;
  startLineNumber: number;
  startColumn: number;
  endLineNumber: number;
  endColumn: number;
  code?: string;
}

/** DiagnosticsProvider 接口（简化版，用于 props 传递） */
export interface DiagnosticsProviderConfig {
  provideDiagnostics: (
    model: monaco.editor.ITextModel,
    cursorOffset?: number
  ) => Promise<DiagnosticMarkerItem[]> | DiagnosticMarkerItem[];
}

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    language?: string;
    theme?: string;
    height?: number | string;
    disabled?: boolean;
    minimap?: boolean;
    /** 可选的自动补全提供者 */
    completionProvider?: CompletionProviderConfig;
    /** 可选的悬停提示提供者 */
    hoverProvider?: HoverProviderConfig;
    /**
     * 可选的诊断提供者：返回错误/告警标记，由编辑器统一防抖、渲染与清理。
     * 适用于 SQL 等需要"写完即校验"的语言；不传则完全保持原有行为。
     */
    diagnosticsProvider?: DiagnosticsProviderConfig;
    /** 额外的 Monaco editor 配置项，会与默认配置合并（传入的优先级更高） */
    editorOptions?: monaco.editor.IStandaloneEditorConstructionOptions;
    /**
     * 启用模板变量容错：保留 JSON 语法校验，但忽略包含 ${...} 模板变量所在行的语法错误标记。
     * 适用于请求体等支持 ${组件ID} / ${组件ID.属性名} 动态变量的场景。
     */
    templateVars?: boolean;
    /**
     * 启用服务端脚本静态分析：传入后端场景标识（如 BIZ）后开启实时诊断与真实符号补全；
     * 不传则完全保持原有行为。
     */
    analysisScene?: string;
  }>(),
  {
    modelValue: "",
    language: "java",
    theme: "vs-dark",
    height: 400,
    disabled: false,
    minimap: false
  }
);

const containerHeight = computed(() => (/^\d+$/.test(props.height.toString()) ? props.height + "px" : props.height));
const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
  /** 编辑器实例创建完成时触发（配合 destroy-on-close 对话框，避免外部按固定时序取不到实例） */
  (e: "editorReady", editor: monaco.editor.IStandaloneCodeEditor): void;
}>();
const editorContainer = ref<HTMLElement>();
let editorInstance: monaco.editor.IStandaloneCodeEditor | null = null;
const providerDisposables: monaco.IDisposable[] = [];
let markerFilterGuard = false;

/** 模板变量正则：匹配 ${组件ID} 和 ${组件ID.属性名} */
const TEMPLATE_VAR_RE = /\$\{[^}]+\}/;

/** ============ JS 增强语法高亮与 VS Code 风格主题（全局只注册一次） ============ */

let openloomThemesRegistered = false;
let jsMonarchApplied = false;

/**
 * 注册仿 VS Code 配色的亮、暗主题（定义见 theme.ts）。
 * 主题与语言无关，任何编辑器都需要，必须立即可用。
 */
function registerOpenloomThemesOnce() {
  if (openloomThemesRegistered) return;
  openloomThemesRegistered = true;
  registerOpenloomThemes();
}

/**
 * 覆盖内置 javascript 的 Monarch 词法（定义见 jsMonarch.ts，与在线组件 vue-sfc 共用）。
 * 只在 javascript 语言已加载后应用：SQL 等非 JS 场景不应为此多下载一份语言词法。
 */
function applyJsMonarch() {
  if (jsMonarchApplied) return;
  jsMonarchApplied = true;
  monaco.languages.setMonarchTokensProvider("javascript", JS_SPEC);
}

/** 将内置主题名映射为 VS Code 风格主题 */
const effectiveTheme = computed(() => {
  if (props.theme === "vs") return "openloom-light";
  if (props.theme === "vs-dark" || props.theme === "dark") return "openloom-dark";
  return props.theme;
});

/** 注册语言提供者（在编辑器创建后调用，支持 props 变化时重新注册） */
function registerProviders() {
  // 先清理旧的 provider
  providerDisposables.forEach(d => d.dispose());
  providerDisposables.length = 0;
  if (!editorInstance) return;
  const language = props.language;

  if (props.analysisScene) {
    // 语义分析启用：本地静态片段与远程真实符号合并，按 label 去重（本地优先，保留原有片段与文档）
    const disposable = monaco.languages.registerCompletionItemProvider(language, {
      triggerCharacters: props.completionProvider?.triggerCharacters ?? [".", "(", " "],
      provideCompletionItems: async (model, position, context) => {
        const local = props.completionProvider
          ? await props.completionProvider.provideCompletionItems(model, position)
          : null;
        const localItems: monaco.languages.CompletionItem[] =
          local && "suggestions" in local ? local.suggestions : (local ?? []);
        const remoteItems = await provideAnalysisCompletions(model, position, context?.triggerCharacter);
        const seen = new Set(localItems.map(item => item.label));
        // 本地候选被截断时透传 incomplete，让 Monaco 继续键入时重新请求，而不是在截断清单上本地过滤
        const localIncomplete = Boolean(local && !Array.isArray(local) && local.incomplete);
        return {
          suggestions: [...localItems, ...remoteItems.filter(item => !seen.has(item.label))],
          incomplete: localIncomplete
        };
      }
    });
    providerDisposables.push(disposable);
  } else if (props.completionProvider) {
    const disposable = monaco.languages.registerCompletionItemProvider(language, {
      triggerCharacters: props.completionProvider.triggerCharacters,
      provideCompletionItems: props.completionProvider.provideCompletionItems
    });
    providerDisposables.push(disposable);
  }

  if (props.hoverProvider) {
    const disposable = monaco.languages.registerHoverProvider(language, {
      provideHover: props.hoverProvider.provideHover
    });
    providerDisposables.push(disposable);
  }
}

/** 通用诊断的标记 owner：独立于内置校验（json 等）与服务端分析，避免互相覆盖 */
const DIAGNOSTICS_OWNER = "openloom-diagnostics";
/** 诊断防抖时长（毫秒）：连续输入时不打断，停顿后再算 */
const DIAGNOSTICS_DEBOUNCE = 300;
let diagnosticsTimer: ReturnType<typeof setTimeout> | undefined;
/** 诊断序号：丢弃早于最新一次请求的过期结果 */
let diagnosticsSeq = 0;

/** 取消待执行的诊断 */
function cancelDiagnostics() {
  if (diagnosticsTimer !== undefined) {
    clearTimeout(diagnosticsTimer);
    diagnosticsTimer = undefined;
  }
}

/** 清空本组件写入的诊断标记 */
function clearDiagnostics() {
  const model = editorInstance?.getModel();
  if (!model) return;
  monaco.editor.setModelMarkers(model, DIAGNOSTICS_OWNER, []);
}

/**
 * 立即计算并写入诊断标记。
 * <p>结果按序号丢弃过期项：慢请求返回时若已有更新的编辑，旧结果不再上屏。</p>
 */
async function runDiagnostics() {
  const provider = props.diagnosticsProvider;
  const editor = editorInstance;
  if (!provider || !editor || unmounted) return;
  const model = editor.getModel();
  if (!model) return;
  const seq = ++diagnosticsSeq;
  const position = editor.getPosition();
  const cursorOffset = position ? model.getOffsetAt(position) : undefined;
  try {
    const items = await provider.provideDiagnostics(model, cursorOffset);
    if (unmounted || seq !== diagnosticsSeq || editorInstance !== editor) return;
    monaco.editor.setModelMarkers(
      model,
      DIAGNOSTICS_OWNER,
      items.map(item => ({
        severity: item.severity === "error" ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
        message: item.message,
        startLineNumber: item.startLineNumber,
        startColumn: item.startColumn,
        endLineNumber: item.endLineNumber,
        endColumn: item.endColumn,
        code: item.code
      }))
    );
  } catch (error) {
    console.warn("[MonacoEditor] 诊断计算失败，已跳过本次标记", error);
  }
}

/** 防抖调度诊断 */
function scheduleDiagnosticsRun() {
  if (!props.diagnosticsProvider) return;
  cancelDiagnostics();
  diagnosticsTimer = setTimeout(() => {
    diagnosticsTimer = undefined;
    void runDiagnostics();
  }, DIAGNOSTICS_DEBOUNCE);
}

/**
 * 加载编辑器语言（词法 + 需要的语言服务）；加载失败只降级不抛错。
 *
 * @param language 语言 id
 */
async function loadEditorLanguage(language: string): Promise<void> {
  try {
    await monaco.ensureMonacoLanguage(language);
  } catch (error) {
    console.warn(`[MonacoEditor] 语言 ${language} 加载失败，已降级为纯文本高亮`, error);
  }
}

/** 获取编辑器实例（供父组件调用） */
function getEditor() {
  return editorInstance;
}

/**
 * 在光标处插入代码片段（支持 $0 / ${1:...} 占位符）
 * <p>monaco 0.57 没有 editor.action.insertSnippet 动作，片段插入走 SnippetController2 贡献点；
 * 取不到贡献点时降级为纯文本插入（去掉占位符）。</p>
 *
 * @param snippet 片段文本
 * @returns 是否插入成功（编辑器未就绪返回 false）
 */
function insertSnippet(snippet: string): boolean {
  const editor = editorInstance;
  if (!editor) return false;
  const controller = editor.getContribution("snippetController2") as { insert?: (template: string) => void } | null;
  if (controller?.insert) {
    controller.insert(snippet);
    editor.focus();
    return true;
  }
  const selection = editor.getSelection();
  if (!selection) return false;
  const plain = snippet.replace(/\$\{\d+:([^}]*)\}/g, "$1").replace(/\$\d+/g, "");
  editor.executeEdits("online-catalog", [{ range: selection, text: plain, forceMoveMarkers: true }]);
  editor.focus();
  return true;
}

defineExpose({ getEditor, insertSnippet });

// Java 补全提供器注册（从 pcApp.vue 迁移过来，全局只注册一次）
let javaProviderRegistered = false;

function registerJavaCompletionProvider() {
  if (javaProviderRegistered) return;
  monaco.languages.registerCompletionItemProvider("java", {
    provideCompletionItems: (model, position) => {
      // 这里是您的自定义提示逻辑，例如关键词匹配[2,6](@ref)
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endLineNumber: position.lineNumber,
        endColumn: word.endColumn
      };
      // 示例：静态提示列表，实际应用中可能更复杂
      const suggestions: monaco.languages.CompletionItem[] = [
        // 关键词示例
        {
          label: "public",
          kind: monaco.languages.CompletionItemKind.Keyword,
          insertText: "public ",
          documentation: "访问修饰符 - 公共",
          range: range
        },
        {
          label: "class",
          kind: monaco.languages.CompletionItemKind.Keyword,
          insertText: "class ",
          documentation: "用于声明一个类",
          range: range
        },
        {
          label: "void",
          kind: monaco.languages.CompletionItemKind.Keyword,
          insertText: "void ",
          documentation: "表示方法没有返回值",
          range: range
        },
        {
          label: "import",
          kind: monaco.languages.CompletionItemKind.Keyword,
          insertText: "import ",
          documentation: "导入依赖的类",
          range: range
        },
        // 方法示例
        {
          label: "sout",
          kind: monaco.languages.CompletionItemKind.Method,
          insertText: "System.out.println(${1:message});", // 支持代码片段语法
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: "打印一条消息到标准输出流",
          range: range
        },
        {
          label: "toString",
          kind: monaco.languages.CompletionItemKind.Method,
          insertText: "toString()",
          documentation: "返回对象的字符串表示形式",
          range: range
        },
        // 代码片段示例
        {
          label: "fori",
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText: ["for (int ${1:i} = 0; ${1:i} < ${2:length}; ${1:i}++) {", "\t${0}", "}"].join("\n"),
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: "生成一个for循环结构",
          range: range
        },
        {
          label: "main",
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText: ["public static void main(String[] args) {", "\t${0}", "}"].join("\n"),
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: "生成主方法",
          range: range
        }
      ];
      return { suggestions };
    },
    // 触发字符，输入这些字符时会触发代码提示[6](@ref)
    triggerCharacters: [".", " ", "(", ")", "{", "}", "[", "]", '"', "'"]
  });
  javaProviderRegistered = true;
}

/**
 * 设置模板变量标记过滤器：
 * 当 JSON 内容中存在 ${...} 模板变量时，整个文档无法被 JSON 解析器正确解析，
 * 此时所有校验错误均不可靠，因此清除全部错误标记；
 * 当模板变量被移除后，JSON 校验恢复正常。
 */
function setupTemplateVarMarkerFilter() {
  const filterMarkers = () => {
    if (!editorInstance || markerFilterGuard) return;
    const model = editorInstance.getModel();
    if (!model) return;

    const allMarkers = monaco.editor.getModelMarkers({ resource: model.uri });
    if (allMarkers.length === 0) return;

    // 只要文档中存在模板变量，就清除所有校验错误（整体不可解析，错误不可靠）
    const hasTemplateVar = TEMPLATE_VAR_RE.test(model.getValue());
    if (!hasTemplateVar) return;

    const owner = allMarkers[0].owner;
    markerFilterGuard = true;
    monaco.editor.setModelMarkers(model, owner, []);
    markerFilterGuard = false;
  };

  // 标记变化时过滤（JSON 校验结果通过 markers 返回）
  const disposable = monaco.editor.onDidChangeMarkers(() => filterMarkers());
  providerDisposables.push(disposable);

  // 返回 filterMarkers 供外部内容变化时调用
  return filterMarkers;
}

/** 组件是否已卸载：语言按需加载是异步的，chunk 回来时组件可能已销毁 */
let unmounted = false;

onMounted(async () => {
  if (!editorContainer.value) return;

  // 主题与语言无关，立即注册
  registerOpenloomThemesOnce();

  // 语言词法/语言服务按需加载：失败时降级为纯文本高亮，不阻塞编辑器创建
  await loadEditorLanguage(props.language);
  if (unmounted || !editorContainer.value) return;
  if (props.language === "javascript") applyJsMonarch();

  // 模板变量容错：过滤包含 ${...} 模板变量行的语法错误标记，保留其他正常校验
  let templateVarFilter: (() => void) | undefined;
  if (props.templateVars) {
    templateVarFilter = setupTemplateVarMarkerFilter();
  }

  editorInstance = monaco.editor.create(editorContainer.value, {
    value: props.modelValue,
    language: props.language,
    theme: effectiveTheme.value,
    minimap: { enabled: props.minimap },
    readOnly: props.disabled,
    automaticLayout: true, // 自适应布局
    wordBasedSuggestions: "off", // 禁用基于文档词的建议，避免与自定义 provider 产生重复项
    wordBasedSuggestionsOnlySameLanguage: true,
    ...props.editorOptions // 允许外部覆盖以上任何配置
  });
  // 监听内容变化，通知父组件
  editorInstance.onDidChangeModelContent(() => {
    const value = editorInstance?.getValue();
    if (value !== undefined) {
      emit("update:modelValue", value);
    }
    // 内容变化后延迟重新过滤标记（JSON 校验异步运行，需等标记生成后再过滤）
    if (templateVarFilter) {
      setTimeout(templateVarFilter, 100);
    }
    // 服务端静态分析：内容变化后防抖重算诊断
    const model = editorInstance?.getModel();
    if (model && props.analysisScene) {
      scheduleDiagnostics(model);
    }
    // 本地诊断提供者：内容变化后防抖重算标记
    if (model && props.diagnosticsProvider) {
      scheduleDiagnosticsRun();
    }
  });
  // 注册自定义 provider
  registerProviders();
  // 注册 Java 补全提供器（从 pcApp.vue 迁移，全局只注册一次）
  registerJavaCompletionProvider();
  // 首轮本地诊断
  if (props.diagnosticsProvider) {
    scheduleDiagnosticsRun();
  }
  // 启用服务端静态分析：登记场景并触发首轮诊断
  const model = editorInstance.getModel();
  if (model && props.analysisScene) {
    attachScriptAnalysis(model, props.analysisScene);
  }
  // 通知外部编辑器已就绪（外部可在此挂载光标监听等，不受对话框惰性渲染时序影响）
  emit("editorReady", editorInstance);
});

// 监听外部值变化更新编辑器
watch(
  () => props.modelValue,
  newValue => {
    if (editorInstance && newValue !== editorInstance.getValue()) {
      editorInstance.setValue(newValue || "");
    }
  }
);

// 监听主题变化（跟随全局深浅色切换）
watch(
  () => props.theme,
  () => {
    if (editorInstance) monaco.editor.setTheme(effectiveTheme.value);
  }
);

// 监听 language / completionProvider / hoverProvider / analysisScene 变化时重新注册 provider
watch(
  () => [props.language, props.completionProvider, props.hoverProvider, props.analysisScene],
  async () => {
    const language = props.language;
    // 切换语言同样走按需加载：目标语言未加载时先补齐词法，避免切过去无高亮
    if (language !== editorInstance?.getModel()?.getLanguageId()) {
      await loadEditorLanguage(language);
    }
    if (language === "javascript") applyJsMonarch();
    // 更新编辑器语言模型（切换语法高亮）
    if (editorInstance) {
      const model = editorInstance.getModel();
      if (model && model.getLanguageId() !== language) monaco.editor.setModelLanguage(model, language);
    }
    registerProviders();
  }
);

// 切换分析场景：注销旧场景（清标记）后按新场景重新登记
watch(
  () => props.analysisScene,
  scene => {
    const model = editorInstance?.getModel();
    if (!model) return;
    detachScriptAnalysis(model);
    if (scene) attachScriptAnalysis(model, scene);
  }
);

// 诊断提供者变化：清旧标记并按新提供者重算
watch(
  () => props.diagnosticsProvider,
  provider => {
    diagnosticsSeq++;
    cancelDiagnostics();
    clearDiagnostics();
    if (provider) scheduleDiagnosticsRun();
  }
);

onBeforeUnmount(() => {
  unmounted = true;
  cancelDiagnostics();
  clearDiagnostics();
  // 注销分析并清理诊断标记
  const model = editorInstance?.getModel();
  if (model) detachScriptAnalysis(model);
  // 清理所有注册的 provider
  providerDisposables.forEach(d => d.dispose());
  providerDisposables.length = 0;
  editorInstance?.dispose();
});
</script>

<style scoped>
.editorContainer {
  width: 100%;
  height: v-bind(containerHeight);
}
</style>

<style>
/* 组件 ID 双向联动高亮样式（decoration 位于编辑器 DOM 内，必须为全局样式；
   供设计器各代码编辑器共用的 useComponentCodeHighlight 使用） */
.component-id-highlight {
  background-color: rgba(64, 158, 255, 0.18) !important;
  border-bottom: 1.5px solid #409eff !important;
  border-radius: 2px;
}
</style>
