/**
 * 后端源码静态解析的共享工具：目录遍历、路径归一、Controller @Mapping 收集。
 * 供 verify-backend-contract.mjs 与 verify-plan.mjs 共用，避免两处解析口径不一致。
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const IGNORED_DIRS = new Set(["node_modules", "target", "dist", ".git", "logs", ".idea", "build"]);

export function walk(dir, filter, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    let stat;
    try {
      stat = statSync(full);
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      if (IGNORED_DIRS.has(name)) continue;
      walk(full, filter, out);
    } else if (filter(full)) {
      out.push(full);
    }
  }
  return out;
}

/** 把路径统一成可比较形式：模板变量与 {参数} 归一为 {}，去掉查询串与末尾斜杠 */
export function normalizePath(raw) {
  let path = raw.trim();
  const cut = path.search(/[?#]/);
  if (cut > -1) path = path.slice(0, cut);
  path = path.replace(/\$\{[^}]*\}/g, "{}").replace(/\{[^}]*\}/g, "{}");
  path = path.replace(/\/{2,}/g, "/");
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return path;
}

function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

/**
 * 收集后端所有 Controller 注册的路径。
 *
 * @param {string} backendDir 后端源码根目录
 * @returns {Map<string, string>} 归一化路径 → "文件:行"
 */
export function collectBackendPaths(backendDir) {
  const registered = new Map();
  const files = walk(backendDir, file => file.endsWith(".java") && !/[\\/]test[\\/]/.test(file));
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    if (!source.includes("@Controller") || !source.includes("@Mapping")) continue;
    const classIndex = source.search(/\b(?:class|interface)\s+\w+/);
    const matches = [...source.matchAll(/@Mapping\s*\(\s*(?:value\s*=\s*)?"([^"]*)"\s*\)/g)].map(m => ({
      path: m[1],
      index: m.index
    }));
    if (!matches.length) continue;
    const classLevel = classIndex > -1 ? matches.filter(m => m.index < classIndex).pop() : null;
    const prefix = classLevel?.path ?? "";
    for (const match of matches) {
      if (match === classLevel) continue;
      const full = normalizePath(`${prefix}/${match.path}`);
      registered.set(full, `${relative(backendDir, file)}:${lineOf(source, match.index)}`);
    }
  }
  return registered;
}
