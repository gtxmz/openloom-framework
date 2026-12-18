/**
 * 构建前清理产物目录。
 * 库模式（build.lib）下 Vite 的 emptyOutDir 默认为 false，历史 chunk 会一直累积：
 * dist 里会堆出多代同名文件，旧 chunk 还会出现在新 chunk 的预加载依赖里，拖大 tgz 且可能预加载到旧代码。
 */
import { rmSync } from "node:fs";

rmSync(new URL("../dist/", import.meta.url), { force: true, recursive: true });
