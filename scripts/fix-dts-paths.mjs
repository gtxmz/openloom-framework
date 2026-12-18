// 将 dist/types 内 d.ts 的 "@/..." 模块说明符改写为相对路径：
// tsc/vue-tsc 声明发射会原样保留源码中的路径别名，消费方无法解析包内别名
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

const root = "dist/types";

const walk = dir =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : (path.endsWith(".d.ts") ? [path] : []);
  });

const toPosix = p => p.split("\\").join("/");

let touched = 0;
for (const file of walk(root)) {
  const source = readFileSync(file, "utf8");
  const rewritten = source.replace(/(["'])@\/([^"']+)\1/g, (_, quote, spec) => {
    const rel = toPosix(relative(dirname(file), join(root, spec)));
    return `${quote}${rel.startsWith(".") ? rel : "./" + rel}${quote}`;
  });
  if (rewritten !== source) {
    writeFileSync(file, rewritten);
    touched++;
  }
}
console.log(`fix-dts-paths: rewrote ${touched} declaration file(s)`);
