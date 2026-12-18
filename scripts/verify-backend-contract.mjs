/**
 * 前后端接口契约检查：前端 src/api 里调用的每条路径，必须能在后端 Controller 的 @Mapping 中找到。
 * 用于出包门禁——编译、单测、类型检查都发现不了「前端调了一个后端没写的端点」。
 *
 * 后端源码目录标识：默认取框架仓的兄弟目录 ../openloom，可用 OPENLOOM_BACKEND_DIR 覆盖；
 * 目录不存在直接失败，避免「检查没跑却显示通过」。确需跳过时显式设置 OPENLOOM_SKIP_CONTRACT=1。
 */
import { existsSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { collectBackendPaths, normalizePath, walk } from "./lib/backend-paths.mjs";

const onlyIndex = process.argv.indexOf("--only");
const onlyPrefix = onlyIndex > -1 ? process.argv[onlyIndex + 1] : null;

if (process.env.OPENLOOM_SKIP_CONTRACT === "1") {
  console.warn("【已跳过】OPENLOOM_SKIP_CONTRACT=1，本次未做前后端接口契约检查");
  process.exit(0);
}

const backendDir = resolve(process.env.OPENLOOM_BACKEND_DIR ?? "../openloom");
const frontApiDir = resolve("src/api");

if (!existsSync(backendDir)) {
  console.error(`后端源码目录不存在：${backendDir}`);
  console.error("请设置 OPENLOOM_BACKEND_DIR 指向 openloom 后端仓，或在确有理由时设置 OPENLOOM_SKIP_CONTRACT=1");
  process.exit(1);
}
if (!existsSync(frontApiDir)) {
  console.error(`前端 api 目录不存在：${frontApiDir}`);
  process.exit(1);
}

/** 前端：http.post/get/... 的第一个参数必须是字面量路径，动态拼接的无法静态校验，跳过并提示 */
function collectFrontendPaths() {
  const calls = [];
  const files = walk(frontApiDir, file => file.endsWith(".ts"));
  const pattern = /http\s*\.\s*(?:post|get|put|delete|patch)\b[\s\S]{0,160}?\(\s*([`"'])([\s\S]*?)\1/g;
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(pattern)) {
      const raw = match[2];
      if (!raw.startsWith("/")) continue;
      const line = source.slice(0, match.index).split("\n").length;
      calls.push({ path: normalizePath(raw), file: relative(resolve("."), file), line });
    }
  }
  return calls;
}

const backend = collectBackendPaths(backendDir);
const frontend = collectFrontendPaths().filter(call => !onlyPrefix || call.path.startsWith(onlyPrefix));

// 豁免清单只用于「前端有调用点、后端确无端点且无任何使用」的遗留代码，每条必须写明理由
const allowFile = resolve("scripts/contract-allow.json");
const allowlist = existsSync(allowFile) ? JSON.parse(readFileSync(allowFile, "utf8")) : {};
const whitelisted = [];
const missing = [];
for (const call of frontend) {
  if (backend.has(call.path)) continue;
  if (allowlist[call.path]) whitelisted.push(call);
  else missing.push(call);
}

console.log(`前后端接口契约检查（后端：${backendDir}）`);
console.log(
  `后端注册路径 ${backend.size} 条，前端调用路径 ${frontend.length} 条${onlyPrefix ? `（过滤前缀 ${onlyPrefix}）` : ""}`
);
for (const call of whitelisted) {
  console.log(`  ○ 已豁免 ${call.path} —— ${allowlist[call.path]}`);
}

if (missing.length) {
  console.error(`\n✖ 缺少 ${missing.length} 个端点（前端已调用，后端没有对应 @Mapping）：`);
  for (const call of missing) {
    console.error(`  ${call.file}:${call.line}  ${call.path}`);
  }
  process.exit(1);
}
console.log(`✔ 前端调用的路径全部有后端端点对应（豁免 ${whitelisted.length} 条）`);
