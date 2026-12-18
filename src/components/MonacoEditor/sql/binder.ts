/**
 * 语义绑定：把 FROM/JOIN/CTE/子查询解析成查询作用域，用于精确列补全与语义诊断。
 * <p>列元数据按需加载：任一关系加载失败时，作用域标记为不完整，
 * 补全仍可给出已加载的列，但诊断不会据此报"未知列"。</p>
 */

import type { SqlCte, SqlRelation, SqlStatement } from "./ast";
import type { SqlCatalog } from "./catalog";
import type { SqlColumnMeta, SqlServiceContext } from "./types";

/** 作用域内的关系 */
export interface BoundRelation {
  /** 别名（未写别名时等于表名；CTE/子查询无别名时为空） */
  alias: string;
  /** 表名（子查询/CTE 为空） */
  name?: string;
  /** 目录名 */
  catalog?: string | null;
  /** 模式名 */
  schema?: string | null;
  /** 列清单；null 表示未加载成功 */
  columns: SqlColumnMeta[] | null;
  /** 来源类型 */
  source: "table" | "cte" | "subquery";
  /** 原始 AST 节点 */
  node: SqlRelation;
}

/** 可见列 */
export interface ScopeColumn {
  /** 列名 */
  name: string;
  /** 来源展示名（别名或表名） */
  source: string;
  /** 类型名 */
  typeName?: string;
  /** 列注释 */
  remarks?: string;
  /** 来源关系 */
  relation: BoundRelation;
}

/** 查询作用域 */
export interface QueryScope {
  /** UNION 分段序号 */
  part: number;
  /** 关系列表 */
  relations: BoundRelation[];
  /** 可见列（已加载关系展开） */
  columns: ScopeColumn[];
  /** 列元数据是否完整（全部关系加载成功） */
  columnsComplete: boolean;
  /** 表清单是否可用（不可用时不报"表不存在"） */
  tablesAvailable: boolean;
  /** 表清单（用于判断表是否存在） */
  tables: string[] | null;
  /** 有歧义的列名（多表同名且未限定） */
  ambiguousColumns: Set<string>;
  /** 隐式作用域：语句未写 FROM，列来自编辑器绑定的默认表，仅用于补全不做语义校验 */
  implicit: boolean;
}

/** 空作用域 */
const emptyScope = (part: number): QueryScope => ({
  part,
  relations: [],
  columns: [],
  columnsComplete: true,
  tablesAvailable: false,
  tables: null,
  ambiguousColumns: new Set(),
  implicit: false
});

/**
 * 判断关系名与限定符是否匹配（大小写不敏感，兼容引号标识符）。
 *
 * @param relation 关系
 * @param qualifier 限定符
 * @returns 是否匹配
 */
const matchesQualifier = (relation: BoundRelation, qualifier: string): boolean =>
  relation.alias.toLowerCase() === qualifier.toLowerCase() ||
  (relation.name ? relation.name.toLowerCase() === qualifier.toLowerCase() : false);

/**
 * 在作用域中解析限定符对应的关系。
 *
 * @param scope 作用域
 * @param qualifier 限定符（别名或表名）
 * @returns 命中的关系
 */
export const resolveQualifier = (scope: QueryScope, qualifier: string): BoundRelation | undefined =>
  scope.relations.find(relation => matchesQualifier(relation, qualifier));

/**
 * 判断无需请求列元数据：表变量不是物理表；表清单已明确不含该表时请求必然失败，
 * 且会随每次编辑反复触发（未知表已由诊断单独提示）。
 * <p>表清单不可用、或显式指定其它库/模式（当前清单不适用）时仍按原路径请求。</p>
 *
 * @param relation 表引用
 * @param context 服务上下文
 * @param tables 已加载的表清单（小写；null 表示清单不可用）
 * @returns 是否跳过列请求
 */
const skipColumnLoad = (
  relation: SqlRelation,
  context: SqlServiceContext,
  tables: string[] | null
): boolean => {
  if (!relation.name) {
    return false;
  }
  if (relation.name.startsWith("@")) {
    return true;
  }
  if (!tables) {
    return false;
  }
  const foreignNamespace = Boolean(
    (relation.schema && context.schema && relation.schema.toLowerCase() !== context.schema.toLowerCase()) ||
      (relation.catalog && context.catalog && relation.catalog.toLowerCase() !== context.catalog.toLowerCase())
  );
  return !foreignNamespace && !tables.includes(relation.name.toLowerCase());
};

/**
 * 把 CTE 定义转换为作用域关系。
 *
 * @param cte CTE 定义
 * @param scope 其定义体的作用域（用于推导列类型）
 * @returns 关系
 */
const toCteRelation = (cte: SqlCte, scope: QueryScope | null): BoundRelation => {
  const columns: SqlColumnMeta[] = cte.columns.map(name => {
    const matched = scope?.columns.find(column => column.name.toLowerCase() === name.toLowerCase());
    return {
      name,
      typeName: matched?.typeName,
      remarks: matched?.remarks
    };
  });
  return {
    alias: cte.name,
    columns: columns.length ? columns : null,
    source: "cte",
    node: { usage: "from", start: cte.start, end: cte.end }
  };
};

/**
 * 绑定语句在指定 UNION 分段的作用域。
 *
 * @param statement 语句
 * @param part UNION 分段序号
 * @param context 服务上下文
 * @param catalog 元数据目录
 * @returns 查询作用域
 */
export const bindStatement = async (
  statement: SqlStatement,
  part: number,
  context: SqlServiceContext,
  catalog: SqlCatalog
): Promise<QueryScope> => {
  const relations: BoundRelation[] = [];
  const clauses = statement.clauses.filter(clause => clause.part === part);

  // CTE 先入作用域：其定义体单独绑定，用于推导输出列类型
  for (const cte of statement.ctes) {
    let innerScope: QueryScope | null = null;
    if (cte.statement) {
      innerScope = await bindStatement(cte.statement, 0, context, catalog);
    }
    relations.push(toCteRelation(cte, innerScope));
  }

  const tableRefs = clauses
    .filter(clause => clause.clause === "from")
    .flatMap(clause => clause.relations);

  // 表清单只加载一次：用于"表不存在"判断
  let tables: string[] | null = null;
  let tablesAvailable = false;

  for (const relation of tableRefs) {
    if (relation.subquery) {
      const innerScope = await bindStatement(relation.subquery, 0, context, catalog);
      relations.push({
        alias: relation.alias ?? "",
        columns: innerScope.columns.map(column => ({
          name: column.name,
          typeName: column.typeName,
          remarks: column.remarks
        })),
        source: "subquery",
        node: relation
      });
      continue;
    }
    if (!relation.name) {
      continue;
    }
    const tableMeta = await catalog.loadTables();
    if (tableMeta) {
      tablesAvailable = true;
      tables = tableMeta.map(table => table.name.toLowerCase());
    }
    const columns = skipColumnLoad(relation, context, tables)
      ? null
      : await catalog.loadColumns({
          name: relation.name,
          catalog: relation.catalog ?? context.catalog ?? null,
          schema: relation.schema ?? context.schema ?? null
        });
    relations.push({
      alias: relation.alias ?? relation.name,
      name: relation.name,
      catalog: relation.catalog ?? context.catalog ?? null,
      schema: relation.schema ?? context.schema ?? null,
      columns,
      source: "table",
      node: relation
    });
  }

  // 语句还没写任何表引用（如刚输入 SELECT DISTINCT( 时的中途态）：用编辑器已知的"当前表"补齐补全作用域
  let implicit = false;
  if (!relations.length && context.implicitTables?.length) {
    implicit = true;
    for (const ref of context.implicitTables) {
      const columns = await catalog.loadColumns({
        name: ref.name,
        catalog: ref.catalog ?? context.catalog ?? null,
        schema: ref.schema ?? context.schema ?? null
      });
      relations.push({
        alias: ref.name,
        name: ref.name,
        catalog: ref.catalog ?? context.catalog ?? null,
        schema: ref.schema ?? context.schema ?? null,
        columns,
        source: "table",
        node: { usage: "from", start: 0, end: 0 }
      });
    }
  }

  // 展开可见列并统计歧义
  const columns: ScopeColumn[] = [];
  const nameCount = new Map<string, number>();
  relations.forEach(relation => {
    (relation.columns ?? []).forEach(column => {
      columns.push({
        name: column.name,
        source: relation.alias || relation.name || "",
        typeName: column.typeName,
        remarks: column.remarks,
        relation
      });
      const key = column.name.toLowerCase();
      nameCount.set(key, (nameCount.get(key) ?? 0) + 1);
    });
  });
  const ambiguousColumns = new Set<string>();
  nameCount.forEach((count, name) => {
    if (count > 1) {
      ambiguousColumns.add(name);
    }
  });

  const columnsComplete = relations.every(relation => relation.columns !== null);

  return {
    part,
    relations,
    columns,
    columnsComplete,
    tablesAvailable,
    tables,
    ambiguousColumns,
    implicit
  };
};

/**
 * 绑定语句时若没有任何关系，返回空作用域（避免调用方判空）。
 *
 * @param part 分段序号
 * @returns 空作用域
 */
export const emptyQueryScope = emptyScope;
