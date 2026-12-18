import * as monaco from "@/components/MonacoEditor/monaco.lite";
import { scriptAnalysisApi, type ScriptAnalyzeResult, type ScriptCompletion } from "@/api/modules/system/scriptAnalysis";

/** 诊断标记的 owner，与 JSON 模板变量过滤等其他标记互不干扰 */
const MARKER_OWNER = "openloom-java-analysis";
/** 诊断防抖：内容变化后等待用户停顿再请求 */
const DIAGNOSTIC_DEBOUNCE_MS = 500;
/** 补全防抖：Monaco 触发字符较多，必须去掉高频请求 */
const COMPLETION_DEBOUNCE_MS = 120;
/** 成员补全防抖：点号触发时用户期待即时候选，单独用更短的等待 */
const MEMBER_COMPLETION_DEBOUNCE_MS = 50;

/** 单个编辑模型的补全/诊断状态 */
interface AnalysisState {
  scene: string;
  /** 诊断防抖定时器 */
  diagnosticTimer?: number;
  /** 补全防抖定时器 */
  completionTimer?: number;
  /** 等待中的补全回调（被新请求取消时回调空结果） */
  pendingCompletion?: ((items: monaco.languages.CompletionItem[]) => void) | null;
  /** 诊断请求序号，用于丢弃过期响应 */
  diagnosticToken: number;
  /** 补全请求序号 */
  completionToken: number;
}

/** 模型 → 分析配置；未登记的模型不参与远程分析 */
const states = new WeakMap<monaco.editor.ITextModel, AnalysisState>();

/** 后端候选类型 → Monaco 候选类型 */
const KIND_MAP: Record<ScriptCompletion["kind"], monaco.languages.CompletionItemKind> = {
  variable: monaco.languages.CompletionItemKind.Variable,
  field: monaco.languages.CompletionItemKind.Field,
  method: monaco.languages.CompletionItemKind.Method,
  class: monaco.languages.CompletionItemKind.Class,
  interface: monaco.languages.CompletionItemKind.Interface,
  enum: monaco.languages.CompletionItemKind.Enum
};

/**
 * 登记编辑模型的分析场景并触发首次诊断
 * @param model 编辑模型
 * @param scene 后端场景标识（如 BIZ）
 */
export function attachScriptAnalysis(model: monaco.editor.ITextModel, scene: string) {
  if (!scene) return;
  states.set(model, { scene, diagnosticToken: 0, completionToken: 0 });
  scheduleDiagnostics(model, 0);
}

/**
 * 注销编辑模型的分析场景：清理定时器、取消等待中的补全并清除诊断标记
 * @param model 编辑模型
 */
export function detachScriptAnalysis(model: monaco.editor.ITextModel) {
  const state = states.get(model);
  if (state) {
    if (state.diagnosticTimer) window.clearTimeout(state.diagnosticTimer);
    if (state.completionTimer) window.clearTimeout(state.completionTimer);
    state.pendingCompletion?.([]);
    state.pendingCompletion = null;
    states.delete(model);
  }
  if (!model.isDisposed()) {
    monaco.editor.setModelMarkers(model, MARKER_OWNER, []);
  }
}

/**
 * 触发诊断：先清旧标记，停顿后请求后端并回写新标记
 * @param model 编辑模型
 * @param delay 防抖毫秒数
 */
export function scheduleDiagnostics(model: monaco.editor.ITextModel, delay = DIAGNOSTIC_DEBOUNCE_MS) {
  const state = states.get(model);
  if (!state || model.isDisposed()) return;
  if (state.diagnosticTimer) window.clearTimeout(state.diagnosticTimer);
  monaco.editor.setModelMarkers(model, MARKER_OWNER, []);
  const token = ++state.diagnosticToken;
  state.diagnosticTimer = window.setTimeout(async () => {
    state.diagnosticTimer = undefined;
    const content = model.getValue();
    try {
      const response = await scriptAnalysisApi().analyze({
        scene: state.scene,
        content,
        includeCompletions: false
      });
      if (token !== state.diagnosticToken || model.isDisposed() || model.getValue() !== content) return;
      applyDiagnostics(model, response?.data);
    } catch {
      //分析失败保持无标记，不打断编辑
    }
  }, delay);
}

/**
 * 请求光标处补全候选（带防抖与取消）；模型未登记分析场景时返回空
 * @param model 编辑模型
 * @param position 光标位置
 * @param triggerCharacter Monaco 传入的触发字符，点号触发时用更短的防抖
 * @returns 候选清单
 */
export function provideAnalysisCompletions(
  model: monaco.editor.ITextModel,
  position: monaco.Position,
  triggerCharacter?: string
): Promise<monaco.languages.CompletionItem[]> {
  const state = states.get(model);
  if (!state || model.isDisposed()) return Promise.resolve([]);
  //取消上一次仍在等待的补全，避免 Monaco 悬着不返回
  state.pendingCompletion?.([]);
  state.pendingCompletion = null;
  if (state.completionTimer) window.clearTimeout(state.completionTimer);
  const delay = triggerCharacter === "." ? MEMBER_COMPLETION_DEBOUNCE_MS : COMPLETION_DEBOUNCE_MS;
  const token = ++state.completionToken;
  return new Promise(resolve => {
    const finish = (items: monaco.languages.CompletionItem[]) => {
      if (state.pendingCompletion === finish) {
        state.pendingCompletion = null;
      }
      resolve(items);
    };
    state.pendingCompletion = finish;
    state.completionTimer = window.setTimeout(async () => {
      state.completionTimer = undefined;
      const content = model.getValue();
      try {
        const response = await scriptAnalysisApi().analyze({
          scene: state.scene,
          content,
          cursorLine: position.lineNumber,
          cursorColumn: position.column,
          includeCompletions: true
        });
        if (token !== state.completionToken || model.isDisposed() || model.getValue() !== content) {
          finish([]);
          return;
        }
        finish(toSuggestions(model, position, response?.data));
      } catch {
        finish([]);
      }
    }, delay);
  });
}

/**
 * 后端诊断回写为 Monaco 标记（行列号越界时夹到模型范围内）
 * @param model 编辑模型
 * @param result 分析结果
 */
function applyDiagnostics(model: monaco.editor.ITextModel, result?: ScriptAnalyzeResult | null) {
  const diagnostics = result?.diagnostics ?? [];
  const lineCount = model.getLineCount();
  const markers: monaco.editor.IMarkerData[] = diagnostics.map(item => {
    const startLine = clamp(item.startLine, 1, lineCount);
    const endLine = clamp(item.endLine, startLine, lineCount);
    const maxColumn = model.getLineMaxColumn(endLine);
    return {
      startLineNumber: startLine,
      startColumn: clamp(item.startColumn, 1, maxColumn),
      endLineNumber: endLine,
      endColumn: clamp(item.endColumn, 1, maxColumn),
      message: item.message,
      severity: item.severity === "ERROR" ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
      source: "java",
      code: item.code
    };
  });
  monaco.editor.setModelMarkers(model, MARKER_OWNER, markers);
}

/**
 * 后端候选转换为 Monaco 候选
 * @param model 编辑模型
 * @param position 光标位置
 * @param result 分析结果
 * @returns Monaco 候选清单
 */
function toSuggestions(
  model: monaco.editor.ITextModel,
  position: monaco.Position,
  result?: ScriptAnalyzeResult | null
): monaco.languages.CompletionItem[] {
  const completions = result?.completions ?? [];
  if (completions.length === 0) return [];
  const word = model.getWordUntilPosition(position);
  const range: monaco.IRange = {
    startLineNumber: position.lineNumber,
    startColumn: word.startColumn,
    endLineNumber: position.lineNumber,
    endColumn: word.endColumn
  };
  return completions.map(item => ({
    label: item.label,
    kind: KIND_MAP[item.kind] ?? monaco.languages.CompletionItemKind.Text,
    detail: item.detail,
    documentation: item.documentation,
    insertText: item.insertText || item.label,
    sortText: item.sortText,
    range
  }));
}

/**
 * 数值夹取
 * @param value 原值
 * @param min 最小值
 * @param max 最大值
 * @returns 夹取后的值
 */
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
