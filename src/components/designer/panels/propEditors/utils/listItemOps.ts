/**
 * column-config 列表项操作纯函数（自 AttributePanel.vue 的 removeColumnItem / updateColumnItem / moveColumnItem 抽取）
 *
 * 原实现内部通过 onPropChange(propName, list) 写回，此处只返回新数组、不回写；
 * 调用方拿到返回值后自行写回（如 emit "update:modelValue" 或 onSiblingChange）。
 */

/** 更新列表项（不可变更新，返回新数组）：patch 合并进 list[index] */
export function updateColumnItem(list: any[], index: number, patch: Record<string, any>): any[] {
  const idx = Number(index);
  // 列宽只允许输入数字（保留原实现 width 字段的数字过滤逻辑）
  const normalized = { ...patch };
  if ("width" in normalized) {
    normalized.width = String(normalized.width ?? "").replace(/\D/g, "");
  }
  return list.map((col: any, i: number) => (i === idx ? { ...col, ...normalized } : col));
}

/** 上移/下移列表项（offset: -1 上移 / +1 下移），越界时原样返回 */
export function moveColumnItem(list: any[], index: number, offset: number): any[] {
  const idx = Number(index);
  const targetIndex = idx + offset;
  if (targetIndex < 0 || targetIndex >= list.length) return list;
  const next = [...list];
  [next[idx], next[targetIndex]] = [next[targetIndex], next[idx]];
  return next;
}

/** 删除列表项，越界时原样返回 */
export function removeColumnItem(list: any[], index: number): any[] {
  const idx = Number(index);
  // 越界时原样返回（原实现 splice 越界为 no-op，不产生变更）
  if (idx < 0 || idx >= list.length) return list;
  const next = [...list];
  next.splice(idx, 1);
  return next;
}
