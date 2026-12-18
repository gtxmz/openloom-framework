import { beforeEach, describe, expect, it, vi } from "vitest";
import { SqlCatalog } from "../catalog";
import { provideSqlCompletions } from "../completion";
import { locateSqlError, provideSqlDiagnostics } from "../diagnostics";
import { scanSqlStatements } from "../statementScanner";
import type { SqlCatalogProvider, SqlServiceContext, SqlTextModel, SqlTextPosition } from "../types";

/** 默认上下文：MySQL */
const CONTEXT: SqlServiceContext = { dbType: "MYSQL", catalog: "openloom", schema: null };

/** 元数据：sys_user / sys_dept 两张表 */
const provider: SqlCatalogProvider = {
  namespaces: async () => [{ name: "openloom", catalog: "openloom", schema: null }],
  tables: async () => [
    { name: "sys_user", comment: "用户", tableType: "TABLE" },
    { name: "sys_dept", comment: "部门", tableType: "TABLE" },
    { name: "work_record", comment: "工单", tableType: "TABLE" },
    { name: "v_user", comment: "用户视图", tableType: "VIEW" }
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
  },
  relations: async table => {
    if (table.name.toLowerCase() === "sys_user") {
      return [{ name: "fk_user_dept", column: "dept_id", refTable: "sys_dept", refColumn: "id" }];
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
 * @returns 候选 label 列表
 */
const completeAt = async (
  text: string,
  cursorOffset: number,
  context: SqlServiceContext = CONTEXT,
  catalogProvider: SqlCatalogProvider = provider
): Promise<string[]> => {
  const model = createModel(text);
  const result = await provideSqlCompletions(model, model.getPositionAt(cursorOffset), {
    context,
    catalog: new SqlCatalog(catalogProvider),
    quote: name => name,
    qualify: name => name
  });
  return result.suggestions.map(item => item.label);
};

/**
 * 校验整段文本。
 *
 * @param text 全文
 * @param cursorOffset 光标偏移
 * @param context 上下文
 * @param catalogProvider 元数据
 * @returns 诊断列表
 */
const diagnose = async (
  text: string,
  cursorOffset?: number,
  context: SqlServiceContext = CONTEXT,
  catalogProvider: SqlCatalogProvider = provider
) => {
  return provideSqlDiagnostics(text, {
    context,
    catalog: new SqlCatalog(catalogProvider),
    cursorOffset
  });
};

describe("SQL 补全作用域", () => {
  beforeEach(() => {
    // 每个用例独立元数据缓存
  });

  it("DISTINCT( 内输入 i 给列/函数，不给语句与连接关键字", async () => {
    const text = "SELECT DISTINCT(i) FROM sys_user";
    const labels = await completeAt(text, "SELECT DISTINCT(i".length);
    expect(labels).toContain("id");
    ["INDEX", "INSERT", "INTO", "INNER", "IS", "IN"].forEach(keyword => {
      expect(labels).not.toContain(keyword);
    });
  });

  it("DISTINCT( 内还没写 FROM 时只给函数与表达式关键字，不给表", async () => {
    const text = "SELECT DISTINCT(i";
    const labels = await completeAt(text, text.length);
    expect(labels).toContain("IF");
    // 表达式位置不可能填表：表名一律不出现
    expect(labels).not.toContain("sys_user");
    expect(labels).not.toContain("v_user");
    // 前缀优先过滤：不以 i 开头的候选（含子词命中）不出现
    expect(labels).not.toContain("LAST_INSERT_ID");
    expect(labels).not.toContain("COUNT");
  });

  it("语句还没写 FROM 时用标签页绑定的表给列（隐式作用域）", async () => {
    const implicitContext: SqlServiceContext = {
      ...CONTEXT,
      implicitTables: [{ name: "sys_user", catalog: "openloom", schema: null }]
    };
    const text = "SELECT DISTINCT(";
    const labels = await completeAt(text, text.length, implicitContext);
    expect(labels).toContain("id");
    expect(labels).toContain("username");
    expect(labels).toContain("dept_id");
    // 表达式位置仍然不给表名
    expect(labels).not.toContain("sys_user");
  });

  it("隐式作用域只服务补全，不参与列校验", async () => {
    const implicitContext: SqlServiceContext = {
      ...CONTEXT,
      implicitTables: [{ name: "sys_user", catalog: "openloom", schema: null }]
    };
    const items = await diagnose("SELECT nope", undefined, implicitContext);
    expect(items.some(item => item.code === "unknown-column")).toBe(false);
  });

  it("表引用之后的空白只给子句关键字，不再给列或表", async () => {
    const text = "SELECT * FROM sys_user ";
    const labels = await completeAt(text, text.length);
    expect(labels).toContain("WHERE");
    expect(labels).not.toContain("username");
    expect(labels).not.toContain("sys_dept");
  });

  it("FROM 位于光标之后时仍能给出列", async () => {
    const text = "SELECT username FROM sys_user";
    const labels = await completeAt(text, "SELECT use".length);
    expect(labels).toContain("username");
  });

  it("别名限定只给该表的列", async () => {
    const text = "SELECT u. FROM sys_user u";
    const labels = await completeAt(text, "SELECT u.".length);
    expect(labels).toContain("id");
    expect(labels).toContain("username");
    expect(labels).not.toContain("name");
  });

  it("表达式位置输入 t 给出全部表别名，别名限定后不再重复给", async () => {
    const text = "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ON t1.dept_id = t2.id ORDER BY t";
    const labels = await completeAt(text, text.length);
    expect(labels).toContain("t1");
    expect(labels).toContain("t2");
    // 别名内部（t1.）只给该表列，不再把 t1 本身作为候选
    const qualified = await completeAt("SELECT t1. FROM sys_user t1", "SELECT t1.".length);
    expect(qualified).not.toContain("t1");
  });

  it("别名候选的插入文本带点，选中后可继续选列", async () => {
    const text = "SELECT * FROM sys_user t1 ORDER BY t";
    const model = createModel(text);
    const result = await provideSqlCompletions(model, model.getPositionAt(text.length), {
      context: CONTEXT,
      catalog: new SqlCatalog(provider),
      quote: (name: string) => name
    });
    const alias = result.suggestions.find(item => item.label === "t1");
    expect(alias?.insertText).toBe("t1.");
    expect(alias?.kind).toBe(4);
  });

  it("列候选排在关键字之前（sortText 分组）", async () => {
    const text = "SELECT  FROM sys_user";
    const model = createModel(text);
    const result = await provideSqlCompletions(model, { lineNumber: 1, column: 8 }, {
      context: CONTEXT,
      catalog: new SqlCatalog(provider),
      quote: name => name
    });
    const column = result.suggestions.find(item => item.label === "id");
    const keyword = result.suggestions.find(item => item.label === "CASE");
    expect(column?.sortText?.startsWith("0")).toBe(true);
    expect(keyword?.sortText?.startsWith("3")).toBe(true);
    // 表达式位置不给表
    expect(result.suggestions.some(item => item.label === "sys_dept")).toBe(false);
  });

  it("表名后换行输入 w 给 WHERE，不把 w 当别名去给表", async () => {
    const text = "SELECT * FROM sys_user\nw";
    const labels = await completeAt(text, text.length);
    expect(labels).toContain("WHERE");
    expect(labels).not.toContain("work_record");
  });

  it("星号投影后输入 f 给出 FROM（* 与 t.* 都算表达式写完）", async () => {
    const plain = await completeAt("SELECT * f", "SELECT * f".length);
    expect(plain).toContain("FROM");
    const qualified = await completeAt("SELECT t.* f", "SELECT t.* f".length);
    expect(qualified).toContain("FROM");
    const multi = await completeAt("SELECT id, * fr", "SELECT id, * fr".length);
    expect(multi).toContain("FROM");
  });

  it("乘法中间态不把 FROM 当后继（星号是运算符而非投影）", async () => {
    const labels = await completeAt("SELECT id * f", "SELECT id * f".length);
    expect(labels).not.toContain("FROM");
    expect(labels).toContain("FIND_IN_SET");
  });

  it("表位置给表与视图", async () => {
    const text = "SELECT * FROM ";
    const labels = await completeAt(text, text.length);
    expect(labels).toContain("sys_user");
    expect(labels).toContain("v_user");
  });

  it("ON 条件之后输入 l 给出 LEFT/LIMIT，可以继续连接下一张表", async () => {
    const text = "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ON t1.id = t2.id\nl";
    const labels = await completeAt(text, text.length);
    expect(labels).toContain("LEFT");
    expect(labels).toContain("LIMIT");
    expect(labels).toContain("LIKE");
  });

  it("LEFT 之后只给 JOIN/OUTER 续写", async () => {
    const text = "SELECT * FROM sys_user t1 LEFT ";
    const labels = await completeAt(text, text.length);
    expect(labels).toContain("JOIN");
    expect(labels).toContain("OUTER");
    expect(labels).not.toContain("WHERE");
    expect(labels).not.toContain("username");
  });

  it("WHERE 条件之后不再给 JOIN（语法非法）", async () => {
    const text = "SELECT * FROM sys_user WHERE id = 1 ";
    const labels = await completeAt(text, text.length);
    expect(labels).toContain("ORDER");
    expect(labels).toContain("LIMIT");
    expect(labels).not.toContain("JOIN");
    expect(labels).not.toContain("LEFT");
  });

  it("FROM 之后不再给写操作与 DDL 关键字", async () => {
    const text = "SELECT * FROM sys_user ";
    const labels = await completeAt(text, text.length);
    expect(labels).toContain("JOIN");
    expect(labels).toContain("WHERE");
    ["VALUES", "SET", "ADD", "COLUMN", "INDEX"].forEach(keyword => {
      expect(labels).not.toContain(keyword);
    });
  });

  it("GROUP 之后给 BY 续写，ORDER 之后给 BY 续写", async () => {
    const grouped = await completeAt("SELECT * FROM sys_user GROUP ", "SELECT * FROM sys_user GROUP ".length);
    expect(grouped).toContain("BY");
    expect(grouped).not.toContain("JOIN");
    const ordered = await completeAt("SELECT * FROM sys_user ORDER ", "SELECT * FROM sys_user ORDER ".length);
    expect(ordered).toContain("BY");
  });

  it("JOIN 的表引用之后给 ON/USING，UNION 之后给 SELECT", async () => {
    const joined = await completeAt(
      "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ",
      "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ".length
    );
    expect(joined).toContain("ON");
    expect(joined).toContain("USING");
    expect(joined).not.toContain("username");
    const unioned = await completeAt("SELECT id FROM sys_user UNION ", "SELECT id FROM sys_user UNION ".length);
    expect(unioned).toContain("SELECT");
    expect(unioned).toContain("ALL");
  });

  it("括号内的表达式之后不接子句关键字", async () => {
    const text = "SELECT (id ";
    const labels = await completeAt(text, text.length);
    expect(labels).toContain("LIKE");
    expect(labels).not.toContain("FROM");
    expect(labels).not.toContain("JOIN");
  });
});

describe("SQL 补全位置矩阵（穷举中途态）", () => {
  /** 各类典型语法的中途态样本：每个字符位置取一次补全，校验位置不变量 */
  const SCRIPTS = [
    [
      "SELECT t1.id, t2.name",
      "FROM sys_user t1",
      "LEFT JOIN sys_dept t2 ON t1.dept_id = t2.id",
      "WHERE t1.id > 1",
      "GROUP BY t2.name",
      "HAVING COUNT(*) > 1",
      "ORDER BY t1.id"
    ].join("\n"),
    "SELECT DISTINCT(id) FROM sys_user",
    "SELECT * FROM `openloom`.`sys_user`\nw",
    "SELECT (SELECT MAX(id) FROM sys_user) AS m FROM sys_dept",
    "UPDATE sys_user SET username = 'a' WHERE id = 1",
    "INSERT INTO sys_dept (id, name) VALUES (1, 'x')"
  ];

  const TABLE_NAMES = ["sys_user", "sys_dept", "work_record", "v_user"];
  const CLAUSE_KEYWORDS = ["FROM", "WHERE", "JOIN", "LEFT", "INNER", "GROUP", "ORDER", "HAVING", "UNION", "LIMIT"];

  /**
   * 计算光标前的括号深度。
   *
   * @param text 全文
   * @param offset 光标偏移
   * @returns 深度
   */
  const depthAt = (text: string, offset: number): number => {
    let depth = 0;
    for (let index = 0; index < offset; index++) {
      if (text[index] === "(") {
        depth++;
      } else if (text[index] === ")") {
        depth = Math.max(0, depth - 1);
      }
    }
    return depth;
  };

  /**
   * 取光标所在的子句（按光标前最近出现的关键字近似）。
   *
   * @param text 全文
   * @param offset 光标偏移
   * @returns 子句名
   */
  const clauseAt = (text: string, offset: number): string => {
    const head = text.slice(0, offset).toUpperCase();
    const marks: [string, string][] = [
      ["SELECT", "select"],
      ["FROM", "from"],
      ["JOIN", "join"],
      ["ON", "on"],
      ["WHERE", "where"],
      ["GROUP BY", "groupBy"],
      ["HAVING", "having"],
      ["ORDER BY", "orderBy"]
    ];
    let best = "";
    let bestIndex = -1;
    marks.forEach(([token, name]) => {
      const index = head.lastIndexOf(token);
      if (index > bestIndex) {
        bestIndex = index;
        best = name;
      }
    });
    return best;
  };

  it("每个光标位置都不抛异常，且不给出非法候选", async () => {
    for (const script of SCRIPTS) {
      for (let offset = 0; offset <= script.length; offset++) {
        const where = `script=${JSON.stringify(script.slice(0, 16))}… offset=${offset} 前文=${JSON.stringify(
          script.slice(Math.max(0, offset - 12), offset)
        )}`;
        const labels = await completeAt(script, offset);

        // 括号内不能接子句关键字（DISTINCT(... / COUNT(... / 子查询参数）
        if (depthAt(script, offset) > 0) {
          CLAUSE_KEYWORDS.forEach(keyword => expect(labels, where).not.toContain(keyword));
        }

        // WHERE 之后不能再 JOIN（语法非法）
        if (clauseAt(script, offset) === "where") {
          ["JOIN", "LEFT", "INNER", "RIGHT"].forEach(keyword => expect(labels, where).not.toContain(keyword));
        }

        // 表达式位置不给表名
        const expressionClauses = ["select", "where", "on", "groupBy", "having", "orderBy"];
        if (expressionClauses.includes(clauseAt(script, offset)) && depthAt(script, offset) === 0) {
          TABLE_NAMES.forEach(name => expect(labels, where).not.toContain(name));
        }

        // 已输入前缀必须被命中：存在前缀时不允许出现不以它开头的候选
        const prefix = /[\w$]*$/.exec(script.slice(0, offset))?.[0] ?? "";
        if (prefix) {
          labels.forEach(label =>
            expect(label.toLowerCase().startsWith(prefix.toLowerCase()), `${where} label=${label}`).toBe(true)
          );
        }
      }
    }
  });
});

describe("JOIN 关联条件推导", () => {
  it("ON 位置按外键给出整条连接条件，并排在最前", async () => {
    const text = "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ON ";
    const model = createModel(text);
    const result = await provideSqlCompletions(model, model.getPositionAt(text.length), {
      context: CONTEXT,
      catalog: new SqlCatalog(provider),
      quote: name => name
    });
    const hit = result.suggestions.find(item => item.label === "t1.dept_id = t2.id");
    expect(hit).toBeDefined();
    expect(hit?.insertText).toBe("t1.dept_id = t2.id");
    expect(hit?.detail).toContain("sys_dept");
    const sorted = [...result.suggestions].sort((left, right) => (left.sortText ?? "").localeCompare(right.sortText ?? ""));
    expect(sorted[0]?.label).toBe("t1.dept_id = t2.id");
  });

  it("JOIN 表引用之后就给外键条件（还没写 ON）", async () => {
    const text = "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ";
    const labels = await completeAt(text, text.length);
    expect(labels).toContain("t1.dept_id = t2.id");
  });

  it("已输入限定符时不给整条条件（避免干扰选列）", async () => {
    const text = "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ON t1.";
    const labels = await completeAt(text, text.length);
    expect(labels).toContain("dept_id");
    expect(labels).not.toContain("t1.dept_id = t2.id");
  });

  it("外键目标表不在作用域内时不给条件", async () => {
    const text = "SELECT * FROM work_record w JOIN sys_dept d ON ";
    const labels = await completeAt(text, text.length);
    expect(labels.filter(label => label.includes(" = "))).toEqual([]);
  });

  it("写 JOIN 时把外键能连上的表排到最前", async () => {
    const text = "SELECT * FROM sys_user u JOIN ";
    const model = createModel(text);
    const result = await provideSqlCompletions(model, model.getPositionAt(text.length), {
      context: CONTEXT,
      catalog: new SqlCatalog(provider),
      quote: name => name,
      qualify: name => name
    });
    const dept = result.suggestions.find(item => item.label === "sys_dept");
    const view = result.suggestions.find(item => item.label === "v_user");
    expect(dept?.detail).toContain("外键");
    expect((dept?.sortText ?? "").localeCompare(view?.sortText ?? "")).toBeLessThan(0);
  });
});

describe("缩写片段", () => {
  it("语句起始给出 sel 片段并按片段规则插入", async () => {
    const model = createModel("");
    const result = await provideSqlCompletions(model, { lineNumber: 1, column: 1 }, {
      context: CONTEXT,
      catalog: new SqlCatalog(provider),
      quote: name => name
    });
    const hit = result.suggestions.find(item => item.label === "sel");
    expect(hit?.insertTextRules).toBe(4);
    expect(hit?.insertText).toContain("SELECT");
    expect(hit?.insertText).toContain("${1:");
  });

  it("输入前缀 se 时片段被严格前缀命中", async () => {
    const labels = await completeAt("se", 2);
    expect(labels).toContain("sel");
    labels.forEach(label => expect(label.toLowerCase().startsWith("se")).toBe(true));
  });

  it("表达式位置只给表达式片段", async () => {
    const labels = await completeAt("SELECT  FROM sys_user", "SELECT ".length);
    expect(labels).toContain("cw");
    expect(labels).not.toContain("sel");
  });
});

describe("候选截断与不完整标记", () => {
  // 600 张表：前 500 张 cciat_* 占满上限，wf_* 全部落在截断范围之外
  const manyTables: SqlCatalogProvider = {
    ...provider,
    tables: async () => [
      ...Array.from({ length: 500 }, (_, index) => ({
        name: `cciat_table_${String(index).padStart(3, "0")}`,
        tableType: "TABLE"
      })),
      ...Array.from({ length: 100 }, (_, index) => ({
        name: `wf_order_${String(index).padStart(3, "0")}`,
        tableType: "TABLE"
      }))
    ]
  };

  it("表清单超上限时标记不完整，Monaco 据此在每次键入时重新请求", async () => {
    const text = "SELECT * FROM ";
    const model = createModel(text);
    const result = await provideSqlCompletions(model, model.getPositionAt(text.length), {
      context: CONTEXT,
      catalog: new SqlCatalog(manyTables),
      quote: name => name
    });
    expect(result.suggestions).toHaveLength(500);
    expect(result.incomplete).toBe(true);
  });

  it("带前缀重新请求时在全量清单上过滤，能命中截断范围外的表", async () => {
    const text = "SELECT * FROM wf";
    const model = createModel(text);
    const result = await provideSqlCompletions(model, model.getPositionAt(text.length), {
      context: CONTEXT,
      catalog: new SqlCatalog(manyTables),
      quote: name => name
    });
    expect(result.suggestions.length).toBe(100);
    expect(result.suggestions.every(item => item.label.toLowerCase().startsWith("wf"))).toBe(true);
    expect(result.incomplete).toBe(false);
  });
});

describe("上下文排序与使用记忆", () => {
  it("使用频次高的表排在前面", async () => {
    const text = "SELECT * FROM ";
    const model = createModel(text);
    const result = await provideSqlCompletions(model, model.getPositionAt(text.length), {
      context: CONTEXT,
      catalog: new SqlCatalog(provider),
      quote: name => name,
      rank: (kind, label) => (kind === "table" && label === "sys_dept" ? 5 : 0)
    });
    const dept = result.suggestions.find(item => item.label === "sys_dept");
    const user = result.suggestions.find(item => item.label === "sys_user");
    expect((dept?.sortText ?? "").localeCompare(user?.sortText ?? "")).toBeLessThan(0);
  });

  it("语句中已出现的表自动上浮", async () => {
    const text = "SELECT sys_user.id FROM ";
    const model = createModel(text);
    const result = await provideSqlCompletions(model, model.getPositionAt(text.length), {
      context: CONTEXT,
      catalog: new SqlCatalog(provider),
      quote: name => name
    });
    const user = result.suggestions.find(item => item.label === "sys_user");
    const view = result.suggestions.find(item => item.label === "v_user");
    expect((user?.sortText ?? "").localeCompare(view?.sortText ?? "")).toBeLessThan(0);
  });

  it("列候选同样参与频次排序", async () => {
    const text = "SELECT  FROM sys_user";
    const model = createModel(text);
    const result = await provideSqlCompletions(model, { lineNumber: 1, column: 8 }, {
      context: CONTEXT,
      catalog: new SqlCatalog(provider),
      quote: name => name,
      rank: (kind, label) => (kind === "column" && label === "username" ? 4 : 0)
    });
    const username = result.suggestions.find(item => item.label === "username");
    const id = result.suggestions.find(item => item.label === "id");
    expect((username?.sortText ?? "").localeCompare(id?.sortText ?? "")).toBeLessThan(0);
  });
});

describe("语义级检查", () => {
  it("JOIN 缺少连接条件给出告警", async () => {
    const items = await diagnose("SELECT * FROM sys_user u JOIN sys_dept d");
    expect(items.some(item => item.code === "join-without-condition" && item.severity === "warning")).toBe(true);
  });

  it("写了 ON 条件不报", async () => {
    const items = await diagnose("SELECT * FROM sys_user u JOIN sys_dept d ON u.id = d.id");
    expect(items.some(item => item.code === "join-without-condition")).toBe(false);
  });

  it("CROSS JOIN 不报缺少条件", async () => {
    const items = await diagnose("SELECT * FROM sys_user u CROSS JOIN sys_dept d");
    expect(items.some(item => item.code === "join-without-condition")).toBe(false);
  });

  it("别名已定义但未使用给出告警", async () => {
    const items = await diagnose("SELECT id FROM sys_user u");
    expect(items.some(item => item.code === "unused-alias" && item.severity === "warning")).toBe(true);
  });

  it("别名被限定引用时不报", async () => {
    const items = await diagnose("SELECT u.id FROM sys_user u");
    expect(items.some(item => item.code === "unused-alias")).toBe(false);
  });

  it("未限定 * 时不报未使用别名", async () => {
    const items = await diagnose("SELECT * FROM sys_user u");
    expect(items.some(item => item.code === "unused-alias")).toBe(false);
  });

  it("GROUP BY 缺少选择列给出告警", async () => {
    const items = await diagnose("SELECT dept_id, username, COUNT(*) FROM sys_user GROUP BY dept_id");
    expect(items.some(item => item.code === "group-by-missing-column" && item.severity === "warning")).toBe(true);
  });

  it("选择列都在 GROUP BY 中不报", async () => {
    const items = await diagnose("SELECT dept_id, COUNT(*) FROM sys_user GROUP BY dept_id");
    expect(items.some(item => item.code === "group-by-missing-column")).toBe(false);
  });

  it("聚合函数不参与缺列检查", async () => {
    const items = await diagnose("SELECT COUNT(*), MAX(id) FROM sys_user GROUP BY dept_id");
    expect(items.some(item => item.code === "group-by-missing-column")).toBe(false);
  });
});

describe("SQL 诊断", () => {
  it("光标处的未闭合括号不报错，光标离开后报错", async () => {
    const text = "SELECT (1 + ";
    const silent = await diagnose(text, text.length);
    expect(silent.some(item => item.code === "unclosed-paren")).toBe(false);
    const reported = await diagnose(text, 0);
    expect(reported.some(item => item.code === "unclosed-paren")).toBe(true);
  });

  it("未知列给出接近项提示", async () => {
    const items = await diagnose("SELECT usernme FROM sys_user");
    const hit = items.find(item => item.code === "unknown-column");
    expect(hit?.message).toContain("username");
  });

  it("未知表给出接近项提示", async () => {
    const items = await diagnose("SELECT * FROM sys_usr");
    const hit = items.find(item => item.code === "unknown-table");
    expect(hit?.message).toContain("sys_user");
  });

  it("正常列与关键字同名不误报", async () => {
    const items = await diagnose("SELECT COUNT(*) FROM sys_user");
    expect(items.some(item => item.code === "unknown-column")).toBe(false);
  });

  it("多表同名列给出歧义告警", async () => {
    const items = await diagnose("SELECT id FROM sys_user u JOIN sys_dept d ON u.id = d.id");
    expect(items.some(item => item.code === "ambiguous-column" && item.severity === "warning")).toBe(true);
  });

  it("元数据不可用时不报未知表/未知列", async () => {
    const brokenProvider: SqlCatalogProvider = {
      namespaces: async () => {
        throw new Error("offline");
      },
      tables: async () => {
        throw new Error("offline");
      },
      columns: async () => {
        throw new Error("offline");
      }
    };
    const items = await diagnose("SELECT nothing FROM whatever", 0, CONTEXT, brokenProvider);
    expect(items.some(item => item.code === "unknown-column" || item.code === "unknown-table")).toBe(false);
  });

  it("表清单已明确不含该表时不再请求列元数据，只报未知表", async () => {
    const columns = vi.fn(async () => []);
    const items = await diagnose("SELECT * FROM 表名 WHERE comp_id = 1", 0, CONTEXT, { ...provider, columns });
    expect(columns).not.toHaveBeenCalled();
    const hit = items.find(item => item.code === "unknown-table");
    expect(hit?.message).toContain("表名");
  });

  it("表清单不可用时仍按原路径请求列元数据", async () => {
    const columns = vi.fn(async () => [{ name: "id", typeName: "bigint" }]);
    const items = await diagnose("SELECT id FROM 表名", 0, CONTEXT, {
      ...provider,
      tables: async () => {
        throw new Error("offline");
      },
      columns
    });
    expect(columns).toHaveBeenCalled();
    expect(items.some(item => item.code === "unknown-table")).toBe(false);
  });

  it("表变量不是物理表，不请求列元数据", async () => {
    const columns = vi.fn(async () => []);
    await diagnose("SELECT * FROM @t", 0, { dbType: "SQLSERVER" }, { ...provider, columns });
    expect(columns).not.toHaveBeenCalled();
  });

  it("别名未定义时报错", async () => {
    const items = await diagnose("SELECT x.id FROM sys_user u");
    expect(items.some(item => item.code === "unknown-alias")).toBe(true);
  });

  it("方言不兼容的函数给出告警", async () => {
    const items = await diagnose(
      "SELECT IF(id = 1, 1, 0) FROM sys_user",
      0,
      { dbType: "POSTGRESQL", catalog: "openloom", schema: "public" }
    );
    expect(items.some(item => item.code === "foreign-function" && item.severity === "warning")).toBe(true);
  });
});

describe("批处理与控制流语句", () => {
  /** SQL Server 上下文 */
  const SQLSERVER: SqlServiceContext = { dbType: "SQLSERVER" };

  it("DECLARE 声明后使用变量不产生告警", async () => {
    const items = await diagnose("DECLARE @X VARCHAR(1) = '1';\nSELECT @X", 0, SQLSERVER);
    expect(items).toEqual([]);
  });

  it("表变量声明、写入与查询不产生告警", async () => {
    const text = "DECLARE @T TABLE (id INT);\nINSERT INTO @T VALUES (1);\nSELECT * FROM @T";
    expect(await diagnose(text, 0, SQLSERVER)).toEqual([]);
  });

  it("IF...BEGIN...END 块内分号不拆句且不报无法识别", async () => {
    const text = "IF @x = 1 BEGIN UPDATE t SET a = 1; DELETE FROM t2; END;";
    expect(await diagnose(text, 0, SQLSERVER)).toEqual([]);
    expect(scanSqlStatements(`${text}\nSELECT 1`).map(range => range.text)).toEqual([
      "IF @x = 1 BEGIN UPDATE t SET a = 1; DELETE FROM t2; END",
      "SELECT 1"
    ]);
  });

  it("控制流、过程调用与事务控制语句不报无法识别", async () => {
    for (const sql of [
      "GO",
      "EXEC dbo.p_run @x",
      "COMMIT",
      "ROLLBACK",
      "BEGIN TRANSACTION",
      "PRINT 'done'",
      "RETURN 0",
      "WAITFOR DELAY '00:00:01'"
    ]) {
      const items = await diagnose(sql, 0, SQLSERVER);
      expect(items.some(item => item.code === "unexpected-token"), sql).toBe(false);
    }
  });

  it("事务批次按分号拆分，CASE...END 内的分号不拆", async () => {
    expect(scanSqlStatements("BEGIN TRANSACTION;\nUPDATE t SET a = 1;\nCOMMIT;").map(range => range.text)).toEqual([
      "BEGIN TRANSACTION",
      "UPDATE t SET a = 1",
      "COMMIT"
    ]);
    expect(scanSqlStatements("BEGIN; SELECT 1;").map(range => range.text)).toEqual(["BEGIN", "SELECT 1"]);
    expect(scanSqlStatements("SELECT CASE WHEN a = 1 THEN 2 ELSE 3 END AS x FROM t;\nSELECT 2")).toHaveLength(2);
  });

  it("存储过程体内部的语句不拆散", () => {
    expect(
      scanSqlStatements("CREATE PROCEDURE p() BEGIN UPDATE t SET a = 1; DELETE FROM t2; END").map(range => range.text)
    ).toEqual(["CREATE PROCEDURE p() BEGIN UPDATE t SET a = 1; DELETE FROM t2; END"]);
  });

  it("有 FROM 的查询中变量不按未知列报错", async () => {
    const items = await diagnose("SELECT @x, username FROM sys_user", 0, SQLSERVER);
    expect(items.some(item => item.code === "unknown-column")).toBe(false);
  });

  it("Oracle 匿名块整段作为一条语句且不报无法识别", async () => {
    const text = "DECLARE v NUMBER; BEGIN SELECT 1 INTO v FROM dual; END;";
    const items = await diagnose(text, 0, { dbType: "ORACLE" });
    expect(items.some(item => item.code === "unexpected-token")).toBe(false);
  });
});

describe("执行错误回填定位", () => {
  it("MySQL 未知列定位到标识符", () => {
    const text = "SELECT usernmae FROM sys_user";
    const location = locateSqlError(text, "Unknown column 'usernmae' in 'field list'", "MYSQL");
    expect(location).toEqual({
      startLineNumber: 1,
      startColumn: 8,
      endLineNumber: 1,
      endColumn: 16
    });
  });

  it("PostgreSQL 未知关系定位到表名", () => {
    const text = "SELECT * FROM sys_user";
    const location = locateSqlError(text, 'relation "sys_user" does not exist', "POSTGRESQL");
    expect(location?.startColumn).toBe(15);
  });

  it("无法识别的消息不产生定位", () => {
    expect(locateSqlError("SELECT 1", "connection timeout", "MYSQL")).toBeNull();
  });
});
