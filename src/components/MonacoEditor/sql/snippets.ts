/**
 * SQL 缩写片段：用三字母左右的前缀展开整段骨架，减少重复书写。
 * <p>片段插值遵循 monaco snippet 语法（${1:占位符}），由编辑器按 InsertAsSnippet 规则插入；
 * 内核只负责给出片段与标签，不做任何文本替换。</p>
 */

/** 片段投放站点 */
export type SqlSnippetScope =
  /** 语句起始与子句之间：整段语句骨架 */
  | "statement"
  /** 表达式内部：表达式级结构 */
  | "expression";

/** 缩写片段定义 */
export interface SqlSnippet {
  /** 触发词（同时作为候选标签，前缀过滤按它匹配） */
  label: string;
  /** 投放站点 */
  scope: SqlSnippetScope;
  /** 展开内容（monaco snippet 语法） */
  insertText: string;
  /** 说明（展示在候选右侧） */
  detail: string;
}

/** 全部片段（顺序即同组候选的展示顺序） */
export const SQL_SNIPPETS: SqlSnippet[] = [
  {
    label: "sel",
    scope: "statement",
    insertText: "SELECT ${1:*}\nFROM ${2:table_name}\nWHERE ${3:1 = 1}",
    detail: "SELECT ... FROM ... WHERE ..."
  },
  {
    label: "lj",
    scope: "statement",
    insertText: "LEFT JOIN ${1:table_name} ${2:t2} ON ${3:t1.id} = ${4:t2.id}",
    detail: "LEFT JOIN ... ON ..."
  },
  {
    label: "ij",
    scope: "statement",
    insertText: "INNER JOIN ${1:table_name} ${2:t2} ON ${3:t1.id} = ${4:t2.id}",
    detail: "INNER JOIN ... ON ..."
  },
  {
    label: "wi",
    scope: "statement",
    insertText: "WHERE ${1:condition}",
    detail: "WHERE 条件"
  },
  {
    label: "gb",
    scope: "statement",
    insertText: "GROUP BY ${1:column_name}",
    detail: "GROUP BY 分组"
  },
  {
    label: "ob",
    scope: "statement",
    insertText: "ORDER BY ${1:column_name} ${2:ASC}",
    detail: "ORDER BY 排序"
  },
  {
    label: "ins",
    scope: "statement",
    insertText: "INSERT INTO ${1:table_name} (${2:column_name}) VALUES (${3:value})",
    detail: "INSERT INTO ... VALUES ..."
  },
  {
    label: "upd",
    scope: "statement",
    insertText: "UPDATE ${1:table_name} SET ${2:column_name} = ${3:value} WHERE ${4:1 = 1}",
    detail: "UPDATE ... SET ... WHERE ..."
  },
  {
    label: "del",
    scope: "statement",
    insertText: "DELETE FROM ${1:table_name} WHERE ${2:1 = 1}",
    detail: "DELETE FROM ... WHERE ..."
  },
  {
    label: "cw",
    scope: "expression",
    insertText: "CASE\n  WHEN ${1:condition} THEN ${2:result}\n  ELSE ${3:result}\nEND",
    detail: "CASE WHEN ... THEN ... END"
  },
  {
    label: "iin",
    scope: "expression",
    insertText: "IN (${1:value_list})",
    detail: "IN (值列表)"
  }
];

/**
 * 按站点取片段。
 *
 * @param scope 站点
 * @returns 该站点的片段列表
 */
export const sqlSnippets = (scope: SqlSnippetScope): SqlSnippet[] =>
  SQL_SNIPPETS.filter(snippet => snippet.scope === scope);
