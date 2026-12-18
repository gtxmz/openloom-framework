/**
 * 只上传：把仓根最新的 tgz 发布到 publishConfig.registry，不执行打包；上传成功后清理其它 tgz，只保留本次产物。
 * 调试期会多次 pnpm pack，某次产物验证通过后单独上传，避免为上传再跑一遍构建。
 * 用法：pnpm publish:tgz            取仓根 mtime 最新的 <包名前缀>-*.tgz
 *      pnpm publish:tgz -- <文件>   上传指定的 tgz
 * 凭据由 npm 从 ~/.npmrc 中与 registry 匹配的 _authToken / _auth 读取，脚本本身不保存任何账号信息。
 */
import { execSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { basename, isAbsolute, relative, resolve } from "node:path";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const registry = pkg.publishConfig?.registry;
if (!registry) {
  console.error("package.json 缺少 publishConfig.registry，无法发布");
  process.exit(1);
}

const tarPrefix = pkg.name.replace(/^@/, "").replace(/\//g, "-");

const pickLatest = () => {
  const latest = readdirSync(".")
    .filter(file => file.startsWith(`${tarPrefix}-`) && file.endsWith(".tgz"))
    .map(file => ({ file, mtime: statSync(file).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime)[0];
  if (!latest) {
    console.error(`仓根没有 ${tarPrefix}-*.tgz，请先执行 pnpm pack`);
    process.exit(1);
  }
  return resolve(latest.file);
};

const tarFile = process.argv[2] ? resolve(process.argv[2]) : pickLatest();
if (!existsSync(tarFile)) {
  console.error(`找不到文件 ${tarFile}`);
  process.exit(1);
}
//系统 tar 会把 "E:\..." 当成远程主机，这里统一转成相对仓根的路径
const tarArg = relative(process.cwd(), tarFile);
if (isAbsolute(tarArg)) {
  console.error(`tgz 不在当前仓目录下，请先放到 ${process.cwd()} 再上传`);
  process.exit(1);
}

// 包名与版本以 tgz 内 package.json 为准：仓内 package.json 可能已升版本而该 tgz 尚未重新打包
const manifest = JSON.parse(execSync(`tar -xOzf "${tarArg}" package/package.json`, { encoding: "utf8" }));
if (manifest.name !== pkg.name) {
  console.error(`tgz 内包名 ${manifest.name} 与本仓 ${pkg.name} 不一致，停止上传`);
  process.exit(1);
}

console.log(`待上传：${basename(tarFile)}（${manifest.name}@${manifest.version}）→ ${registry}`);
try {
  execSync(`npm publish "${tarArg}" --registry "${registry}"`, { stdio: "inherit" });
} catch {
  console.error(`上传失败：若 registry 中已存在 ${manifest.name}@${manifest.version}，请先升版本并重新 pnpm pack 后再上传`);
  process.exit(1);
}
// 上传成功后才清理：失败时保留全部产物，避免已打好的包丢失
const keep = basename(tarFile);
for (const file of readdirSync(".")) {
  if (file !== keep && file.startsWith(`${tarPrefix}-`) && file.endsWith(".tgz")) {
    rmSync(file, { force: true });
    console.log(`已删除旧包 ${file}`);
  }
}
console.log(`已上传 ${manifest.name}@${manifest.version} → ${registry}`);