import http from "@/api";
import type { CustomAxiosRequestConfig } from "@/api";

/** 脚本静态分析请求 */
export interface ScriptAnalyzeParams {
  /** 场景标识（后端 ScriptAnalysisProfiles，如 BIZ） */
  scene: string;
  /** 脚本内容 */
  content: string;
  /** 光标行号（1 基，与 Monaco 一致），不传只做诊断 */
  cursorLine?: number;
  /** 光标列号（1 基，与 Monaco 一致） */
  cursorColumn?: number;
  /** 是否返回补全候选 */
  includeCompletions?: boolean;
}

/** 脚本诊断项（行列号已映射回用户原文） */
export interface ScriptDiagnostic {
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
  severity: "ERROR" | "WARNING";
  message: string;
  code?: string;
}

/** 脚本补全候选（仅真实符号，关键字与静态片段由前端内置提供器负责） */
export interface ScriptCompletion {
  label: string;
  kind: "variable" | "field" | "method" | "class" | "interface" | "enum";
  detail?: string;
  documentation?: string;
  insertText?: string;
  sortText?: string;
}

/** 脚本静态分析结果 */
export interface ScriptAnalyzeResult {
  diagnostics: ScriptDiagnostic[];
  completions: ScriptCompletion[];
  /** 降级原因：CLASSPATH / TIMEOUT / BUSY / TOO_LARGE / UNSUPPORTED，正常为空 */
  degraded?: string | null;
  costMs?: number | null;
}

/** 脚本静态分析 API */
export const scriptAnalysisApi = () => ({
  /**
   * 分析脚本片段（只解析与语义分析，不执行）
   * @param params 场景、内容与光标位置
   */
  analyze: (params: ScriptAnalyzeParams) => {
    return http.post<ScriptAnalyzeResult>("/script/analyze", params, {
      loading: false,
      cancel: false,
      silent: true
    } as CustomAxiosRequestConfig);
  }
});
