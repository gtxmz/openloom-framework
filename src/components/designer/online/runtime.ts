/**
 * 在线组件运行时
 * 产物在保存时已编译完成，运行时仅做一次性求值并缓存，不加载 compiler-sfc。
 */

import * as Vue from "vue";
import type { Component } from "vue";
import { onlineComponentSdk, onlinePerm } from "./sdk";
import type { OnlineArtifact } from "./types";

/**
 * 编译产物中的 `@open-loom.com/sdk` 模块命名空间
 * <p>编译器把 `import { onlineComponentSdk as sdk } from "@open-loom.com/sdk"` 改写成
 * `const { onlineComponentSdk: sdk } = __SDK__`，因此这里必须传命名空间对象而非 SDK 实例本身。</p>
 */
export const ONLINE_SDK_NAMESPACE = { onlineComponentSdk, onlinePerm };

/** 求值结果缓存：key = code:platform:version */
const componentCache = new Map<string, Component>();

/** 已注入的样式节点：key = scopeId */
const styleNodes = new Map<string, HTMLStyleElement>();

/** 产物求值失败 */
export class OnlineEvaluateError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = "OnlineEvaluateError";
    if (cause !== undefined) {
      (this as any).cause = cause;
    }
  }
}

/** 注入（或更新）产物 scoped CSS，同一 scopeId 只保留一个 style 节点 */
function injectArtifactStyle(scopeId: string, css: string): void {
  if (typeof document === "undefined" || !css) return;
  const existing = styleNodes.get(scopeId);
  if (existing) {
    if (existing.textContent !== css) existing.textContent = css;
    return;
  }
  const el = document.createElement("style");
  el.setAttribute("data-online-scope", scopeId);
  el.textContent = css;
  document.head.appendChild(el);
  styleNodes.set(scopeId, el);
}

/**
 * 求值编译产物为 Vue 组件对象
 *
 * @param cacheKey 缓存键（code:platform:version）
 * @param artifact 编译产物
 * @returns Vue 组件对象
 */
export function evaluateArtifact(cacheKey: string, artifact: OnlineArtifact): Component {
  const cached = componentCache.get(cacheKey);
  if (cached) return cached;

  const body = [
    artifact.script,
    artifact.render,
    "if (typeof render === 'function') __online_comp__.render = render;",
    `__online_comp__.__scopeId = ${JSON.stringify(artifact.scopeId)};`,
    "return __online_comp__;"
  ].join("\n");

  let factory: Function;
  try {
    factory = new Function("__VUE__", "__SDK__", body);
  } catch (e: any) {
    throw new OnlineEvaluateError(`在线组件产物语法错误：${e?.message ?? e}`, e);
  }

  let component: Component;
  try {
    component = factory(Vue, ONLINE_SDK_NAMESPACE);
  } catch (e: any) {
    throw new OnlineEvaluateError(`在线组件产物执行失败：${e?.message ?? e}`, e);
  }

  componentCache.set(cacheKey, component);
  injectArtifactStyle(artifact.scopeId, artifact.style);
  return component;
}

/** 清空运行时缓存（发布升级后强制重新加载时使用） */
export function clearOnlineRuntimeCache(): void {
  componentCache.clear();
}
