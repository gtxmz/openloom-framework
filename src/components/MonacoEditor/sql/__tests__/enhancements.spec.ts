import { describe, expect, it } from "vitest";
import { SqlCatalog } from "../catalog";
import { provideSqlCompletions } from "../completion";
import { provideSqlDiagnostics } from "../diagnostics";
import { getSqlDialect } from "../dialect";
import { provideSqlHover } from "../hover";
import { parseSqlStatement } from "../parser";
import type {
  SqlCatalogProvider,
  SqlServiceContext,
  SqlSuggestion,
  SqlTextModel,
  SqlTextPosition
} from "../types";

/** 默认上下文：MySQL */
const CONTEXT: SqlServiceContext = { dbType: "MYSQL", catalog: "openloom", schema: null };

/** SQL Server 上下文 */
const SQLSERVER_CONTEXT: SqlServiceContext = { dbType: "SQLSERVER", catalog: "openloom", schema: null };

/** 元数据：sys_user / sys_dept 两张表，id 为同名列 */
const provider: SqlCatalogProvider = {
  namespaces: async () => [{ name: "openloom", catalog: "openloom", schema: null }],
  tables: async () => [
    { name: "sys_user", comment: "用户", tableType: "TABLE" },
    { name: "sys_dept", comment: "部门", tableType: "TABLE" }
  ],
  columns: async table => {
    if (table.name.toLowerCase() === "sys_user") {
      return [
        { name: "id", typeName: "bigint" },
        { name: "username", typeName: "varchar" },
        { name: "dept_id", typeName: "bigint" }
      ];
    }
    if (table.name.toLowerCase() === "sys_dept") {
      return [
        { name: "id", typeName: "bigint" },
        { name: "name", typeName: "varchar" }
      ];
    }
    return [];
  }
};

/**
 * 构造最小可用的编辑器模型（行列按 1 开始）。
 *
 * @param text 全文
 * @returns 模型
 */
const createModel = (text: string): SqlTextModel => {
  const lines = text.split("\n");
  const positionAt = (offset: number): SqlTextPosition => {
    let remaining = Math.max(0, Math.min(offset, text.length));
    for (let index = 0; index < lines.length; index++) {
      if (remaining <= lines[index].length) {
        return { lineNumber: index + 1, column: remaining + 1 };
      }
      remaining -= lines[index].length + 1;
    }
    const last = lines.length;
    return { lineNumber: last, column: (lines[last - 1]?.length ?? 0) + 1 };
  };
  return {
    getValue: () => text,
    getOffsetAt: position => {
      let offset = 0;
      for (let index = 0; index < position.lineNumber - 1; index++) {
        offset += (lines[index]?.length ?? 0) + 1;
      }
      return offset + position.column - 1;
    },
    getPositionAt: positionAt,
    getWordUntilPosition: position => {
      const line = lines[position.lineNumber - 1] ?? "";
      const before = line.slice(0, position.column - 1);
      const matched = /[\w$]*$/.exec(before);
      const word = matched ? matched[0] : "";
      return {
        word,
        startColumn: position.column - word.length,
        endColumn: position.column
      };
    }
  };
};

/**
 * 在指定偏移处取补全候选。
 *
 * @param text 全文
 * @param cursorOffset 光标偏移
 * @param context 上下文
 * @param catalogProvider 元数据
 * @param options 额外补全选项
 * @returns 候选列表
 */
const complete = async (
  text: string,
  cursorOffset: number,
  context: SqlServiceContext = CONTEXT,
  catalogProvider: SqlCatalogProvider = provider,
  options: { keywordCase?: "upper" | "lower" } = {}
): Promise<SqlSuggestion[]> => {
  const model = createModel(text);
  const result = await provideSqlCompletions(model, model.getPositionAt(cursorOffset), {
    context,
    catalog: new SqlCatalog(catalogProvider),
    quote: name => name,
    qualify: name => name,
    keywordCase: options.keywordCase
  });
  return result.suggestions;
};

/**
 * 判断候选里是否含指定标签。
 *
 * @param text 全文
 * @param label 标签
 * @param context 上下文
 * @returns 是否命中
 */
const hasLabel = async (text: string, label: string, context: SqlServiceContext = CONTEXT): Promise<boolean> => {
  const suggestions = await complete(text, text.length, context);
  return suggestions.some(item => item.label.toLowerCase() === label.toLowerCase());
};

/**
 * 校验整段文本。
 *
 * @param text 全文
 * @param context 上下文
 * @returns 诊断列表
 */
const diagnose = async (text: string, context: SqlServiceContext = CONTEXT) =>
  provideSqlDiagnostics(text, {
    context,
    catalog: new SqlCatalog(provider)
  });

describe("投影别名解析", () => {
  it("AS 别名与裸别名都挂在投影项上", () => {
    const parsed = parseSqlStatement("SELECT a AS x, b y FROM t", getSqlDialect("MYSQL"), 0);
    const select = parsed.statement.clauses.find(clause => clause.clause === "select");
    expect(select?.items.map(item => item.alias)).toEqual(["x", "y"]);
  });
});

describe("歧义列限定与候选上限", () => {
  it("多表同名列插入时自动带表别名限定", async () => {
    const text = "SELECT  FROM sys_user u JOIN sys_dept d ON u.dept_id = d.id";
    const suggestions = await complete(text, "SELECT ".length);
    const id = suggestions.find(item => item.label === "id");
    expect(id?.insertText).toBe("u.id");
    expect(id?.detail).toContain("多表同名列");
    expect(suggestions.find(item => item.label === "username")?.insertText).toBe("username");
  });

  it("超宽表列候选截断到 100 条，关键字与函数仍在", async () => {
    const wideProvider: SqlCatalogProvider = {
      namespaces: async () => [],
      tables: async () => [{ name: "wide_table" }],
      columns: async () => Array.from({ length: 150 }, (_, index) => ({ name: `col_${index}` }))
    };
    const text = "SELECT  FROM wide_table";
    const suggestions = await complete(text, "SELECT ".length, CONTEXT, wideProvider);
    expect(suggestions.filter(item => item.kind === 3).length).toBe(100);
    expect(suggestions.some(item => item.label === "CASE")).toBe(true);
    expect(suggestions.some(item => item.label === "COUNT")).toBe(true);
  });
});

describe("关键字大小写", () => {
  it("默认大写，配置 lower 后插入小写", async () => {
    const upper = await complete("SEL", 3);
    expect(upper.some(item => item.label === "SELECT")).toBe(true);
    const lower = await complete("SEL", 3, CONTEXT, provider, { keywordCase: "lower" });
    expect(lower.some(item => item.label === "select")).toBe(true);
    expect(lower.some(item => item.label === "SELECT")).toBe(false);
  });

  it("小写偏好不影响标识符候选", async () => {
    const text = "SELECT username AS uname FROM sys_user u GROUP BY ";
    const suggestions = await complete(text, text.length, CONTEXT, provider, { keywordCase: "lower" });
    expect(suggestions.some(item => item.label === "uname")).toBe(true);
  });
});

describe("函数伪签名", () => {
  it("按签名插入参数占位并按片段规则插入", async () => {
    const text = "SELECT CO";
    const suggestions = await complete(text, text.length);
    const count = suggestions.find(item => item.label === "COUNT");
    expect(count?.insertText).toBe("COUNT(${1:expr})");
    expect(count?.insertTextRules).toBe(4);
    expect(count?.detail).toBe("函数 · COUNT(expr)");
  });

  it("无参函数只插一对括号", async () => {
    const text = "SELECT NO";
    const suggestions = await complete(text, text.length);
    const now = suggestions.find(item => item.label === "NOW");
    expect(now?.insertText).toBe("NOW()");
  });

  it("窗口函数连 OVER 骨架一起插入", async () => {
    const text = "SELECT ROW";
    const suggestions = await complete(text, text.length, SQLSERVER_CONTEXT);
    const rowNumber = suggestions.find(item => item.label === "ROW_NUMBER");
    expect(rowNumber?.insertText).toContain("OVER");
    expect(rowNumber?.insertTextRules).toBe(4);
  });
});

describe("函数悬停说明", () => {
  it("光标停在函数名上给出签名与说明", () => {
    const model = createModel("SELECT COUNT(*) FROM sys_user");
    const hover = provideSqlHover(model, { lineNumber: 1, column: 13 });
    expect(hover?.contents[0].value).toContain("COUNT(expr)");
    expect(hover?.contents[0].value).toContain("统计行数");
    expect(hover?.range?.startColumn).toBe(8);
  });

  it("普通列名与未收录函数不给提示", () => {
    const model = createModel("SELECT username FROM sys_user");
    expect(provideSqlHover(model, { lineNumber: 1, column: 14 })).toBeNull();
    const unknown = createModel("SELECT my_func(x) FROM t");
    expect(provideSqlHover(unknown, { lineNumber: 1, column: 10 })).toBeNull();
  });
});

describe("投影别名补全与方言可见性", () => {
  it("MySQL：GROUP BY / HAVING / ORDER BY 可引用别名，WHERE 不可", async () => {
    expect(await hasLabel("SELECT username AS uname FROM sys_user u GROUP BY ", "uname")).toBe(true);
    expect(await hasLabel("SELECT username AS uname FROM sys_user u GROUP BY username HAVING ", "uname")).toBe(true);
    expect(await hasLabel("SELECT username AS uname FROM sys_user u ORDER BY ", "uname")).toBe(true);
    expect(await hasLabel("SELECT username AS uname FROM sys_user u WHERE ", "uname")).toBe(false);
  });

  it("SQL Server：只有 ORDER BY 可引用别名", async () => {
    expect(await hasLabel("SELECT username AS uname FROM sys_user u GROUP BY ", "uname", SQLSERVER_CONTEXT)).toBe(false);
    expect(await hasLabel("SELECT username AS uname FROM sys_user u ORDER BY ", "uname", SQLSERVER_CONTEXT)).toBe(true);
  });

  it("别名候选排在列候选之前", async () => {
    const text = "SELECT username AS uname FROM sys_user u ORDER BY ";
    const suggestions = await complete(text, text.length);
    const alias = suggestions.find(item => item.label === "uname");
    const column = suggestions.find(item => item.label === "username");
    expect(alias?.sortText?.startsWith("-1_")).toBe(true);
    expect(column?.sortText?.startsWith("0_")).toBe(true);
  });
});

describe("投影别名诊断口径", () => {
  it("ORDER BY 引用别名不报未知列", async () => {
    const items = await diagnose("SELECT username AS uname FROM sys_user u ORDER BY uname");
    expect(items.some(item => item.code === "unknown-column")).toBe(false);
  });

  it("按别名分组不再报缺列", async () => {
    const items = await diagnose("SELECT username AS uname FROM sys_user u GROUP BY uname");
    expect(items.some(item => item.code === "unknown-column")).toBe(false);
    expect(items.some(item => item.code === "group-by-missing-column")).toBe(false);
  });

  it("MySQL 的 WHERE 引用别名报未知列", async () => {
    const items = await diagnose("SELECT username AS uname FROM sys_user u WHERE uname = 'x'");
    expect(items.some(item => item.code === "unknown-column" && item.message.includes("uname"))).toBe(true);
  });

  it("SQL Server 的 GROUP BY 引用别名报未知列", async () => {
    const items = await diagnose(
      "SELECT username AS uname FROM sys_user u GROUP BY uname",
      SQLSERVER_CONTEXT
    );
    expect(items.some(item => item.code === "unknown-column" && item.message.includes("uname"))).toBe(true);
  });
});
