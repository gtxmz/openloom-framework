/**
 * Monaco 语言加载策略单测
 * <p>轻量入口不再静态引入全部语言，策略表决定每个 language 需要哪些词法/语言服务；
 * 表项写错会导致对应编辑器静默失去高亮或 JSON 校验，这里逐项锁定。</p>
 */
import { describe, expect, it } from "vitest";
import { MONACO_LANGUAGES, resolveMonacoLanguage } from "../monacoLanguages";

describe("resolveMonacoLanguage", () => {
  it("sql 只加载词法", () => {
    expect(resolveMonacoLanguage("sql")).toEqual({ definitions: "sql" });
  });

  it("语言 id 大小写与空白不敏感", () => {
    expect(resolveMonacoLanguage("  SQL  ")).toEqual({ definitions: "sql" });
    expect(resolveMonacoLanguage("Java")).toEqual({ definitions: "java" });
  });

  it("json 只走 JSON 语言模块（词法随语言服务一并注册）", () => {
    expect(resolveMonacoLanguage("json")).toEqual({ definitions: null, jsonService: true });
    expect(resolveMonacoLanguage("jsonc")).toEqual({ definitions: null, jsonService: true });
  });

  it("自定义语言与纯文本不需要词法", () => {
    expect(resolveMonacoLanguage("plaintext")).toEqual({ definitions: null });
    expect(resolveMonacoLanguage("vue-sfc")).toEqual({ definitions: null });
    expect(resolveMonacoLanguage("openloom-online-vue")).toEqual({ definitions: null });
  });

  it("plsql 复用通用 sql 词法", () => {
    expect(resolveMonacoLanguage("plsql")).toEqual({ definitions: "sql" });
  });

  it("未登记语言返回 null（调用方回退到全量语言注册）", () => {
    expect(resolveMonacoLanguage("brainfuck")).toBeNull();
    expect(resolveMonacoLanguage("")).toBeNull();
    expect(resolveMonacoLanguage(undefined)).toBeNull();
  });

  it("除内置词法、自定义语言与 JSON 外，登记项都必须带词法目录", () => {
    for (const [id, spec] of Object.entries(MONACO_LANGUAGES)) {
      if (spec.definitions === null || spec.jsonService) continue;
      expect(spec.definitions, `语言 ${id} 缺少词法目录`).toBeTruthy();
    }
  });
});
