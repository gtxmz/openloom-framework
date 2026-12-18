import { isProxy, isReactive, isReadonly, isRef, ref, unref, type Ref } from "vue";

function deepCloneImpl<T>(obj: T, visited: WeakMap<object, object>): T {
  if (obj === null || typeof obj !== "object") {
    return obj;
  }

  // 循环引用检测：如果当前对象已经被克隆过，直接返回已克隆的副本
  const existed = visited.get(obj as object);
  if (existed !== undefined) {
    return existed as T;
  }

  // Vue Ref 对象：深克隆其值并创建新的 ref（先注册占位符防止循环引用）
  if (isRef(obj)) {
    const clone: Ref<any> = ref(undefined);
    visited.set(obj as object, clone as any);
    clone.value = deepCloneImpl(unref(obj), visited);
    return clone as T;
  }

  if (obj instanceof Date) {
    const clone = new Date(obj.getTime());
    visited.set(obj as object, clone);
    return clone as T;
  }

  if (obj instanceof RegExp) {
    const clone = new RegExp(obj.source, obj.flags);
    clone.lastIndex = obj.lastIndex;
    visited.set(obj as object, clone);
    return clone as T;
  }

  if (obj instanceof Map) {
    const clone = new Map();
    visited.set(obj as object, clone);
    obj.forEach((value, key) => {
      clone.set(deepCloneImpl(key, visited), deepCloneImpl(value, visited));
    });
    return clone as T;
  }

  if (obj instanceof Set) {
    const clone = new Set();
    visited.set(obj as object, clone);
    obj.forEach(value => {
      clone.add(deepCloneImpl(value, visited));
    });
    return clone as T;
  }

  if (obj instanceof Error) {
    // 优先使用原始 constructor 克隆 Error 子类，失败时降级为 Error
    let clone: Error;
    try {
      clone = new (obj.constructor as new (msg?: string) => Error)(obj.message);
    } catch {
      clone = new Error(obj.message);
      clone.name = obj.name;
    }
    if (obj.stack) {
      clone.stack = obj.stack;
    }
    if ((obj as any).cause !== undefined) {
      (clone as any).cause = deepCloneImpl((obj as any).cause, visited);
    }
    visited.set(obj as object, clone);
    return clone as T;
  }

  // ArrayBuffer
  if (obj instanceof ArrayBuffer) {
    const clone = obj.slice(0);
    visited.set(obj as object, clone);
    return clone as T;
  }

  // DataView
  if (obj instanceof DataView) {
    const clone = new DataView(obj.buffer.slice(obj.byteOffset, obj.byteOffset + obj.byteLength));
    visited.set(obj as object, clone);
    return clone as T;
  }

  // TypedArray（Int8Array、Uint8Array、Float32Array 等）
  if (ArrayBuffer.isView(obj) && !(obj instanceof DataView)) {
    const clone = new (obj as any).constructor(obj);
    visited.set(obj as object, clone);
    return clone as T;
  }

  if (Array.isArray(obj)) {
    const clone: any[] = [];
    visited.set(obj as object, clone);
    obj.forEach((item, i) => {
      clone[i] = deepCloneImpl(item, visited);
    });
    return clone as T;
  }

  // WeakMap / WeakSet / Promise 等不可安全克隆的对象，直接返回原引用
  if (obj instanceof WeakMap || obj instanceof WeakSet || obj instanceof Promise) {
    return obj;
  }

  if (typeof obj === "object" && obj !== null) {
    const clone = Object.create(Object.getPrototypeOf(obj));
    visited.set(obj as object, clone);
    // 使用 Reflect.ownKeys 代替 Object.keys，确保 Symbol 键也被克隆
    Reflect.ownKeys(obj).forEach(key => {
      (clone as any)[key] = deepCloneImpl((obj as any)[key], visited);
    });
    return clone as T;
  }

  return obj;
}

export function deepClone<T>(obj: T): T {
  // 优先对根对象尝试 structuredClone 快速路径，仅限根级别以避免子对象共享引用丢失
  if (typeof structuredClone === "function" && !isRef(obj) && !isReactive(obj) && !isReadonly(obj) && !isProxy(obj)) {
    try {
      // 浏览器支持情况：Chrome、Edge ≥98、Firefox ≥94、Safari ≥15.4、Opera ≥84
      return structuredClone(obj);
    } catch {
      // structuredClone 不支持当前对象类型，降级到手动克隆
    }
  }
  return deepCloneImpl(obj, new WeakMap());
}

export function copyAttributes<T extends Record<string, any>>(from: T, to: T): void {
  Object.keys(from).forEach(key => {
    (to as Record<string, any>)[key] = deepClone(from[key]);
  });
}
