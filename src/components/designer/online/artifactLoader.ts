/**
 * 在线组件产物加载
 * 按 code + 平台 + 产物来源（已发布/草稿）加载，同 key 并发请求去重，求值结果由 runtime 缓存。
 * 已发布产物供正式页面使用；草稿产物供设计器预览与编辑页预览使用。
 */

import type { Component } from "vue";
import { onlineCompApi } from "@/api/modules/system/onlineComp";
import { getOnlineComponentCode } from "./constants";
import { evaluateArtifact } from "./runtime";
import type { OnlineArtifact } from "./types";

/** 产物来源：published=已发布（正式页面），draft=最新草稿（设计器/编辑页预览） */
export type OnlineArtifactSource = "published" | "draft";

/** 已解析组件缓存：code:platform:source */
const resolvedCache = new Map<string, Component>();

/** 进行中的加载：code:platform:source */
const inflight = new Map<string, Promise<Component>>();

/** 本地产物覆盖（编辑页刚编译还未保存/保存后立即预览）：code:platform */
const localOverrides = new Map<string, OnlineArtifact>();

/** 本地覆盖的序号：每次登记递增，保证重新编译后求值出新组件对象而不是命中旧缓存 */
const localSeq = new Map<string, number>();

function overrideKey(code: string, platform: "pc" | "mobile"): string {
  return `${code}:${platform}`;
}

/**
 * 登记本地草稿产物（编辑页编译成功后调用）
 * 草稿预览优先使用本地产物，避免保存前无法预览或读到旧草稿
 */
export function setOnlineDraftArtifact(code: string, platform: "pc" | "mobile", artifact: OnlineArtifact): void {
  const key = overrideKey(code, platform);
  localOverrides.set(key, artifact);
  localSeq.set(key, (localSeq.get(key) ?? 0) + 1);
  resolvedCache.delete(`${key}:draft`);
}

/** 清除本地草稿产物覆盖 */
export function clearOnlineDraftArtifact(code?: string, platform?: "pc" | "mobile"): void {
  if (!code) {
    localOverrides.clear();
    localSeq.clear();
    resolvedCache.clear();
    return;
  }
  const platforms: Array<"pc" | "mobile"> = platform ? [platform] : ["pc", "mobile"];
  for (const item of platforms) {
    localOverrides.delete(overrideKey(code, item));
    localSeq.delete(overrideKey(code, item));
    resolvedCache.delete(`${overrideKey(code, item)}:draft`);
  }
}

/** 从在线组件 type 解析组件对象 */
export async function resolveOnlineComponent(
  type: string,
  platform: "pc" | "mobile",
  source: OnlineArtifactSource = "published"
): Promise<Component> {
  const code = getOnlineComponentCode(type);
  const baseKey = overrideKey(code, platform);
  const key = `${baseKey}:${source}`;
  const cached = resolvedCache.get(key);
  if (cached) return cached;

  if (source === "draft") {
    const local = localOverrides.get(baseKey);
    if (local) {
      const component = evaluateArtifact(`${key}:local:${localSeq.get(baseKey) ?? 0}`, local);
      resolvedCache.set(key, component);
      return component;
    }
  }

  const pending = inflight.get(key);
  if (pending) return pending;

  const task = (async () => {
    const result =
      source === "draft"
        ? await onlineCompApi().getDraftArtifact({ code, platform })
        : await onlineCompApi().getArtifact({ code, platform });
    const payload = result?.data;
    if (!payload?.artifact) {
      throw new Error(`在线组件「${code}」未提供 ${platform} 端产物`);
    }
    const artifact = JSON.parse(payload.artifact) as OnlineArtifact;
    const component = evaluateArtifact(`${key}:${payload.version ?? 0}`, artifact);
    resolvedCache.set(key, component);
    return component;
  })();

  inflight.set(key, task);
  try {
    return await task;
  } finally {
    inflight.delete(key);
  }
}

/** 直接求值一份产物（不经过接口） */
export function resolveArtifactDirect(code: string, artifact: OnlineArtifact, version: number | string = "draft"): Component {
  return evaluateArtifact(`${code}:${version}`, artifact);
}

/** 清空加载缓存（重新发布后强制拉取） */
export function clearOnlineArtifactCache(): void {
  resolvedCache.clear();
}
