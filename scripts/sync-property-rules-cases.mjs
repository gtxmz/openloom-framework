/**
 * 同步数据流属性规则求值的共享用例集（前后端语义一致性的唯一真源）。
 *
 * 真源：core/src/test/resources/dataflow/property-rules-cases.json（后端仓库）
 * 副本：src/components/DataFlowEditor/__tests__/property-rules-cases.json（本仓库，已提交）
 * 哈希：同目录 property-rules-cases.sha256（真源的 SHA-256，已提交）
 *
 * `pnpm test` 通过 pretest 自动执行本脚本：拿真源的哈希与已提交的期望哈希比对，
 * 不一致即失败——保证后端改了属性规则用例时，前端必须显式确认并同步 propertyRules.ts，
 * 而不是让两套实现悄悄漂移。
 *
 * 用法：
 *   node scripts/sync-property-rules-cases.mjs            校验（CI/日常）
 *   node scripts/sync-property-rules-cases.mjs --update   同步副本与哈希（后端用例变更后）
 *
 * 环境变量：
 *   OPENLOOM_BACKEND_DIR  后端仓库根目录。两个仓库没有固定的相对位置，因此只能由使用方指明；
 *                       未设置时退化为校验已提交副本与已提交哈希是否自洽（CI 常见）。
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const BACKEND_DIR = process.env.OPENLOOM_BACKEND_DIR?.trim();
const SOURCE = BACKEND_DIR ? path.join(BACKEND_DIR, "core/src/test/resources/dataflow/property-rules-cases.json") : null;
const TARGET_DIR = path.join(ROOT, "src/components/DataFlowEditor/__tests__");
const TARGET = path.join(TARGET_DIR, "property-rules-cases.json");
const HASH_FILE = path.join(TARGET_DIR, "property-rules-cases.sha256");

const update = process.argv.includes("--update");

/** 换行规范化为 LF：真源/副本经 git autocrlf 检出可能带 CRLF，换行差异不参与哈希 */
function normalize(text) {
  return text.replace(/\r\n?/g, "\n");
}

/** 计算文件内容的 SHA-256（十六进制小写，换行规范化后计算） */
function sha256(file) {
  return createHash("sha256").update(normalize(readFileSync(file, "utf8"))).digest("hex");
}

function fail(message) {
  console.error(`\n[property-rules-cases] ${message}\n`);
  process.exit(1);
}

if (!SOURCE || !existsSync(SOURCE)) {
  if (update) {
    fail(
      SOURCE
        ? `找不到真源 ${SOURCE}\n请确认 OPENLOOM_BACKEND_DIR 指向 openloom 后端仓库根目录。`
        : `未设置环境变量 OPENLOOM_BACKEND_DIR，--update 无从获取真源。\n` +
            `请先指向 openloom 后端仓库根目录，例如：OPENLOOM_BACKEND_DIR=<openloom 后端仓根目录> node scripts/sync-property-rules-cases.mjs --update`
    );
  }
  // 后端仓库不在本机（如 CI 只拉了前端）：退化为校验已提交副本与已提交哈希是否自洽
  console.warn(`[property-rules-cases] 真源不可达（${SOURCE ?? "未设置 OPENLOOM_BACKEND_DIR"}），改为校验已提交副本。`);
  if (!existsSync(TARGET)) fail(`副本缺失：${TARGET}`);
  if (!existsSync(HASH_FILE)) fail(`哈希缺失：${HASH_FILE}`);
  const expected = readFileSync(HASH_FILE, "utf8").trim();
  const actual = sha256(TARGET);
  if (actual !== expected) {
    fail(`已提交副本与哈希不一致，副本可能被单独改动过。\n  期望 ${expected}\n  实际 ${actual}\n` +
      `请在能访问后端仓库的环境执行：node scripts/sync-property-rules-cases.mjs --update`);
  }
  console.log(`[property-rules-cases] 副本自洽（sha256 ${actual}）。`);
  process.exit(0);
}

const sourceHash = sha256(SOURCE);

if (update) {
  writeFileSync(TARGET, normalize(readFileSync(SOURCE, "utf8")));
  writeFileSync(HASH_FILE, sourceHash + "\n");
  console.log(`[property-rules-cases] 已同步副本与哈希（sha256 ${sourceHash}）。`);
  console.log("[property-rules-cases] 请把这两个文件与 propertyRules.ts 的语义改动一起提交。");
  process.exit(0);
}

if (!existsSync(HASH_FILE)) {
  fail(`哈希缺失：${HASH_FILE}\n执行 node scripts/sync-property-rules-cases.mjs --update 生成。`);
}
const expected = readFileSync(HASH_FILE, "utf8").trim();
if (sourceHash !== expected) {
  fail(`后端真源已变更，前端副本尚未同步。\n  已提交哈希 ${expected}\n  真源哈希   ${sourceHash}\n` +
    `请先核对 core 的 SchemaRuleValidator/FieldRule 改了什么语义，同步 src/components/DataFlowEditor/utils/propertyRules.ts，\n` +
    `再执行：node scripts/sync-property-rules-cases.mjs --update`);
}

// 哈希一致仍重写一次，保证副本与真源内容相同（防止有人只改了副本的空白/编码）
writeFileSync(TARGET, normalize(readFileSync(SOURCE, "utf8")));
console.log(`[property-rules-cases] 与后端真源一致（sha256 ${sourceHash}）。`);
