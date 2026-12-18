/**
 * SQL 悬停提示：光标停在函数名上时展示签名与用法说明。
 * <p>只覆盖内置函数签名表；表里没有的词不给提示，避免对列名/别名给出错误说明。</p>
 */

import { findSqlFunction, sqlFunctionHover } from "./functions";
import type { SqlHover, SqlTextModel, SqlTextPosition } from "./types";

/**
 * 计算光标处的悬停提示。
 *
 * @param model 编辑器模型
 * @param position 光标位置
 * @returns 悬停内容；不在函数名上返回 null
 */
export const provideSqlHover = (model: SqlTextModel, position: SqlTextPosition): SqlHover | null => {
  const word = model.getWordUntilPosition(position);
  if (!word?.word) {
    return null;
  }
  const def = findSqlFunction(word.word);
  if (!def) {
    return null;
  }
  return {
    contents: [{ value: sqlFunctionHover(def) }],
    range: {
      startLineNumber: position.lineNumber,
      startColumn: word.startColumn,
      endLineNumber: position.lineNumber,
      endColumn: word.endColumn
    }
  };
};
