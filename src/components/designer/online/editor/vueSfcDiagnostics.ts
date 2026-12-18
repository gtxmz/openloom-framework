/**
 * 在线组件源码行内诊断
 * 用 compiler-sfc 做静态分析，把错误以 Monaco marker 形式挂到源码行上。
 * 诊断是异步且可能被连续输入打断的，故用 debounce + 代次校验保证只有最新一次结果落地。
 */

import * as monaco from "@/components/MonacoEditor/monaco";
import { analyzeOnlineSfc } from "../compiler";
import type { OnlineCompileIssue } from "../types";

/** marker owner 固定值：与预览区编译错误卡片互不清除 */
export const ONLINE_SFC_MARKER_OWNER = "online-sfc";

export interface OnlineSfcDiagnosticsOptions {
  /** 取当前源码（切换 PC/移动 tab 时由调用方返回对应源码） */
  getSource: () => string;
  /** 结果落地前再确认一次是否仍应展示（例如已切走 tab） */
  isActive?: () => boolean;
  /** 输入停顿多久后分析，默认 800ms */
  delay?: number;
}

export interface OnlineSfcDiagnostics {
  /** 源码变化时调用（可高频调用，内部 debounce） */
  schedule: () => void;
  /** 清空标记并让下次分析重新执行 */
  clear: () => void;
  dispose: () => void;
}

/** 诊断明细 → marker（无行号的挂到文首） */
function toMarkers(issues: OnlineCompileIssue[], model: monaco.editor.ITextModel): monaco.editor.IMarkerData[] {
  const lineCount = model.getLineCount();
  return issues.map(issue => {
    const line = Math.min(Math.max(issue.line ?? 1, 1), lineCount);
    const column = Math.max(issue.column ?? 1, 1);
    const maxColumn = model.getLineMaxColumn(line);
    return {
      severity: 8, // Monaco.MarkerSeverity.Error，避免为常量引入运行时依赖
      message: issue.message,
      source: "在线组件",
      startLineNumber: line,
      startColumn: Math.min(column, maxColumn),
      endLineNumber: line,
      endColumn: Math.min(column + 1, maxColumn)
    };
  });
}

export function createOnlineSfcDiagnostics(
  editor: monaco.editor.IStandaloneCodeEditor,
  options: OnlineSfcDiagnosticsOptions
): OnlineSfcDiagnostics {
  const delay = options.delay ?? 800;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;
  let lastSource: string | undefined;
  let disposed = false;
  let lastModel: monaco.editor.ITextModel | null = null;

  const setMarkers = (model: monaco.editor.ITextModel | null, markers: monaco.editor.IMarkerData[]) => {
    if (model && !model.isDisposed()) {
      monaco.editor.setModelMarkers(model, ONLINE_SFC_MARKER_OWNER, markers);
    }
  };

  const run = async () => {
    if (disposed) return;
    const model = editor.getModel();
    if (!model) return;
    lastModel = model;
    const source = options.getSource();
    if (source === lastSource) return;
    const current = ++generation;
    let issues: OnlineCompileIssue[] = [];
    try {
      issues = await analyzeOnlineSfc(source);
    } catch {
      // 分析自身异常不应打断编辑，静默跳过本轮
      return;
    }
    if (disposed || current !== generation) return;
    lastSource = source;
    if (options.isActive && !options.isActive()) {
      setMarkers(model, []);
      return;
    }
    setMarkers(model, toMarkers(issues, model));
  };

  const schedule = () => {
    if (disposed) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void run();
    }, delay);
  };

  const clear = () => {
    if (timer) {
      clearTimeout(timer);
      timer = undefined;
    }
    generation++;
    lastSource = undefined;
    setMarkers(lastModel ?? editor.getModel(), []);
  };

  const dispose = () => {
    clear();
    disposed = true;
    lastModel = null;
  };

  return { schedule, clear, dispose };
}
