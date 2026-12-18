/**
 * Volar 语言服务的只读内存文件系统
 * <p>类型服务按 node_modules 布局解析模块，构建期收集的声明清单直接以虚拟路径落盘；
 * 目录结构由文件路径反推，不额外维护索引。</p>
 */

import type { FileSystem } from "@volar/monaco/worker";

/** 序列化到清单里的声明文件 */
export interface VolarDtsFile {
  /** 虚拟绝对路径（形如 /node_modules/vue/index.d.ts） */
  path: string;
  /** 声明文本 */
  content: string;
}

const FILE = 1;
const DIRECTORY = 2;
const NO_TIME = -1;

/** 统一去掉尾部斜杠，Volar 传入的 URI path 可能带尾斜杠 */
function normalize(path: string): string {
  if (path.length > 1 && path.endsWith("/")) return path.slice(0, -1);
  return path;
}

/**
 * @param files 构建期收集的声明清单
 * @returns 供 LanguageServiceEnvironment 使用的只读文件系统
 */
export function createVolarFileSystem(files: VolarDtsFile[]): FileSystem {
  const fileMap = new Map(files.map(file => [file.path, file.content]));
  const children = new Map<string, Map<string, number>>();

  for (const filePath of fileMap.keys()) {
    const segments = filePath.split("/").filter(Boolean);
    let current = "/";
    for (let index = 0; index < segments.length; index++) {
      const name = segments[index];
      let entries = children.get(current);
      if (!entries) children.set(current, (entries = new Map()));
      entries.set(name, index === segments.length - 1 ? FILE : DIRECTORY);
      current = current === "/" ? `/${name}` : `${current}/${name}`;
    }
  }

  const statOf = (type: number, path: string) => ({
    type,
    ctime: NO_TIME,
    mtime: NO_TIME,
    size: type === FILE ? (fileMap.get(path)?.length ?? 0) : -1
  });

  return {
    stat(uri) {
      const path = normalize(uri.path);
      if (fileMap.has(path)) return statOf(FILE, path);
      if (children.has(path)) return statOf(DIRECTORY, path);
      return undefined;
    },
    readFile(uri) {
      return fileMap.get(normalize(uri.path));
    },
    readDirectory(uri) {
      const entries = children.get(normalize(uri.path));
      return entries ? [...entries.entries()] : [];
    }
  } as unknown as FileSystem;
}
