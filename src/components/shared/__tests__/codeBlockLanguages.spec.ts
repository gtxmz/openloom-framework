// @vitest-environment jsdom
/**
 * 代码块语言登记表单测：语言 id / 别名唯一，且每个登记项在 prismjs/components 中确有文件，
 * 防止登记了不存在的语法导致运行时静默回退纯文本。
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CODE_BLOCK_LANGUAGES, normalizeLanguage } from "../codeBlockLanguages";

const COMPONENT_DIR = resolve(process.cwd(), "node_modules/prismjs/components");

describe("代码块语言登记表", () => {
  it("语言 id 不重复", () => {
    const ids = CODE_BLOCK_LANGUAGES.map(language => language.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("id 与别名互不冲突", () => {
    const owners = new Map<string, string>();
    for (const language of CODE_BLOCK_LANGUAGES) {
      for (const key of [language.id, ...(language.aliases ?? [])]) {
        expect(owners.get(key), `键 ${key} 被 ${owners.get(key)} 与 ${language.id} 同时占用`).toBeUndefined();
        owners.set(key, language.id);
      }
    }
  });

  it("每个语言在 prismjs/components 都有对应文件", () => {
    for (const language of CODE_BLOCK_LANGUAGES) {
      expect(existsSync(resolve(COMPONENT_DIR, `prism-${language.id}.js`)), language.id).toBe(true);
    }
  });

  it("依赖声明同样指向存在的文件", () => {
    for (const language of CODE_BLOCK_LANGUAGES) {
      for (const dep of language.deps ?? []) {
        expect(existsSync(resolve(COMPONENT_DIR, `prism-${dep}.js`)), `${language.id} → ${dep}`).toBe(true);
      }
    }
  });
});

describe("normalizeLanguage", () => {
  it.each([
    ["SQL", "sql"],
    ["MySql", "sql"],
    ["pgsql", "sql"],
    ["js", "javascript"],
    ["TypeScript", "typescript"],
    ["py", "python"],
    ["html", "markup"],
    ["XML", "markup"],
    ["yml", "yaml"],
    ["c#", "csharp"],
    ["C++", "cpp"],
    ["golang", "go"],
    ["ps1", "powershell"],
    ["dockerfile", "docker"],
    [" md ", "markdown"],
    ["plsql", "plsql"]
  ])("别名 %s → %s", (input, expected) => {
    expect(normalizeLanguage(input)).toBe(expected);
  });

  it("空值与未知语言回退纯文本", () => {
    expect(normalizeLanguage("")).toBe("plaintext");
    expect(normalizeLanguage(undefined)).toBe("plaintext");
    expect(normalizeLanguage("unknown-lang")).toBe("plaintext");
  });
});
