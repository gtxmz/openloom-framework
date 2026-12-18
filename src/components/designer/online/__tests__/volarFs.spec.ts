/**
 * Volar 虚拟文件系统单测
 * <p>worker 内按 node_modules 布局读取类型清单，路径归一化与目录列举的正确性
 * 直接决定模块解析能否命中声明。</p>
 */
import { describe, expect, it } from "vitest";
import { createVolarFileSystem } from "../editor/volar/volarFs";

const FILE = 1;
const DIRECTORY = 2;

const fs = createVolarFileSystem([
  { path: "/node_modules/vue/index.d.ts", content: "export * from '@vue/runtime-dom';" },
  { path: "/node_modules/vue/package.json", content: '{"name":"vue"}' },
  { path: "/node_modules/typescript/lib/lib.esnext.full.d.ts", content: '/// <reference lib="esnext" />' }
]);

const uri = (path: string) => ({ path } as any);
/** 内存 FS 同步返回，这里收窄 Volar FileStat 的异步联合类型 */
const statOf = (path: string) => fs.stat(uri(path)) as { type: number; size: number } | undefined;

describe("createVolarFileSystem", () => {
  it("文件与自动建立的中间目录都能 stat 到", () => {
    expect(fs.stat(uri("/node_modules/vue/index.d.ts"))).toMatchObject({ type: FILE });
    expect(fs.stat(uri("/node_modules/vue"))).toMatchObject({ type: DIRECTORY });
    expect(fs.stat(uri("/node_modules/typescript/lib"))).toMatchObject({ type: DIRECTORY });
    expect(fs.stat(uri("/node_modules/missing"))).toBeUndefined();
  });

  it("文件 size 为声明文本长度，目录 size 固定 -1", () => {
    const content = "export * from '@vue/runtime-dom';";
    expect(statOf("/node_modules/vue/index.d.ts")?.size).toBe(content.length);
    expect(statOf("/node_modules/vue")?.size).toBe(-1);
  });

  it("readFile 返回声明原文，未知路径返回 undefined", () => {
    expect(fs.readFile(uri("/node_modules/vue/package.json"))).toBe('{"name":"vue"}');
    expect(fs.readFile(uri("/node_modules/vue/missing.d.ts"))).toBeUndefined();
  });

  it("readDirectory 按目录列出文件与子目录类型", () => {
    expect(fs.readDirectory(uri("/node_modules/vue"))).toEqual(
      expect.arrayContaining([
        ["index.d.ts", FILE],
        ["package.json", FILE]
      ])
    );
    expect(fs.readDirectory(uri("/node_modules"))).toEqual(
      expect.arrayContaining([
        ["vue", DIRECTORY],
        ["typescript", DIRECTORY]
      ])
    );
    expect(fs.readDirectory(uri("/node_modules/vue/missing"))).toEqual([]);
  });

  it("目录路径带尾斜杠与不带尾斜杠等价", () => {
    expect(fs.readDirectory(uri("/node_modules/vue/"))).toEqual(fs.readDirectory(uri("/node_modules/vue")));
    expect(fs.stat(uri("/node_modules/vue/"))).toMatchObject({ type: DIRECTORY });
  });
});
