/**
 * 接口执行器
 * 负责解析模板变量并执行用户定义的 API 接口
 */

import type { ApiDefinition } from "../types";
import type { ComponentAPI } from "./useComponentAPI";
import { activateExecution, deactivateExecution } from "./useComponentAPI";
import type RequestHttp from "@/api";

/** AsyncFunction 构造器，用于创建支持 await 的异步用户函数 */
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

// ============ 接口缓存 ============

/** 默认全局缓存时长（秒） */
const DEFAULT_GLOBAL_CACHE_SECONDS = 2;

/** 缓存条目 */
interface CacheEntry {
  data: any;
  expiresAt: number;
}

/** 缓存存储（key -> 缓存条目） */
const apiCacheMap = new Map<string, CacheEntry>();

/** 安全序列化对象为字符串（处理循环引用） */
function safeStringify(obj: any): string {
  try {
    return JSON.stringify(obj);
  } catch {
    return "";
  }
}

/** 生成配置类型接口的缓存键（基于解析后的 URL + 方法 + 请求体） */
function buildConfigCacheKey(apiDef: ApiDefinition, api: ComponentAPI, params?: Record<string, any>): string {
  const method = apiDef.method || "get";
  const url = resolveTemplateVars(apiDef.url || "", api);
  let bodyKey = "";
  if (method === "post" || method === "put") {
    if (apiDef.paramsAsBody) {
      bodyKey = safeStringify(params);
    } else {
      const contentType = apiDef.contentType || "json";
      if (contentType === "json" || contentType === "xml") {
        bodyKey = resolveTemplateVars(apiDef.body || "", api);
      } else {
        const kvParams: Record<string, string> = {};
        for (const item of apiDef.formData || []) {
          if (item.key) kvParams[item.key] = resolveTemplateVars(item.value, api);
        }
        bodyKey = safeStringify(kvParams);
      }
    }
  }
  return `config:${apiDef.id}:${method}:${url}:${bodyKey}`;
}

/** 生成代码类型接口的缓存键（基于 API ID + formData + params） */
function buildCodeCacheKey(apiDef: ApiDefinition, formData: Record<string, any>, params?: Record<string, any>): string {
  return `code:${apiDef.id}:${safeStringify(formData)}:${safeStringify(params)}`;
}

/** 尝试从缓存中获取数据 */
function getCacheEntry(key: string): CacheEntry | null {
  const entry = apiCacheMap.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    apiCacheMap.delete(key);
    return null;
  }
  return entry;
}

/** 写入缓存 */
function setCacheEntry(key: string, data: any, durationSeconds: number): void {
  // 清理过期条目（懒清理，最多清理 20 条）
  if (apiCacheMap.size > 50) {
    const now = Date.now();
    let cleaned = 0;
    for (const [k, v] of apiCacheMap) {
      if (now > v.expiresAt) {
        apiCacheMap.delete(k);
        if (++cleaned >= 20) break;
      }
    }
  }
  apiCacheMap.set(key, { data, expiresAt: Date.now() + durationSeconds * 1000 });
}

/** 清空全部接口缓存 */
export function clearApiCache(): void {
  apiCacheMap.clear();
}

/** 获取当前缓存条目数（供调试/UI 展示） */
export function getApiCacheSize(): number {
  return apiCacheMap.size;
}

/**
 * 解析模板变量
 * 支持 ${组件ID} 和 ${组件ID.属性名} 两种格式
 * - ${组件ID}  → api.getValue(组件ID)
 * - ${组件ID.属性名} → api.getProp(组件ID, 属性名)
 *
 * @param template 包含模板变量的字符串
 * @param api 组件操作 API 实例
 * @returns 解析后的字符串
 */
export function resolveTemplateVars(template: string, api: ComponentAPI): string {
  return template.replace(/\$\{([^}]+)}/g, (_match, expr: string) => {
    const trimmed = expr.trim();
    const dotIndex = trimmed.indexOf(".");
    if (dotIndex === -1) {
      // ${组件ID} → api.getValue(组件ID)
      try {
        const val = api.getValue(trimmed);
        return val !== null ? String(val) : "";
      } catch {
        return "";
      }
    } else {
      // ${组件ID.属性名} → api.getProp(组件ID, 属性名)
      const compId = trimmed.slice(0, dotIndex);
      const propName = trimmed.slice(dotIndex + 1);
      try {
        const val = api.getProp(compId, propName);
        return val !== null ? String(val) : "";
      } catch {
        return "";
      }
    }
  });
}

/**
 * 执行配置类型接口
 * @param apiDef 接口定义
 * @param api 组件操作 API
 * @param http HTTP 请求实例
 * @param params 调用方传入的额外参数，当 paramsAsBody=true 时作为请求体
 * @returns 请求结果
 */
export async function executeConfigApi(
  apiDef: ApiDefinition,
  api: ComponentAPI,
  http: typeof RequestHttp,
  params?: Record<string, any>
): Promise<any> {
  const method = apiDef.method || "get";
  const url = resolveTemplateVars(apiDef.url || "", api);

  if (method === "get" || method === "delete") {
    return http[method](url);
  }

  // POST / PUT - 需要请求体
  let data: any;

  // paramsAsBody 模式：调用方的 params 直接作为请求体
  if (apiDef.paramsAsBody) {
    data = params || {};
  } else {
    const contentType = apiDef.contentType || "json";
    if (contentType === "json" || contentType === "xml") {
      const bodyStr = resolveTemplateVars(apiDef.body || "", api);
      if (contentType === "json") {
        try {
          data = JSON.parse(bodyStr);
        } catch {
          data = bodyStr;
        }
      } else {
        data = bodyStr;
      }
    } else {
      const formData = apiDef.formData || [];
      const kvParams: Record<string, string> = {};
      for (const item of formData) {
        if (item.key) {
          kvParams[item.key] = resolveTemplateVars(item.value, api);
        }
      }
      data = kvParams;
    }
  }
  return http[method](url, data, apiDef.paramsAsBody ? {} : params);
}

/**
 * 执行代码类型接口
 * @param apiDef 接口定义
 * @param formData 表单数据
 * @param api 组件操作 API
 * @param http HTTP 请求实例
 * @param params 额外参数（如 ProTable 分页/搜索参数）
 * @returns 函数返回值
 */
export async function executeCodeApi(
  apiDef: ApiDefinition,
  formData: Record<string, any>,
  api: ComponentAPI,
  http: typeof RequestHttp,
  params?: Record<string, any>
): Promise<any> {
  if (!apiDef.code) return undefined;
  const contextParamNames = ["formData", "api", "http", "params"];
  const contextParamValues = [formData, api, http, params || {}];
  const fn = new AsyncFunction(...contextParamNames, apiDef.code);
  const token = activateExecution();
  try {
    return await fn(...contextParamValues);
  } finally {
    deactivateExecution(token);
  }
}

/**
 * 执行接口（统一入口，内置缓存支持）
 * @param apiDef 接口定义
 * @param context 执行上下文
 * @returns 接口执行结果
 */
export async function executeApi(
  apiDef: ApiDefinition,
  context: {
    formData: Record<string, any>;
    api: ComponentAPI;
    http: typeof RequestHttp;
    /** 全局缓存时长（秒），来自 pageSchema.globalApiCacheDuration */
    globalApiCacheDuration?: number;
    /** 额外参数（如 ProTable 的分页/搜索参数），传递给代码类型接口 */
    params?: Record<string, any>;
  }
): Promise<any> {
  // 确定缓存时长：接口配置优先，全局配置其次，默认 DEFAULT_GLOBAL_CACHE_SECONDS
  let cacheDuration: number;
  if (apiDef.cacheDuration !== undefined && apiDef.cacheDuration !== null) {
    cacheDuration = apiDef.cacheDuration;
  } else if (context.globalApiCacheDuration !== undefined && context.globalApiCacheDuration !== null) {
    cacheDuration = context.globalApiCacheDuration;
  } else {
    cacheDuration = DEFAULT_GLOBAL_CACHE_SECONDS;
  }

  // 缓存时长为 0 表示禁用缓存
  const cacheEnabled = cacheDuration > 0;
  let cacheKey = "";

  if (cacheEnabled) {
    // 生成缓存键
    if (apiDef.type === "config") {
      cacheKey = buildConfigCacheKey(apiDef, context.api, context.params);
    } else {
      cacheKey = buildCodeCacheKey(apiDef, context.formData, context.params);
    }
    // 尝试命中缓存
    const cached = getCacheEntry(cacheKey);
    if (cached) {
      return cached.data;
    }
  }

  // 执行接口
  let result: any;
  if (apiDef.type === "config") {
    result = await executeConfigApi(apiDef, context.api, context.http, context.params);
  } else {
    result = await executeCodeApi(apiDef, context.formData, context.api, context.http, context.params);
  }

  // 写入缓存
  if (cacheEnabled && cacheKey) {
    setCacheEntry(cacheKey, result, cacheDuration);
  }

  return result;
}
