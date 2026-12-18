#!/usr/bin/env node
/// <reference types="node" />
// 两仓依赖声明一致性检查（业务仓 ⇄ 框架包）：
// 比对业务仓 package.json 与 @open-loom.com/web-framework 的 package.json（peerDependencies 全部
// + dependencies 中两边重名的运行依赖），判定两侧声明能否解析到同一版本（range 区间有交集
// 即通过；识别不了格式时回退逐字相等），不兼容即输出警告。
// 挂载点：① 业务仓 vite 插件（buildStart，dev/build 都触发一次）；② 业务仓 prepare 脚本（每次 install 后）。
// 仅警告不阻断：任何读取/解析失败静默跳过，恒以 0 退出。
import { readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const PREFIX = "[openloom-deps-check]";

/** 依赖所在区块 */
export type DepSection = "dependencies" | "devDependencies" | "peerDependencies";

interface PackageJson {
  name?: string;
  version?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

/** 一处声明差异 */
export interface DepDiff {
  /** 依赖包名 */
  name: string;
  /** 框架侧声明值 */
  frameworkValue: string;
  /** 框架侧所在区块 */
  frameworkSection: DepSection;
  /** 业务侧声明值（未声明时缺省） */
  businessValue?: string;
  /** 业务侧所在区块（未声明时缺省） */
  businessSection?: DepSection;
  /** 业务仓是否未声明该依赖 */
  missing?: boolean;
  /** 两侧均可解析为区间但无交集（版本范围不兼容）；缺省表示识别不了格式、按逐字比对差异 */
  rangeIncompatible?: boolean;
}

/** 版本三元组 */
type VersionTuple = [number, number, number];

/** 声明解析出的版本区间 [lo, hi) */
interface RangeBounds {
  lo: VersionTuple;
  hi: VersionTuple;
}

/**
 * 读取并解析 package.json
 * @param file 文件绝对路径
 * @returns 解析结果；读取或解析失败返回 undefined
 */
const readPackageJson = (file: string): PackageJson | undefined => {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as PackageJson;
  } catch {
    return undefined;
  }
};

/**
 * 在业务仓声明中查找依赖（dependencies 优先于 devDependencies）
 * @param pkg 业务仓 package.json
 * @param name 依赖包名
 * @returns 声明值与所在区块；未声明返回 undefined
 */
const findBusinessDep = (pkg: PackageJson, name: string): { value: string; section: DepSection } | undefined => {
  if (pkg.dependencies && pkg.dependencies[name] !== undefined) {
    return { value: pkg.dependencies[name], section: "dependencies" };
  }
  if (pkg.devDependencies && pkg.devDependencies[name] !== undefined) {
    return { value: pkg.devDependencies[name], section: "devDependencies" };
  }
  return undefined;
};

/**
 * 将声明解析为版本区间 [lo, hi)（简化 semver：支持 ^ / ~ / 精确三种形式及其位数缺省）
 * ^ 按 npm caret 语义取最左非零位锁定；~ 锁定主次版本；精确按给定位数展开（A.B.C 单点、A.B 即 A.B.x、A 即 A.x）
 * @param raw 声明原字符串
 * @returns 版本区间；无法识别（>=、*、通配、prerelease、空格组合等）返回 undefined
 */
const parseRange = (raw: string): RangeBounds | undefined => {
  const text = raw.trim();
  const caret = text.match(/^\^(\d+)(?:\.(\d+))?(?:\.(\d+))?$/);
  if (caret) {
    const a = Number(caret[1]);
    const b = Number(caret[2] ?? 0);
    const c = Number(caret[3] ?? 0);
    const lo: VersionTuple = [a, b, c];
    if (a > 0) return { lo, hi: [a + 1, 0, 0] };
    if (b > 0) return { lo, hi: [0, b + 1, 0] };
    if (caret[3] !== undefined) return { lo, hi: [0, 0, c + 1] };
    if (caret[2] !== undefined) return { lo, hi: [0, b + 1, 0] };
    return { lo, hi: [1, 0, 0] };
  }
  const tilde = text.match(/^~(\d+)(?:\.(\d+))?(?:\.(\d+))?$/);
  if (tilde) {
    const a = Number(tilde[1]);
    const b = Number(tilde[2] ?? 0);
    const c = Number(tilde[3] ?? 0);
    const lo: VersionTuple = [a, b, c];
    if (tilde[2] === undefined) return { lo, hi: [a + 1, 0, 0] };
    return { lo, hi: [a, b + 1, 0] };
  }
  const exact = text.match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?$/);
  if (exact) {
    const a = Number(exact[1]);
    const b = Number(exact[2] ?? 0);
    const c = Number(exact[3] ?? 0);
    const lo: VersionTuple = [a, b, c];
    if (exact[3] !== undefined) return { lo, hi: [a, b, c + 1] };
    if (exact[2] !== undefined) return { lo, hi: [a, b + 1, 0] };
    return { lo, hi: [a + 1, 0, 0] };
  }
  return undefined;
};

/**
 * 三元组字典序比较
 * @param x 左操作数
 * @param y 右操作数
 * @returns 负数/0/正数 表示 x 小于/等于/大于 y
 */
const compareTuple = (x: VersionTuple, y: VersionTuple): number =>
  x[0] - y[0] || x[1] - y[1] || x[2] - y[2];

/**
 * 判断两个版本区间是否存在交集（存在即表示可去重到同一版本）
 * @param a 区间一
 * @param b 区间二
 * @returns 有交集返回 true
 */
const rangesOverlap = (a: RangeBounds, b: RangeBounds): boolean => {
  const lo = compareTuple(a.lo, b.lo) > 0 ? a.lo : b.lo;
  const hi = compareTuple(a.hi, b.hi) < 0 ? a.hi : b.hi;
  return compareTuple(lo, hi) < 0;
};

/**
 * 判定两侧声明能否解析到同一版本
 * 可解析时以区间交集为准；任一侧无法识别格式时回退为 trim 后逐字相等
 * @param frameworkValue 框架侧声明
 * @param businessValue 业务侧声明
 * @returns ok 是否通过；parsed 是否走了区间判定（false 表示回退了逐字比对）
 */
const isCompatible = (frameworkValue: string, businessValue: string): { ok: boolean; parsed: boolean } => {
  const f = parseRange(frameworkValue);
  const b = parseRange(businessValue);
  if (f && b) return { ok: rangesOverlap(f, b), parsed: true };
  return { ok: frameworkValue.trim() === businessValue.trim(), parsed: false };
};

/**
 * 收集两仓共用依赖的声明差异
 * 检查集合 = 框架 peerDependencies 全部 + 框架 dependencies 与业务仓声明的重名项；
 * 比对口径为两侧声明能否解析到同一版本（区间交集），无法识别格式时回退逐字相等
 * @param frameworkPkg 框架包 package.json
 * @param businessPkg 业务仓 package.json
 * @returns 差异列表与比对项总数
 */
export const collectDependencyDiffs = (
  frameworkPkg: PackageJson,
  businessPkg: PackageJson
): { diffs: DepDiff[]; checked: number } => {
  const diffs: DepDiff[] = [];
  let checked = 0;
  for (const [name, range] of Object.entries(frameworkPkg.peerDependencies ?? {})) {
    checked++;
    const business = findBusinessDep(businessPkg, name);
    if (!business) {
      diffs.push({ name, frameworkValue: range, frameworkSection: "peerDependencies", missing: true });
      continue;
    }
    const verdict = isCompatible(range, business.value);
    if (!verdict.ok) {
      diffs.push({
        name,
        frameworkValue: range,
        frameworkSection: "peerDependencies",
        businessValue: business.value,
        businessSection: business.section,
        rangeIncompatible: verdict.parsed
      });
    }
  }
  for (const [name, range] of Object.entries(frameworkPkg.dependencies ?? {})) {
    const business = findBusinessDep(businessPkg, name);
    if (!business) continue;
    checked++;
    const verdict = isCompatible(range, business.value);
    if (!verdict.ok) {
      diffs.push({
        name,
        frameworkValue: range,
        frameworkSection: "dependencies",
        businessValue: business.value,
        businessSection: business.section,
        rangeIncompatible: verdict.parsed
      });
    }
  }
  return { diffs, checked };
};

/**
 * 执行一次两仓依赖声明一致性检查并输出结果
 * 框架包清单默认读取自身（相对模块定位，与当前安装版本自洽）；源码直连等场景可通过 frameworkRoot
 * 指定框架源码仓，业务仓清单读取 cwd（两个挂载点运行时 cwd 均为业务仓根）
 * @param options.cwd 业务仓根目录，默认 process.cwd()
 * @param options.frameworkRoot 框架仓根目录；缺省读取本模块所属安装包的 package.json
 * @returns 差异列表；任一清单不可读时静默返回空列表
 */
export const checkOpenloomDeps = (options?: { cwd?: string; frameworkRoot?: string }): DepDiff[] => {
  const cwd = options?.cwd ?? process.cwd();
  const frameworkPkgPath = options?.frameworkRoot
    ? join(options.frameworkRoot, "package.json")
    : fileURLToPath(new URL("../../package.json", import.meta.url));
  const frameworkPkg = readPackageJson(frameworkPkgPath);
  const businessPkg = readPackageJson(join(cwd, "package.json"));
  if (!frameworkPkg || !businessPkg) return [];
  const { diffs, checked } = collectDependencyDiffs(frameworkPkg, businessPkg);
  const frameworkTag = `${frameworkPkg.name ?? "@open-loom.com/web-framework"}@${frameworkPkg.version ?? "?"}`;
  if (diffs.length === 0) {
    console.log(`${PREFIX} ${checked} 项共用依赖声明与 ${frameworkTag} 一致`);
    return diffs;
  }
  console.warn(`${PREFIX} 检测到 ${diffs.length} 处依赖声明与 ${frameworkTag} 不一致（共比对 ${checked} 项）：`);
  for (const diff of diffs) {
    if (diff.missing) {
      console.warn(`${PREFIX}   ${diff.name}: 业务仓未声明（框架 ${diff.frameworkSection} 要求 ${diff.frameworkValue}）`);
    } else if (diff.rangeIncompatible) {
      console.warn(
        `${PREFIX}   ${diff.name}: 业务 ${diff.businessValue} (${diff.businessSection}) 与框架 ${diff.frameworkValue} (${diff.frameworkSection}) 版本范围不兼容（无法解析到同一版本）`
      );
    } else {
      console.warn(
        `${PREFIX}   ${diff.name}: 业务 ${diff.businessValue} (${diff.businessSection}) != 框架 ${diff.frameworkValue} (${diff.frameworkSection})`
      );
    }
  }
  console.warn(`${PREFIX} 两侧声明需能解析到同一版本；对齐框架侧需升版本重新出包并升级业务仓`);
  return diffs;
};

/** 业务仓 vite 插件对象结构（结构化类型，避免类型层耦合 vite 版本） */
export interface OpenloomDepsCheckPlugin {
  name: string;
  buildStart: () => void;
}

/**
 * 业务仓 vite 插件：buildStart 阶段执行两仓依赖声明一致性检查（dev 与 build 都会触发一次）
 * @param options.frameworkRoot 框架仓根目录（源码直连时传框架源码仓，避免读到已安装旧包的清单）
 * @returns vite 插件对象
 */
export const openloomDepsCheckPlugin = (options?: { frameworkRoot?: string }): OpenloomDepsCheckPlugin => ({
  name: "openloom-deps-check",
  buildStart() {
    checkOpenloomDeps({ cwd: process.cwd(), frameworkRoot: options?.frameworkRoot });
  }
});

/**
 * CLI 入口：供业务仓 prepare 脚本调用，任何异常都不阻断安装（恒为 0 退出码）
 * @returns 进程退出码（恒为 0）
 */
export const runDepsCheckCli = (): number => {
  try {
    checkOpenloomDeps({ cwd: process.cwd() });
  } catch {
    // 检查器不做阻断：异常静默跳过
  }
  return 0;
};

// 仅在 node 直接执行本文件时运行检查（被 import 时守卫不触发）
const isDirectRun = ((): boolean => {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return realpathSync(entry) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();

if (isDirectRun) {
  runDepsCheckCli();
}
