/**
 * 裸 `pnpm pack` 结束后的提醒：产物只是本地 tgz，未上传registry，不算交付。
 * 正式交付走 `pnpm release`（打包即上传）或验证过产物后 `pnpm publish:tgz`。
 * release.mjs 内部调用 pack 时会设置 OPENLOOM_RELEASE_SKIP_PACK_WARN=1 跳过本提醒。
 */
import { existsSync, readFileSync } from "node:fs";

if (process.env.OPENLOOM_RELEASE_SKIP_PACK_WARN === "1") {
  process.exit(0);
}

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const tarPrefix = pkg.name.replace(/^@/, "").replace(/\//g, "-");
const tarName = `${tarPrefix}-${pkg.version}.tgz`;
const message = existsSync(tarName)
  ? `\n【未上传】本地已生成 ${tarName}，但尚未发布到registry，不能视为交付完成。\n【下一步】正式交付执行 pnpm release（重新打包并上传）；产物已核验无误可执行 pnpm publish:tgz（只上传）。\n【核验】pnpm delivery:status\n`
  : `\n【未生成】未找到 ${tarName}，本次 pack 可能失败，请检查上方输出。\n`;
console.warn(message);
