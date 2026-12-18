/**
 * 模板表达式补全兜底
 * <p>Vue 语言服务只为 class/style 属性值与空插值产出模板表达式候选；普通指令值
 * （v-if / v-for / v-on / v-bind / v-slot）和插值内的标识符位置在补全链路上
 * 没有 completion 映射，取不到任何候选。这里在主线程用 script 顶层声明与
 * Vue 模板全局补齐，并按光标前已输入的标识符前缀过滤。
 * 语言服务已覆盖的位置（class/style 值、空插值）返回 null，避免出现重复候选。</p>
 */

import type * as monaco from "@/components/MonacoEditor/monaco";
import { buildSfcSymbolIndex, type SfcSymbolIndex } from "../vueSfcSymbols";

/** 模板表达式补全上下文 */
export interface TemplateExpressionContext {
  /** 表达式内容在行内的起点（0-based 列） */
  contentStart: number;
  /** 光标前已输入的标识符前缀，可为空 */
  prefix: string;
  /** 前缀在行内的起点（0-based 列）；无前缀时即光标处 */
  prefixStart: number;
  /** 事件监听表达式（v-on / @），追加 $event */
  isEvent: boolean;
}

/** 值是 JavaScript 表达式、且语言服务不产出补全的属性 */
const EXPRESSION_ATTR_RE =
  /(?:^|\s)(v-if|v-else-if|v-for|v-show|v-html|v-text|v-memo|v-model(?::[\w.-]+)?|v-bind(?::[\w.-]+)?|v-on(?::[\w.-]+)?|v-slot(?::[\w.-]+)?|@[\w.:-]*|#[\w.-]*|:[\w.:-]+)\s*=\s*(["'])/g;

/** 语言服务已为这些属性值提供候选，兜底不再接管 */
const VUE_OWNED_ATTRS = new Set(["class", ":class", "style", ":style"]);

/** Vue 模板可直接访问的实例属性 */
export const TEMPLATE_GLOBALS = ["$attrs", "$slots", "$refs", "$props", "$emit"];

/** 候选清单项 */
export interface TemplateCandidate {
  label: string;
  detail: string;
}

/** v-bind:xxx 归一化为 :xxx */
function normalizeAttrName(raw: string): string {
  const name = raw.toLowerCase();
  return name.startsWith("v-bind:") ? `:${name.slice("v-bind:".length)}` : name;
}

/** 光标是否落在未闭合的字符串字面量内 */
function isInsideString(content: string): boolean {
  let quote: string | null = null;
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
  }
  return quote !== null;
}

/** 由表达式内容推导补全上下文；成员访问等静态兜底覆盖不到的位置返回 null */
function buildContext(
  contentStart: number,
  content: string,
  isEvent: boolean
): TemplateExpressionContext | null {
  // 点号后需要类型成员列表，静态兜底给不了
  if (/\.\s*$/.test(content)) return null;
  // 字符串字面量内补变量会改变字符串含义
  if (isInsideString(content)) return null;
  const prefixMatch = /[A-Za-z_$][\w$]*$/.exec(content);
  if (!prefixMatch) {
    // 表达式已写出完整值（foo()、[1, 2]、{ a: 1 }、123、'text'）时不再弹整表候选
    if (/[)\]}\d'"`]$/.test(content)) return null;
    return { contentStart, prefix: "", prefixStart: contentStart + content.length, isEvent };
  }
  // props.ho 这类成员名同样交给类型服务
  if (/\.\s*$/.test(content.slice(0, prefixMatch.index))) return null;
  return {
    contentStart,
    prefix: prefixMatch[0],
    prefixStart: contentStart + prefixMatch.index,
    isEvent
  };
}

/**
 * 判断光标前文本是否落在需要兜底的模板表达式内
 * <p>只处理单行：表达式起点在光标所在行找不到时不接管，避免跨行误判。</p>
 * @param linePrefix 光标所在行、光标之前的文本
 */
export function matchTemplateExpression(linePrefix: string): TemplateExpressionContext | null {
  const openInterpolation = linePrefix.lastIndexOf("{{");
  const closeInterpolation = linePrefix.lastIndexOf("}}");
  if (openInterpolation > closeInterpolation) {
    const content = linePrefix.slice(openInterpolation + 2);
    // 空插值由语言服务提供候选（含自动导入），兜底让位
    if (!content.trim()) return null;
    return buildContext(openInterpolation + 2, content, false);
  }

  EXPRESSION_ATTR_RE.lastIndex = 0;
  let last: RegExpExecArray | null = null;
  let match: RegExpExecArray | null;
  while ((match = EXPRESSION_ATTR_RE.exec(linePrefix))) last = match;
  if (!last) return null;

  const contentStart = last.index + last[0].length;
  const content = linePrefix.slice(contentStart);
  // 引号已闭合，光标不在属性值内
  if (content.includes(last[2])) return null;
  if (VUE_OWNED_ATTRS.has(normalizeAttrName(last[1]))) return null;

  const attr = last[1].toLowerCase();
  return buildContext(contentStart, content, attr.startsWith("v-on") || attr.startsWith("@"));
}

/**
 * 组装候选：script 顶层声明在前，事件对象与模板全局在后，按前缀过滤并去重
 * @param scriptNames script 顶层声明名
 * @param context 补全上下文
 */
export function buildTemplateExpressionCandidates(
  scriptNames: string[],
  context: Pick<TemplateExpressionContext, "prefix" | "isEvent">
): TemplateCandidate[] {
  const prefix = context.prefix.toLowerCase();
  const result: TemplateCandidate[] = [];
  const seen = new Set<string>();
  const push = (label: string, detail: string) => {
    if (!label || seen.has(label)) return;
    if (prefix && !label.toLowerCase().startsWith(prefix)) return;
    seen.add(label);
    result.push({ label, detail });
  };
  for (const name of scriptNames) push(name, "script 声明");
  if (context.isEvent) push("$event", "事件对象");
  for (const name of TEMPLATE_GLOBALS) push(name, "Vue 模板全局");
  return result;
}

/**
 * 注册模板表达式兜底补全（全局一次）
 * <p>只接管 template 块内、语言服务无候选的表达式位置；已就绪的 Volar 结果不受影响。</p>
 * @param monacoApi Monaco 命名空间
 * @param languageIds 需要接管的语言 id
 */
export function registerTemplateExpressionCompletion(
  monacoApi: typeof monaco,
  languageIds: string[]
): monaco.IDisposable {
  const indexCache = new WeakMap<monaco.editor.ITextModel, { version: number; index: SfcSymbolIndex }>();
  const indexOf = (model: monaco.editor.ITextModel): SfcSymbolIndex => {
    const cached = indexCache.get(model);
    if (cached && cached.version === model.getVersionId()) return cached.index;
    const index = buildSfcSymbolIndex(model.getValue());
    indexCache.set(model, { version: model.getVersionId(), index });
    return index;
  };

  return monacoApi.languages.registerCompletionItemProvider(
    languageIds.map(language => ({ language, scheme: "file" })),
    {
      // 引号与插值开头会触发 Monaco 的字符串内抑制 quickSuggestions，这里手动补触发
      triggerCharacters: ['"', "'", "{"],
      provideCompletionItems(model, position) {
        const offset = model.getOffsetAt(position);
        const index = indexOf(model);
        const inTemplate = index.blocks.some(
          block => block.kind === "template" && offset >= block.start && offset <= block.end
        );
        if (!inTemplate) return null;

        const linePrefix = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
        const context = matchTemplateExpression(linePrefix);
        if (!context) return null;

        const candidates = buildTemplateExpressionCandidates([...index.script.keys()], context);
        if (!candidates.length) return null;

        const range = {
          startLineNumber: position.lineNumber,
          startColumn: context.prefixStart + 1,
          endLineNumber: position.lineNumber,
          endColumn: position.column
        };
        return {
          suggestions: candidates.map((item, order) => ({
            label: item.label,
            kind: item.label.startsWith("$")
              ? monacoApi.languages.CompletionItemKind.Property
              : monacoApi.languages.CompletionItemKind.Variable,
            detail: item.detail,
            insertText: item.label,
            sortText: `${item.detail === "script 声明" ? "0" : "1"}${String(order).padStart(3, "0")}`,
            range
          }))
        };
      }
    }
  );
}
