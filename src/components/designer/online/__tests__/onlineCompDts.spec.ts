/**
 * 编辑器类型清单单测
 * <p>清单由构建脚本从真实声明生成，这里断言关键条目存在，防止生成逻辑静默退化。</p>
 */
import { describe, expect, it } from "vitest";
import { EDITOR_DTS_FILES, EDITOR_RUNTIME } from "../editor/generated/editorDts";

const byPath = new Map(EDITOR_DTS_FILES.map(file => [file.path, file.content]));

describe("在线组件编辑器类型清单", () => {
  it("运行时版本号取自真实依赖，供状态栏展示", () => {
    expect(EDITOR_RUNTIME.typescript).not.toBe("unknown");
    expect(EDITOR_RUNTIME.vueLanguageService).not.toBe("unknown");
    expect(EDITOR_RUNTIME.volar).not.toBe("unknown");
  });
  it("包含 vue 运行时依赖的真实声明", () => {
    const required = [
      "/node_modules/vue/index.d.ts",
      "/node_modules/@vue/runtime-dom/index.d.ts",
      "/node_modules/@vue/runtime-core/index.d.ts",
      "/node_modules/@vue/reactivity/index.d.ts",
      "/node_modules/@vue/shared/index.d.ts",
      "/node_modules/csstype/index.d.ts"
    ];
    for (const filePath of required) expect(byPath.has(filePath), filePath).toBe(true);
    // 桥接入口指向 dist 单文件，dist 声明内部再依赖 @vue/reactivity / @vue/shared
    expect(byPath.get("/node_modules/@vue/runtime-core/index.d.ts")).toContain("./dist/runtime-core");
    expect(byPath.get("/node_modules/@vue/runtime-core/dist/runtime-core.d.ts")).toContain("@vue/reactivity");
  });

  it("包含 SDK 真实声明与公开成员", () => {
    const sdkPath = "/node_modules/@open-loom.com/web-framework-types/components/designer/online/sdk.d.ts";
    const sdk = byPath.get(sdkPath) ?? "";
    expect(sdk).toContain("onlineComponentSdk");
    expect(sdk).toContain("onlinePerm");
    expect(sdk).toContain("OnlineComponentHttp");
    expect(byPath.has("/node_modules/@open-loom.com/sdk/index.d.ts")).toBe(true);
  });

  it("不注入编译器、路由等非白名单声明", () => {
    const paths = [...byPath.keys()];
    expect(paths.some(item => item.includes("@babel"))).toBe(false);
    expect(paths.some(item => item.includes("vue-router"))).toBe(false);
    expect(paths.some(item => item.includes("compiler-"))).toBe(false);
  });
});
