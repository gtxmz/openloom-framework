/**
 * 一键发布：打包当前版本 → 清理仓根其它版本的 tgz（只保留本次产物）→ 发布到 publishConfig.registry。
 * 凭据由 npm 从 ~/.npmrc 中与 registry 匹配的 _authToken / _auth 读取，脚本本身不保存任何账号信息。
 */
import { execSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const registry = pkg.publishConfig?.registry;
if (!registry) {
  console.error("package.json 缺少 publishConfig.registry，无法发布");
  process.exit(1);
}

const tarPrefix = pkg.name.replace(/^@/, "").replace(/\//g, "-");
const tarName = `${tarPrefix}-${pkg.version}.tgz`;

//出包门禁：前端调用的端点必须在后端存在，缺一个就不打包（编译/单测/类型检查都发现不了这类错配）
execSync("node scripts/verify-backend-contract.mjs", { stdio: "inherit" });
//方案核销门禁：设置 OPENLOOM_PLAN_FILE 后在出包前逐条验证方案证据，未通过不打包
if (process.env.OPENLOOM_PLAN_FILE) {
  execSync(`node scripts/verify-plan.mjs "${process.env.OPENLOOM_PLAN_FILE}"`, { stdio: "inherit" });
}

execSync("pnpm pack", { stdio: "inherit", env: { ...process.env, OPENLOOM_RELEASE_SKIP_PACK_WARN: "1" } });
if (!existsSync(tarName)) {
  console.error(`未生成 ${tarName}，停止发布`);
  process.exit(1);
}

for (const file of readdirSync(".")) {
  if (file !== tarName && file.startsWith(`${tarPrefix}-`) && file.endsWith(".tgz")) {
    rmSync(file, { force: true });
    console.log(`已删除旧包 ${file}`);
  }
}

execSync(`npm publish "${tarName}" --registry "${registry}"`, { stdio: "inherit" });
console.log(`已发布 ${pkg.name}@${pkg.version} → ${registry}`);
