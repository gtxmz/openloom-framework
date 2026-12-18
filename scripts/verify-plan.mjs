/**
 * 方案核销门禁：读方案文件里的「## 核销清单」，逐条机械验证证据是否真实存在。
 * 用途——把「交付前对照方案逐条核实」从记忆里的自觉变成会失败的命令。
 *
 * 用法：pnpm verify:plan -- <方案文件.md>
 * 证据语法（写在表格的证据列，用反引号包裹）：
 *   endpoint:/log/xxx            后端存在该 @Mapping 路径
 *   matrix:endpoint:/log/{t}Log/{e};t=access,op,req;e=detail,payload
 *                                枚举叉积逐格检查，枚举型条款必须用这个形式（用分号分隔，避免与表格竖线冲突）
 *   config:open-loom.log.xxx        每个 app-*.yml 都配置了该键
 *   file:相对路径[:行号][@锚点]   文件存在；给行号则该行必须包含锚点
 *   grep:正则@相对路径            该路径下存在匹配
 *   absent:正则@相对路径[@相对路径] 该路径（可多个）下零匹配（源码/配置/文档，跳过构建产物）
 *   files:相对路径[@相对路径]     所列文件全部存在
 *   mincount:正则@相对路径@N     该路径下正则匹配总数不少于 N（用于 golden 用例数等规模条款）
 * 任一条 FAIL 即非零退出。
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { collectBackendPaths, normalizePath, walk } from "./lib/backend-paths.mjs";

const args = process.argv.slice(2).filter(arg => !arg.startsWith("--"));
const planArg = args[0] ?? process.env.OPENLOOM_PLAN_FILE;
if (!planArg) {
  console.error("用法：pnpm verify:plan -- <方案文件.md>");
  process.exit(1);
}
const planFile = resolve(planArg);
if (!existsSync(planFile)) {
  console.error(`方案文件不存在：${planFile}`);
  process.exit(1);
}

const backendRoot = resolve(process.env.OPENLOOM_BACKEND_DIR ?? "../openloom");
const frameworkRoot = resolve(".");
if (!existsSync(backendRoot)) {
  console.error(`后端源码目录不存在：${backendRoot}，请设置 OPENLOOM_BACKEND_DIR`);
  process.exit(1);
}
const backendPaths = collectBackendPaths(backendRoot);

function extractSection(text, title) {
  const lines = text.split("\n");
  const start = lines.findIndex(line => /^##\s+/.test(line) && line.includes(title));
  if (start === -1) return null;
  const end = lines.findIndex((line, index) => index > start && /^##\s+/.test(line));
  return lines.slice(start + 1, end === -1 ? lines.length : end).join("\n");
}

function resolveAny(relPath) {
  for (const root of [backendRoot, frameworkRoot]) {
    const full = join(root, relPath);
    if (existsSync(full)) return full;
  }
  return null;
}

function checkEndpoint(rawPath) {
  const path = normalizePath(rawPath);
  const hit = backendPaths.get(path);
  return hit ? { ok: true, text: `${path}（${hit}）` } : { ok: false, text: `后端无端点 ${path}` };
}

function checkMatrix(raw) {
  const parts = raw.split(";");
  const template = parts[0].slice("matrix:endpoint:".length);
  const variables = {};
  for (const def of parts.slice(1)) {
    const eq = def.indexOf("=");
    if (eq === -1) continue;
    variables[def.slice(0, eq).trim()] = def
      .slice(eq + 1)
      .split(",")
      .map(value => value.trim());
  }
  let combos = [{}];
  for (const [name, values] of Object.entries(variables)) {
    combos = combos.flatMap(combo => values.map(value => ({ ...combo, [name]: value })));
  }
  return combos.map(combo => {
    let path = template;
    for (const [name, value] of Object.entries(combo)) path = path.split(`{${name}}`).join(value);
    const result = checkEndpoint(path);
    return { ...result, text: `矩阵 ${result.text}` };
  });
}

function checkConfig(key) {
  const dir = join(backendRoot, "admin/src/main/resources");
  if (!existsSync(dir)) return [{ ok: false, text: `配置目录不存在：${dir}` }];
  const files = readdirSync(dir).filter(file => /^app-.*\.yml$/.test(file));
  if (!files.length) return [{ ok: false, text: "未找到 app-*.yml" }];
  const lastSegment = key.trim().split(".").pop();
  const pattern = new RegExp(`${lastSegment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*:`);
  return files.map(file => {
    const hit = pattern.test(readFileSync(join(dir, file), "utf8"));
    return { ok: hit, text: `${file} ${hit ? "已配置" : "缺少"} ${lastSegment}` };
  });
}

function checkFile(spec) {
  let rest = spec.slice("file:".length);
  let anchor = null;
  const at = rest.indexOf("@");
  if (at > -1) {
    anchor = rest.slice(at + 1);
    rest = rest.slice(0, at);
  }
  let line = null;
  const lineMatch = /:(\d+)$/.exec(rest);
  if (lineMatch) {
    line = Number(lineMatch[1]);
    rest = rest.slice(0, lineMatch.index);
  }
  const full = resolveAny(rest);
  if (!full) return [{ ok: false, text: `文件不存在：${rest}` }];
  const content = readFileSync(full, "utf8");
  const lines = content.split("\n");
  if (line) {
    if (line > lines.length) {
      return [{ ok: false, text: `${rest} 只有 ${lines.length} 行，证据指向第 ${line} 行` }];
    }
    if (anchor && !lines[line - 1].includes(anchor)) {
      return [{ ok: false, text: `${rest}:${line} 不含「${anchor}」` }];
    }
    return [{ ok: true, text: `${rest}:${line}${anchor ? ` 含「${anchor}」` : ""}` }];
  }
  if (anchor && !content.includes(anchor)) {
    return [{ ok: false, text: `${rest} 不含「${anchor}」` }];
  }
  return [{ ok: true, text: `${rest}${anchor ? ` 含「${anchor}」` : ""}` }];
}

function checkGrep(spec) {
  const body = spec.slice("grep:".length);
  const at = body.indexOf("@");
  if (at === -1) return [{ ok: false, text: `grep 证据缺少 @路径：${spec}` }];
  const pattern = new RegExp(body.slice(0, at));
  const rel = body.slice(at + 1);
  const target = resolveAny(rel);
  if (!target) return [{ ok: false, text: `grep 路径不存在：${rel}` }];
  const candidates = statSync(target).isDirectory()
    ? walk(target, file => /\.(java|kt|ts|tsx|vue|js|json|yml|yaml|xml|md)$/.test(file))
    : [target];
  const hits = candidates.filter(file => {
    try {
      return pattern.test(readFileSync(file, "utf8"));
    } catch {
      return false;
    }
  });
  return [
    hits.length
      ? { ok: true, text: `${pattern} 命中 ${hits.length} 个文件，首个：${hits[0]}` }
      : { ok: false, text: `${pattern} 在 ${rel} 下无命中` }
  ];
}

function checkAbsent(spec) {
  const body = spec.slice("absent:".length);
  const parts = body.split("@");
  const pattern = new RegExp(parts[0]);
  const targets = parts.slice(1);
  if (!targets.length) return [{ ok: false, text: `absent 证据缺少 @路径：${spec}` }];
  const results = [];
  for (const rel of targets) {
    const target = resolveAny(rel);
    if (!target) {
      results.push({ ok: false, text: `absent 路径不存在：${rel}` });
      continue;
    }
    const candidates = statSync(target).isDirectory()
      ? walk(target, file => !file.includes(".flattened-pom.")
          // generated 目录是构建期产物（如 Volar 类型清单内嵌全量源码文本），不作为源码证据
          && !/[\\/]generated[\\/]/.test(file)
          && /\.(java|kt|ts|tsx|vue|js|json|yml|yaml|xml|md)$/.test(file))
      : [target];
    const hits = candidates.filter(file => {
      try {
        return pattern.test(readFileSync(file, "utf8"));
      } catch {
        return false;
      }
    });
    results.push(hits.length
      ? { ok: false, text: `${pattern} 在 ${rel} 下仍有 ${hits.length} 个文件命中，首个：${hits[0]}` }
      : { ok: true, text: `${pattern} 在 ${rel} 下（${candidates.length} 个文件）零命中` });
  }
  return results;
}

function checkMinCount(spec) {
  const body = spec.slice("mincount:".length);
  const parts = body.split("@");
  const min = Number(parts.pop());
  const rel = parts.pop();
  if (!rel || Number.isNaN(min)) {
    return [{ ok: false, text: `mincount 证据格式应为 mincount:正则@路径@次数：${spec}` }];
  }
  const pattern = parts.join("@");
  const target = resolveAny(rel);
  if (!target) return [{ ok: false, text: `mincount 路径不存在：${rel}` }];
  const candidates = statSync(target).isDirectory()
    ? walk(target, file => /\.(java|kt|ts|tsx|vue|js|json|yml|yaml|xml|md)$/.test(file))
    : [target];
  let total = 0;
  for (const file of candidates) {
    try {
      total += (readFileSync(file, "utf8").match(new RegExp(pattern, "g")) ?? []).length;
    } catch {
      // 读不了的文件不计入
    }
  }
  return [total >= min
    ? { ok: true, text: `${pattern} 在 ${rel} 下命中 ${total} 次（要求 ≥${min}）` }
    : { ok: false, text: `${pattern} 在 ${rel} 下仅命中 ${total} 次（要求 ≥${min}）` }];
}

function checkFiles(spec) {
  return spec.slice("files:".length).split("@").filter(Boolean).map(rel => {
    const full = resolveAny(rel);
    return full ? { ok: true, text: `${rel} 存在` } : { ok: false, text: `文件不存在：${rel}` };
  });
}

function checkEvidence(evidence) {
  if (evidence.startsWith("matrix:endpoint:")) return checkMatrix(evidence);
  if (evidence.startsWith("endpoint:")) return [checkEndpoint(evidence.slice("endpoint:".length))];
  if (evidence.startsWith("config:")) return checkConfig(evidence.slice("config:".length));
  if (evidence.startsWith("file:")) return checkFile(evidence);
  if (evidence.startsWith("grep:")) return checkGrep(evidence);
  if (evidence.startsWith("absent:")) return checkAbsent(evidence);
  if (evidence.startsWith("files:")) return checkFiles(evidence);
  if (evidence.startsWith("mincount:")) return checkMinCount(evidence);
  return [{ ok: false, text: `无法识别的证据类型：${evidence}` }];
}

const planText = readFileSync(planFile, "utf8");
const section = extractSection(planText, "核销清单");
if (section === null) {
  console.error(`✖ 方案缺少「## 核销清单」章节：${planFile}`);
  console.error("机制要求：方案批准时每个条款带编号，并给出可机械验证的证据（见本脚本头部语法）");
  process.exit(1);
}

const rows = section
  .split("\n")
  .filter(line => /^\s*\|/.test(line) && !/^\s*\|[\s:|-]+\|\s*$/.test(line) && !line.includes("证据"))
  .map(line => ({ line, cells: line.split("|").slice(1, -1).map(cell => cell.trim()) }))
  .filter(row => row.cells.length >= 3 && row.cells[0]);

if (!rows.length) {
  console.error(`✖ 「核销清单」里没有任何条款行：${planFile}`);
  process.exit(1);
}

console.log(`方案核销：${planFile}`);
let passed = 0;
let failed = 0;
for (const row of rows) {
  const id = row.cells[0];
  const clause = row.cells[1];
  const evidenceMatch = /`([^`]+)`/.exec(row.line);
  if (!evidenceMatch) {
    failed++;
    console.error(`✖ ${id} ${clause} —— 证据列没有用反引号包裹的验证表达式`);
    continue;
  }
  const results = checkEvidence(evidenceMatch[1]);
  const bad = results.filter(result => !result.ok);
  if (bad.length) {
    failed++;
    console.error(`✖ ${id} ${clause}`);
    for (const result of bad) console.error(`    ${result.text}`);
  } else {
    passed++;
    console.log(`✔ ${id} ${clause} —— ${results.length > 1 ? results.length + " 项均通过" : results[0].text}`);
  }
}

console.log(`\n共 ${rows.length} 条，通过 ${passed}，失败 ${failed}`);
if (failed) {
  console.error("核销未通过，禁止汇报交付完成或出包");
  process.exit(1);
}
