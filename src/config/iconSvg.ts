/**
 * 自定义 SVG 图标：把框架包与业务仓 `src/assets/svgs` 下的 SVG 文件注册进 iconify 运行时。
 *
 * 框架包以 lib 模式构建，资源会被内联且不对外暴露，业务无法直接 import 包内 svg；
 * 因此框架自有 SVG 走本文件的相对 glob，业务 SVG 由 createOpenloomApp({ svgIcons }) 注入。
 * 合并规则：框架 → 业务，同名（按归一化后的相对路径）业务覆盖框架。
 * 注册后的名称形如 `svg:<相对路径去 .svg>`，含冒号，现有 `includes(":")` 判别天然走 iconify 渲染通道。
 */
import { addIcon } from "@iconify/vue/dist/offline";

/** glob 产物：键为 glob 键（含路径前缀），值为 SVG 原文 */
export type SvgRawMap = Record<string, string>;

/** 解析后的 iconify 图标数据（不含 `svg:` 前缀） */
export interface ParsedSvgIcon {
  /** `<svg>` 内部内容（iconify 要求不含外层 svg 标签） */
  body: string;
  /** 渲染宽度 */
  width: number;
  /** 渲染高度 */
  height: number;
}

/** 框架内置 SVG（目录为空时 glob 返回空对象） */
const frameworkSvgModules = import.meta.glob("../assets/svgs/**/*.svg", {
  query: "?raw",
  import: "default",
  eager: true
}) as SvgRawMap;

const SVG_TAG_REG = /<svg\b([^>]*)>([\s\S]*)<\/svg>/i;
const VIEW_BOX_REG = /viewBox\s*=\s*["']([^"']+)["']/i;
const WIDTH_ATTR_REG = /\bwidth\s*=\s*["']([^"']+)["']/i;
const HEIGHT_ATTR_REG = /\bheight\s*=\s*["']([^"']+)["']/i;

/** 已注册的自定义图标名（含 `svg:` 前缀），供图标选择器列出 */
const registeredSvgNames: string[] = [];

/** 把尺寸字符串（如 "24"、"24px"）转为正数，非法返回 undefined */
function toSize(value?: string): number | undefined {
  if (!value) return undefined;
  const size = Number.parseFloat(value.trim().replace(/px$/i, ""));
  return Number.isFinite(size) && size > 0 ? size : undefined;
}

/**
 * 归一化 SVG 键：截取 `/assets/svgs/` 之后的部分、去掉 `.svg` 后缀、统一为 `/`
 * 使框架相对键（../assets/svgs/a.svg）与业务别名键（/src/assets/svgs/a.svg）可对齐。
 */
export function normalizeSvgKey(globKey: string): string {
  const normalized = globKey.replace(/\\/g, "/");
  const marker = "/assets/svgs/";
  const index = normalized.indexOf(marker);
  const tail = index >= 0 ? normalized.slice(index + marker.length) : normalized;
  return tail.replace(/\.svg$/i, "");
}

/**
 * 解析 SVG 原文为 iconify 数据。
 * 尺寸优先级：viewBox 第三/四位 → 根 width/height（去 px）→ 24；宽高缺一按另一方补齐。
 * 保留内部 fill/stroke，不做主题色替换（需要跟随主题的 SVG 请在文件内使用 currentColor）。
 */
export function parseSvgIcon(raw: string): ParsedSvgIcon | null {
  const match = SVG_TAG_REG.exec(raw);
  if (!match) return null;
  const attrs = match[1];
  const body = match[2].trim();
  if (!body) return null;

  let width: number | undefined;
  let height: number | undefined;
  const viewBox = VIEW_BOX_REG.exec(attrs)?.[1]?.trim().split(/[\s,]+/);
  if (viewBox && viewBox.length === 4) {
    width = toSize(viewBox[2]);
    height = toSize(viewBox[3]);
  }
  width ??= toSize(WIDTH_ATTR_REG.exec(attrs)?.[1]);
  height ??= toSize(HEIGHT_ATTR_REG.exec(attrs)?.[1]);

  const finalWidth = width ?? 24;
  return { body, width: finalWidth, height: height ?? finalWidth };
}

/**
 * 注册自定义 SVG 图标（框架内置 + 业务注入，同名业务覆盖框架）
 * 需在 iconify 基础库 loadIcons 之后、应用挂载之前调用。
 */
export function registerSvgIcons(businessModules?: SvgRawMap): void {
  const merged = new Map<string, string>();
  const collect = (modules?: SvgRawMap) => {
    for (const [globKey, raw] of Object.entries(modules ?? {})) {
      merged.set(normalizeSvgKey(globKey), raw);
    }
  };
  collect(frameworkSvgModules);
  collect(businessModules);

  registeredSvgNames.length = 0;
  for (const [key, raw] of merged) {
    const parsed = parseSvgIcon(raw);
    if (!parsed) {
      console.warn(`[iconSvg] SVG 解析失败，已跳过：${key}`);
      continue;
    }
    const name = `svg:${key}`;
    addIcon(name, { body: parsed.body, width: parsed.width, height: parsed.height });
    registeredSvgNames.push(name);
  }
}

/** 获取已注册的自定义图标名（含 `svg:` 前缀） */
export function getSvgIconNames(): string[] {
  return registeredSvgNames.slice();
}
