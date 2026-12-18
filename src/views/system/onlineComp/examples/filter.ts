/**
 * 在线组件示例筛选
 *
 * <p>示例仅保留手写场景示例，按名称、编码与说明做关键字匹配。</p>
 */
import type { OnlineCompExampleMeta } from "./types";

/**
 * 关键字匹配
 * <p>口径与小写包含一致，命中名称、编码与说明。</p>
 * @param item 示例元信息
 * @param keyword 关键字（空串表示不过滤）
 * @returns 是否命中
 */
export function matchExample(item: OnlineCompExampleMeta, keyword: string): boolean {
  const text = keyword.trim().toLowerCase();
  if (!text) return true;
  return [item.name, item.code, item.description].join("\n").toLowerCase().includes(text);
}

/**
 * 按关键字筛选示例
 * @param items 示例元信息全集
 * @param keyword 关键字（空串表示不过滤）
 * @returns 命中的示例（保持原顺序）
 */
export function filterExamples(items: OnlineCompExampleMeta[], keyword = ""): OnlineCompExampleMeta[] {
  return items.filter(item => matchExample(item, keyword));
}
