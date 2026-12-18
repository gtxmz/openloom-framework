/**
 * vue-sfc 脚本区语言服务桥接
 * <p>整份 SFC 的 languageId 是 vue-sfc（Monarch 只做着色），而 Monaco 的 JS/TS 语言服务
 * 只对 typescript/javascript 的 model 生效。这里为每个源码 model 维护一个隐藏的 TS model，
 * 用空行/空格对齐行号列号，补全与悬浮提示都从 TS worker 取结果后原样映射回主文档。</p>
 */

import * as monaco from "@/components/MonacoEditor/monaco";
import { typescript } from "@/components/MonacoEditor/monaco.typescript";
import { ensureOnlineCompDts } from "./onlineCompDts";

/** script 块信息（偏移均为文档绝对偏移） */
export interface ScriptBlock {
  /** 块内容（不含 script 标签） */
  content: string;
  /** 内容首字符所在行（1-based） */
  startLine: number;
  /** 内容首字符所在列（1-based） */
  startColumn: number;
  /** 内容在文档中的起始偏移 */
  startOffset: number;
  /** 内容在文档中的结束偏移 */
  endOffset: number;
}

/** TS worker 的补全项（只取用到的字段） */
interface TsCompletionEntry {
  name: string;
  kind: string;
  kindModifiers?: string;
  sortText?: string;
  filterText?: string;
  insertText?: string;
  documentation?: string;
  source?: string;
}

interface TsQuickInfo {
  displayParts?: Array<{ text: string }>;
  documentation?: string;
}

interface TsWorker {
  getCompletionsAtPosition(fileName: string, position: number): Promise<{ entries: TsCompletionEntry[] } | undefined>;
  getQuickInfoAtPosition(fileName: string, position: number): Promise<TsQuickInfo | undefined>;
}

const SCRIPT_BLOCK_RE = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;

/** 主 model → 隐藏 TS model */
const hiddenModels = new Map<monaco.editor.ITextModel, monaco.editor.ITextModel>();
let hiddenSeq = 0;
let warned = false;

/**
 * 提取脚本块（优先 `<script setup>`）
 * @param model 主文档 model
 * @returns 脚本块信息；没有脚本时返回 null
 */
export function extractScriptBlock(model: monaco.editor.ITextModel): ScriptBlock | null {
  const text = model.getValue();
  const candidates: Array<{ attrs: string; content: string; startOffset: number }> = [];
  SCRIPT_BLOCK_RE.lastIndex = 0;
  let matched: RegExpExecArray | null;
  while ((matched = SCRIPT_BLOCK_RE.exec(text))) {
    const openEnd = matched.index + matched[0].indexOf(">") + 1;
    candidates.push({ attrs: matched[1] ?? "", content: matched[2] ?? "", startOffset: openEnd });
  }
  const chosen = candidates.find(item => /\bsetup\b/.test(item.attrs)) ?? candidates[0];
  if (!chosen) return null;
  const position = model.getPositionAt(chosen.startOffset);
  return {
    content: chosen.content,
    startLine: position.lineNumber,
    startColumn: position.column,
    startOffset: chosen.startOffset,
    endOffset: chosen.startOffset + chosen.content.length
  };
}

/** 光标是否位于脚本块内容内 */
export function isInsideScript(model: monaco.editor.ITextModel, position: monaco.Position, block: ScriptBlock): boolean {
  const offset = model.getOffsetAt(position);
  return offset >= block.startOffset && offset <= block.endOffset;
}

/**
 * 构造与主文档行列对齐的隐藏脚本内容
 * <p>前置空行与首行列空格让 TS 返回的行列可直接用于主文档，无需再做位置换算。</p>
 */
export function buildAlignedScriptCode(block: ScriptBlock): string {
  return "\n".repeat(block.startLine - 1) + " ".repeat(block.startColumn - 1) + block.content;
}

/** 取得（或更新）主 model 对应的隐藏 TS model */
function getHiddenModel(model: monaco.editor.ITextModel, block: ScriptBlock): monaco.editor.ITextModel {
  const code = buildAlignedScriptCode(block);
  let hidden = hiddenModels.get(model);
  if (!hidden || hidden.isDisposed()) {
    // 顺带清理已销毁主文档对应的残留 model
    for (const [main, value] of hiddenModels) {
      if (main.isDisposed()) {
        value.dispose();
        hiddenModels.delete(main);
      }
    }
    // 必须是 file:// 路径：TS 的 node 模块解析会沿目录向上找 node_modules，
    // 只有落在同一文件系统根下才能命中 addExtraLib 注册的 file:///node_modules/* 声明
    hidden = monaco.editor.createModel(
      code,
      "typescript",
      monaco.Uri.parse(`file:///openloom-online-script/${++hiddenSeq}.ts`)
    );
    hiddenModels.set(model, hidden);
    return hidden;
  }
  if (hidden.getValue() !== code) hidden.setValue(code);
  return hidden;
}

/** 获取 TS worker（失败时返回 null，编辑不被中断） */
async function getWorker(uri: monaco.Uri): Promise<TsWorker | null> {
  try {
    ensureOnlineCompDts();
    // 0.57 顶层 API 先异步返回 worker 工厂，再按 model uri 取具体 worker
    const factory = await typescript.getTypeScriptWorker();
    return (await factory(uri)) as unknown as TsWorker;
  } catch (error) {
    if (!warned) {
      warned = true;
      console.warn("[在线组件-脚本语言服务] TS worker 不可用，脚本补全降级为静态清单", error);
    }
    return null;
  }
}

/** TS 元素类型 → Monaco 补全图标类型 */
export function mapCompletionKind(kind: string): monaco.languages.CompletionItemKind {
  const K = monaco.languages.CompletionItemKind;
  switch (kind) {
    case "function":
    case "local function":
    case "method":
    case "call":
    case "construct":
      return K.Function;
    case "property":
    case "getter":
    case "setter":
      return K.Property;
    case "var":
    case "let":
    case "const":
    case "local var":
    case "parameter":
    case "alias":
      return K.Variable;
    case "class":
      return K.Class;
    case "interface":
      return K.Interface;
    case "type":
    case "type parameter":
      return K.TypeParameter;
    case "enum":
    case "enum member":
      return K.Enum;
    case "module":
    case "external module name":
      return K.Module;
    case "keyword":
    case "scriptElement":
      return K.Keyword;
    case "field":
      return K.Field;
    case "string":
      return K.Value;
    default:
      return K.Text;
  }
}

/** 补全项 detail 文案 */
function completionDetail(entry: TsCompletionEntry): string {
  if (entry.source) return `${entry.kind} · ${entry.source}`;
  return entry.kind;
}

/** 把 TS 补全项转换为 Monaco 补全项（行列与主文档一致） */
function toCompletionItems(
  entries: TsCompletionEntry[],
  position: monaco.Position,
  range: monaco.IRange
): monaco.languages.CompletionItem[] {
  return entries.map(entry => ({
    label: entry.name,
    kind: mapCompletionKind(entry.kind),
    detail: completionDetail(entry),
    documentation: entry.documentation ? { value: entry.documentation } : undefined,
    insertText: entry.insertText ?? entry.name,
    filterText: entry.filterText,
    // TS 的 sortText 自带相关性排序；前缀 0 让语言服务候选排在静态清单之前
    sortText: `0${entry.sortText ?? entry.name}`,
    range
  }));
}

/**
 * 脚本区补全
 * @returns TS 候选；不在脚本区或语言服务不可用时返回 null
 */
export async function provideScriptCompletions(
  model: monaco.editor.ITextModel,
  position: monaco.Position
): Promise<monaco.languages.CompletionList | null> {
  const block = extractScriptBlock(model);
  if (!block || !isInsideScript(model, position, block)) return null;
  const hidden = getHiddenModel(model, block);
  const worker = await getWorker(hidden.uri);
  if (!worker) return null;
  try {
    const info = await worker.getCompletionsAtPosition(hidden.uri.toString(), hidden.getOffsetAt(position));
    if (!info?.entries?.length) return { suggestions: [] };
    const word = model.getWordUntilPosition(position);
    return {
      suggestions: toCompletionItems(info.entries, position, {
        startLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endLineNumber: position.lineNumber,
        endColumn: word.endColumn
      })
    };
  } catch {
    return null;
  }
}

/** 脚本区悬浮提示（显示真实类型签名与注释） */
export async function provideScriptHover(
  model: monaco.editor.ITextModel,
  position: monaco.Position
): Promise<monaco.languages.Hover | null> {
  const block = extractScriptBlock(model);
  if (!block || !isInsideScript(model, position, block)) return null;
  const hidden = getHiddenModel(model, block);
  const worker = await getWorker(hidden.uri);
  if (!worker) return null;
  try {
    const info = await worker.getQuickInfoAtPosition(hidden.uri.toString(), hidden.getOffsetAt(position));
    const signature = info?.displayParts?.map(part => part.text).join("") ?? "";
    if (!signature && !info?.documentation) return null;
    const word = model.getWordUntilPosition(position);
    return {
      range: {
        startLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endLineNumber: position.lineNumber,
        endColumn: word.endColumn
      },
      contents: [
        ...(signature ? [{ value: "```typescript\n" + signature + "\n```" }] : []),
        ...(info?.documentation ? [{ value: info.documentation }] : [])
      ]
    };
  } catch {
    return null;
  }
}

/**
 * 预热语言服务
 * <p>编辑页在编辑器就绪后调用，避免用户首次输入时等待 TS worker 启动。</p>
 */
export function warmupScriptService(model: monaco.editor.ITextModel | null | undefined): void {
  ensureOnlineCompDts();
  if (!model) return;
  const block = extractScriptBlock(model);
  if (!block) return;
  const hidden = getHiddenModel(model, block);
  void getWorker(hidden.uri);
}

/** 释放全部隐藏 model（编辑页卸载时调用） */
export function disposeScriptService(): void {
  for (const hidden of hiddenModels.values()) hidden.dispose();
  hiddenModels.clear();
}
