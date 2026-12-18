import { inject, provide, type InjectionKey } from "vue";

/**
 * 表单级文件登记表。
 * <p>上传组件把出现过的 fileId 登记为「已知」，保存时用「已知集合 − 当前表单引用集合」得到
 * 需要延后清理的附件：删除动作只改表单值，真正删文件由后端在保存成功或审批生效后执行，
 * 取消编辑、审批驳回都不会误删原附件。</p>
 * <p>不用基线快照：动态页面没有初始数据、组件会随页签/条件/删行卸载，基线无法可靠维护；
 * 「登记已知、保存时反查引用」对删行、隐藏、重置回填都自然成立。</p>
 */
export interface FileRegistry {
  /** 登记表单当前引用的 fileId（进入已知集合） */
  register(ids: Iterable<string>): void;
  /** 登记本会话新上传成功的 fileId：移除时立即清理，不必等保存 */
  registerSessionUpload(id: string): void;
  /** 把已删除的会话新上传 fileId 移出登记表（防止保存时再次请求清理） */
  unregisterSessionUpload(id: string): void;
  /** 是否为本次会话新上传、尚未随表单保存过的附件 */
  isSessionUpload(id: string): boolean;
  /** 已知集合中已不被当前表单引用的 fileId */
  getRemovedFileIds(current: unknown): string[];
  /** 保存成功后收敛登记表：已知集合改为当前引用集合，并清空会话上传标记 */
  commit(current: unknown): void;
  /** 切换记录、重置表单时清空登记表 */
  reset(): void;
}

/**
 * 深遍历时需要展开的值的类型判定。
 * <p>只展开容器与上传组件会写入的标量类型，其余对象（日期、文件对象等）不参与匹配。</p>
 */
function isPlainContainer(value: unknown): value is Record<string, unknown> | unknown[] {
  if (Array.isArray(value)) return true;
  if (value === null || typeof value !== "object") return false;
  return Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null;
}

/**
 * 把字符串按 JSON 文本解析后继续遍历。
 * <p>明细表、卡片列表等组件以 JSON 字符串承载行数据，其中的附件 id 只有解析后才能被发现。</p>
 */
function parseJsonLike(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed || (trimmed[0] !== "[" && trimmed[0] !== "{")) return undefined;
  try {
    return JSON.parse(trimmed);
  } catch {
    return undefined;
  }
}

/**
 * 深遍历表单值，收集落在已知集合内的 fileId。
 * @param value 当前遍历节点
 * @param known 已知 fileId 集合
 * @param out 收集结果
 */
export function collectReferencedIds(value: unknown, known: Set<string>, out: Set<string>): void {
  if (value === null || value === undefined) return;
  if (typeof value === "number" || typeof value === "bigint") {
    const id = String(value);
    if (known.has(id)) out.add(id);
    return;
  }
  if (typeof value === "string") {
    const parsed = parseJsonLike(value);
    if (parsed !== undefined) {
      collectReferencedIds(parsed, known, out);
      return;
    }
    const id = value.trim();
    if (known.has(id)) out.add(id);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach(item => collectReferencedIds(item, known, out));
    return;
  }
  if (isPlainContainer(value)) {
    Object.values(value).forEach(item => collectReferencedIds(item, known, out));
  }
}

/** 创建一张独立的表单级文件登记表 */
export function createFileRegistry(): FileRegistry {
  const knownIds = new Set<string>();
  const sessionUploadIds = new Set<string>();

  function register(ids: Iterable<string>) {
    for (const id of ids) {
      if (id) knownIds.add(String(id));
    }
  }

  function registerSessionUpload(id: string) {
    if (!id) return;
    knownIds.add(String(id));
    sessionUploadIds.add(String(id));
  }

  function unregisterSessionUpload(id: string) {
    knownIds.delete(String(id));
    sessionUploadIds.delete(String(id));
  }

  function isSessionUpload(id: string) {
    return sessionUploadIds.has(String(id));
  }

  function getRemovedFileIds(current: unknown) {
    const referenced = new Set<string>();
    collectReferencedIds(current, knownIds, referenced);
    return Array.from(knownIds).filter(id => !referenced.has(id));
  }

  function commit(current: unknown) {
    const referenced = new Set<string>();
    collectReferencedIds(current, knownIds, referenced);
    knownIds.clear();
    referenced.forEach(id => knownIds.add(id));
    sessionUploadIds.clear();
  }

  function reset() {
    knownIds.clear();
    sessionUploadIds.clear();
  }

  return {
    register,
    registerSessionUpload,
    unregisterSessionUpload,
    isSessionUpload,
    getRemovedFileIds,
    commit,
    reset
  };
}

export const FILE_REGISTRY_KEY: InjectionKey<FileRegistry | null> = Symbol("openloomFileRegistry");

/** 在当前组件（PageRenderer）提供文件登记表，供下层上传组件登记 */
export function provideFileRegistry(registry: FileRegistry) {
  provide(FILE_REGISTRY_KEY, registry);
}

/**
 * 读取上层提供的文件登记表；未命中时返回 null，调用方按旧行为处理。
 * <p>设计画布等无 PageRenderer 的场景不应报 injection 警告，故必须带默认值。</p>
 */
export function useFileRegistry(): FileRegistry | null {
  return inject(FILE_REGISTRY_KEY, null);
}
