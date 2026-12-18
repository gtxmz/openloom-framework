import type { DictShape } from "../types";

/** 判断字典形态是否符合组件要求（未指定要求时一律匹配） */
export function dictShapeMatches(shape: DictShape | undefined, isTree: boolean | undefined): boolean {
  return !shape || (shape === "tree") === (isTree === true);
}
