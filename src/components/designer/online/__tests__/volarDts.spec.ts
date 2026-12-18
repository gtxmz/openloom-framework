/**
 * Volar 类型清单单测
 * <p>清单由构建脚本从真实依赖声明收集，断言关键路径与全局组件增强存在，
 * 防止生成逻辑静默退化导致模板/脚本类型推导失效。</p>
 */
import { describe, expect, it } from "vitest";
import { VOLAR_DTS_FILES } from "../editor/generated/volarDts";

const byPath = new Map(VOLAR_DTS_FILES.map(file => [file.path, file.content]));

describe("Volar 编辑器类型清单", () => {
  it("包含 TypeScript 标准库与 vue 运行时声明", () => {
    const required = [
      "/node_modules/typescript/lib/lib.esnext.full.d.ts",
      "/node_modules/typescript/lib/lib.dom.d.ts",
      "/node_modules/vue/index.d.ts",
      "/node_modules/vue/global-components.d.ts",
      "/node_modules/@vue/runtime-dom/index.d.ts",
      "/node_modules/csstype/index.d.ts"
    ];
    for (const filePath of required) expect(byPath.has(filePath), filePath).toBe(true);
  });

  it("包含平台组件库声明与包入口", () => {
    const packages = [
      ["/node_modules/element-plus/es/index.d.ts", "/node_modules/element-plus/package.json"],
      ["/node_modules/vant/lib/index.d.ts", "/node_modules/vant/package.json"],
      ["/node_modules/@open-loom.com/sdk/index.d.ts", "/node_modules/@open-loom.com/sdk/package.json"]
    ];
    for (const [entry, pkg] of packages) {
      expect(byPath.has(entry), entry).toBe(true);
      expect(byPath.has(pkg), pkg).toBe(true);
    }
  });

  it("全局组件增强覆盖 EP / Vant / 框架组件", () => {
    const globalComponents = byPath.get("/node_modules/vue/global-components.d.ts") ?? "";
    expect(globalComponents).toContain('declare module "vue"');
    expect(globalComponents).toContain("GlobalComponents");
    for (const name of ["ElButton:", "VanButton:", "ProTable:"]) {
      expect(globalComponents, name).toContain(name);
    }
  });

  it("虚拟路径统一为 /node_modules 布局，不泄漏本机绝对路径", () => {
    expect(VOLAR_DTS_FILES.length).toBeGreaterThan(2000);
    for (const file of VOLAR_DTS_FILES) {
      expect(file.path.startsWith("/node_modules/"), file.path).toBe(true);
      expect(file.path.includes(":\\"), file.path).toBe(false);
    }
  });
});
