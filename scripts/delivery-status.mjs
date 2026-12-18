/**
 * 交付三态查询：本地 tgz 是否生成、registry 是否已上传（shasum 比对）、业务仓是否已安装。
 * 用法：pnpm delivery:status
 *      pnpm delivery:status -- <业务仓目录>    额外核验该业务仓 node_modules 的实装版本
 *      也可用环境变量 OPENLOOM_BIZ_DIR 指定业务仓目录。
 * 三态齐全退出码 0，否则 1；registry 查不到时标记「未知」，不视为已上传。
 */
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const tarPrefix = pkg.name.replace(/^@/, "").replace(/\//g, "-");
const version = pkg.version;
const registry = pkg.publishConfig?.registry;

const status = { tgz: false, uploaded: false, installed: null };

/** registry 元数据查询地址：发布仓优先，失败时退回读源 */
const registryCandidates = () => {
  const list = [];
  if (registry) {
    list.push(registry);
  }
  const npmrc = existsSync(".npmrc") ? readFileSync(".npmrc", "utf8") : "";
  const line = npmrc.split(/\r?\n/).find(item => /^registry\s*=/.test(item.trim()));
  if (line) {
    const readRegistry = line.split("=").slice(1).join("=").trim();
    if (readRegistry && !list.includes(readRegistry)) {
      list.push(readRegistry);
    }
  }
  return list;
};

const sha1 = file => createHash("sha1").update(readFileSync(file)).digest("hex");

// 1) 本地 tgz
const tgzName = `${tarPrefix}-${version}.tgz`;
let localSha = "";
if (existsSync(tgzName)) {
  status.tgz = true;
  localSha = sha1(tgzName);
  const time = statSync(tgzName).mtime.toLocaleString();
  console.log(`[本地] ${tgzName}  ${statSync(tgzName).size} 字节  ${time}  sha1=${localSha}`);
} else {
  const others = readdirSync(".").filter(file => file.startsWith(`${tarPrefix}-`) && file.endsWith(".tgz"));
  console.log(`[本地] 缺少 ${tgzName}${others.length ? `（仓根其它 tgz：${others.join(", ")}）` : ""}`);
}

// 2) registry 版本与 shasum
let published = null;
for (const url of registryCandidates()) {
  try {
    const raw = execSync(
      `npm view "${pkg.name}@${version}" version dist.shasum --json --registry "${url}"`,
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
    );
    const info = JSON.parse(raw);
    const first = Array.isArray(info) ? info[0] : info;
    published = { url, shasum: first?.["dist.shasum"] ?? first?.dist?.shasum };
    break;
  } catch (e) {
    const message = String(e.stderr || e.message || "");
    if (/E404|404 Not Found|is not in this registry/i.test(message)) {
      published = { url, notFound: true };
      break;
    }
    //网络/凭据问题：换下一个地址
  }
}
if (published?.notFound) {
  console.log(`[registry] 不存在 ${pkg.name}@${version}（未上传）`);
} else if (!published) {
  console.log("[registry] 未知：无法查询（网络/凭据不可用），不能视为已上传");
} else if (!published.shasum) {
  console.log(`[registry] ${pkg.name}@${version} 存在于 ${published.url}，但未取到 dist.shasum`);
} else {
  status.uploaded = localSha !== "" && published.shasum === localSha;
  console.log(
    `[registry] ${pkg.name}@${version} 已发布  shasum=${published.shasum}  ` +
      (status.uploaded ? "与本地一致" : "与本地不一致或本地缺包")
  );
}

// 3) 业务仓实装版本（可选）：支持 `-- <目录>` 与 OPENLOOM_BIZ_DIR，`--` 本身不是路径
const bizArg = process.argv.slice(2).find(arg => arg !== "--") || process.env.OPENLOOM_BIZ_DIR;
if (bizArg) {
  const installedPkg = resolve(bizArg, "node_modules", pkg.name, "package.json");
  if (!existsSync(installedPkg)) {
    status.installed = false;
    console.log(`[业务仓] ${bizArg} 未安装 ${pkg.name}`);
  } else {
    const installedVersion = JSON.parse(readFileSync(installedPkg, "utf8")).version;
    status.installed = installedVersion === version;
    console.log(`[业务仓] ${bizArg} 实装 ${installedVersion}${status.installed ? "" : `（期望 ${version}）`}`);
  }
} else {
  console.log("[业务仓] 未指定：加 `-- <业务仓目录>` 或设置 OPENLOOM_BIZ_DIR 后核验");
}

const ok = status.tgz && status.uploaded && (status.installed === null || status.installed);
console.log(
  ok
    ? `交付三态：tgz 已生成 / 已上传 registry / 业务仓${status.installed === null ? "未核验" : "已安装"}`
    : "交付未完成：存在未满足项（未上传不等于已交付）"
);
process.exit(ok ? 0 : 1);
