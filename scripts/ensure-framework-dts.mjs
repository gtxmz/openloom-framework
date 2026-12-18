/**
 * 清单前置引导：Volar 清单要读 dist/types 的框架组件声明，
 * 而干净构建（dist 已删）时该目录尚不存在，故先物化一次声明。
 * 目录已存在则直接跳过，避免每次构建重复 emit。
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const componentsDir = path.join(root, "dist/types/components");
if (fs.existsSync(componentsDir)) process.exit(0);

console.log("[editor-dts] dist/types 缺失，先引导生成一次声明");
const result = spawnSync("vue-tsc", ["-p", "tsconfig.build.json"], {
  cwd: root,
  stdio: "inherit",
  shell: process.platform === "win32"
});
if (result.status !== 0) {
  console.error("[editor-dts] 引导生成声明失败，无法收集框架组件类型");
  process.exit(result.status ?? 1);
}
