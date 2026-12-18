/**
 * 移动端对话框尺寸归一化。
 *
 * 面板输入纯数字（如 100）按百分比处理；空值回退默认；带单位（%、px、vh 等）原样保留。
 * 单独成模块便于单测：MobileDialogRenderer 依赖拖拽库，测试环境不便直接挂载。
 */
export function normalizeDialogSize(value: unknown, fallback = "100%"): string {
  const raw = String(value ?? "").trim();
  if (!raw) return fallback;
  if (/^\d+(\.\d+)?$/.test(raw)) return `${raw}%`;
  return raw;
}