/**
 * SQL 模板参数（`{{ ... }}`）提示内核：动态接口与数据处理流共用。
 *
 * <p>不依赖 monaco 类型：只要求调用方传入"能取行文本与光标词范围"的最小模型，
 * 返回的候选项由适配层翻译成编辑器自己的补全项（如 monaco CompletionItem）。</p>
 */

/** 候选类型（property=对象成员；variable=独立变量） */
export type TemplateParamKind = "property" | "variable";

/** 模板参数根变量 */
export interface TemplateParamRoot {
  /** 根变量名（如 query / jsonBody / header / compId） */
  root: string;
  /** 成员占位名（点号后提示语，缺省 name） */
  placeholder?: string;
  /** 候选说明 */
  detail?: string;
  /** 用法示例（写入 documentation） */
  example?: string;
  /** 候选类型，缺省 property */
  kind?: TemplateParamKind;
}

/** 根变量下的成员候选 */
export interface TemplateParamMember {
  /** 成员名 */
  name: string;
  /** 候选说明 */
  detail?: string;
}

/** 提示来源：根变量清单 + 可选的成员解析器 */
export interface TemplateParamSource {
  /** 根变量候选 */
  roots: TemplateParamRoot[];
  /** 成员候选解析器（未提供或不返回时，按根变量的 placeholder 给单个占位候选） */
  members?: (root: string) => TemplateParamMember[] | undefined;
}

/** 编辑器能提供的最小文本模型 */
export interface TemplateParamTextModel {
  /** 取某行文本（1 起） */
  getLineContent(lineNumber: number): string;
  /** 取光标处单词范围（列号 1 起，endColumn 为开区间） */
  getWordUntilPosition(position: { lineNumber: number; column: number }): { startColumn: number; endColumn: number };
}

/** 光标位置（行/列均 1 起） */
export interface TemplateParamPosition {
  lineNumber: number;
  column: number;
}

/** 候选项（适配层负责补全项类型映射与 snippet 规则） */
export interface TemplateParamSuggestion {
  /** 显示文本 */
  label: string;
  /** 候选类型 */
  kind: TemplateParamKind;
  /** 插入文本（可能含 `${1:xxx}` 片段占位） */
  insertText: string;
  /** 候选说明 */
  detail?: string;
  /** 详细文档 */
  documentation?: string;
  /** 排序文本 */
  sortText: string;
}

/** 提示结果：替换范围 + 候选清单 */
export interface TemplateParamResult {
  range: { startLineNumber: number; startColumn: number; endLineNumber: number; endColumn: number };
  suggestions: TemplateParamSuggestion[];
}

/**
 * 把 `{{ ... }}` 模板参数替换为等长的 NULL 占位，供语法诊断使用。
 * <p>SQL 允许内嵌参数占位符，直接解析会把 {{ }} 误判为语法错误；
 * 等长替换保证诊断行列与原文一致。</p>
 *
 * @param sql 原文
 * @returns 替换后的文本
 */
export const maskTemplateParams = (sql: string): string =>
  sql.replace(/\{\{[\s\S]*?\}\}/g, match => "NULL".padEnd(match.length, " "));

/**
 * 光标位于未闭合的 `{{ }}` 内时给出模板参数候选。
 *
 * @param model 编辑器文本模型
 * @param position 光标位置
 * @param source 提示来源
 * @returns 提示结果；不在模板参数内返回 null
 */
export const provideTemplateParams = (
  model: TemplateParamTextModel,
  position: TemplateParamPosition,
  source: TemplateParamSource
): TemplateParamResult | null => {
  const word = model.getWordUntilPosition(position);
  const range = {
    startLineNumber: position.lineNumber,
    startColumn: word.startColumn,
    endLineNumber: position.lineNumber,
    endColumn: word.endColumn
  };
  const linePrefix = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
  const openIndex = linePrefix.lastIndexOf("{{");
  const closedIndex = linePrefix.lastIndexOf("}}");
  if (openIndex < 0 || openIndex <= closedIndex) {
    return null;
  }

  const roots = source.roots ?? [];
  const rootByName = new Map(roots.map(item => [item.root, item]));
  const suggestions: TemplateParamSuggestion[] = [];
  const seen = new Set<string>();
  const pushOnce = (item: TemplateParamSuggestion) => {
    if (seen.has(item.label)) {
      return;
    }
    seen.add(item.label);
    suggestions.push(item);
  };

  const inside = linePrefix.slice(openIndex + 2).trimStart();
  const dotted = /^([A-Za-z_$][\w$]*)\.\w*$/.exec(inside);
  if (dotted) {
    const owner = rootByName.get(dotted[1]);
    const members = source.members?.(dotted[1]);
    if (members?.length) {
      members.forEach((member, index) =>
        pushOnce({
          label: member.name,
          kind: "property",
          insertText: `${member.name} }}`,
          detail: member.detail ?? `${dotted[1]} 成员`,
          documentation: `填入后形如 \`{{ ${dotted[1]}.${member.name} }}\`；执行时以参数绑定注入（不拼接到 SQL 文本）`,
          sortText: String(index).padStart(3, "0")
        })
      );
      return { range, suggestions };
    }
    const placeholder = owner?.placeholder ?? "name";
    suggestions.push({
      label: placeholder,
      kind: "property",
      insertText: `\${1:${placeholder}} }}`,
      detail: `${dotted[1]} 参数名`,
      documentation: `填写实际键名，如 \`{{ ${dotted[1]}.${placeholder} }}\`；执行时以参数绑定注入（不拼接到 SQL 文本）`,
      sortText: "000"
    });
    return { range, suggestions };
  }

  // `{{` 后没有空白时补一个空格，保证插入结果为 `{{ query.name }}` 的规范写法
  const leadingSpace = /\s$/.test(linePrefix) ? "" : " ";
  roots.forEach((item, index) => {
    const kind = item.kind ?? (item.placeholder ? "property" : "variable");
    const label = item.placeholder ? `${item.root}.${item.placeholder}` : item.root;
    pushOnce({
      label,
      kind,
      insertText: item.placeholder
        ? `${leadingSpace}${item.root}.\${1:${item.placeholder}} }}`
        : `${leadingSpace}${item.root} }}`,
      detail: item.detail,
      documentation: item.example
        ? `用法 \`${item.example}\`；执行时以参数绑定注入（不拼接到 SQL 文本）`
        : "执行时以参数绑定注入（不拼接到 SQL 文本）",
      sortText: String(index).padStart(3, "0")
    });
  });
  return { range, suggestions };
};
