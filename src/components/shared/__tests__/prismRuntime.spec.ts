// @vitest-environment jsdom
/**
 * Prism 运行时单测：宿主全局 Prism 被富文本编辑器占用时，本包必须接管全局，
 * 保证语法包写进本包实例，高亮读取与语法注册落在同一对象上。
 */
import { afterEach, describe, expect, it } from "vitest";
import { Prism, getGrammar, installGlobalPrism, withGlobalPrism } from "../prismRuntime";
import { isLanguageLoaded, loadLanguageModule } from "../codeBlockLanguages";

const host = globalThis as unknown as { Prism?: unknown };
const original = host.Prism;

afterEach(() => {
  host.Prism = original;
});

describe("Prism 运行时单例", () => {
  it("installGlobalPrism 用本包实例接管宿主占用的全局", () => {
    const hostFake = { languages: {} };
    host.Prism = hostFake;
    installGlobalPrism();
    expect(host.Prism).toBe(Prism);
  });

  it("withGlobalPrism 保持全局为本包实例", async () => {
    host.Prism = { languages: {} };
    let inside: unknown;
    await withGlobalPrism(async () => {
      inside = host.Prism;
    });
    expect(inside).toBe(Prism);
    expect(host.Prism).toBe(Prism);
  });

  it("宿主占用全局时，语法包仍写入本包实例", async () => {
    const hostFake = { languages: {} as Record<string, unknown>, util: {} };
    host.Prism = hostFake;
    await loadLanguageModule("sql");
    expect(isLanguageLoaded("sql")).toBe(true);
    expect(getGrammar("sql")).toBe(Prism.languages.sql);
    expect(hostFake.languages.sql).toBeUndefined();
    expect(host.Prism).toBe(Prism);
  });
});
