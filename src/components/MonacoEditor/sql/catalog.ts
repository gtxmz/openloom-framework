/**
 * 元数据目录：把元数据提供者包装成"可失败"的查询，并对单次请求内的重复访问做缓存。
 * <p>加载失败返回 null 而不是抛异常：语义校验据此判定"元数据不可用"，
 * 从而跳过未知表/未知列诊断，避免离线或权限不足时误报。</p>
 */

import type {
  SqlCatalogProvider,
  SqlColumnMeta,
  SqlForeignKeyMeta,
  SqlNamespace,
  SqlTableMeta,
  SqlTableRef
} from "./types";

/** 元数据目录 */
export class SqlCatalog {
  /** 元数据来源 */
  private readonly provider: SqlCatalogProvider;
  /** 命名空间缓存 */
  private namespacesPromise?: Promise<SqlNamespace[] | null>;
  /** 表清单缓存（键：目录/模式） */
  private readonly tablesPromises = new Map<string, Promise<SqlTableMeta[] | null>>();
  /** 列清单缓存（键：目录/模式/表名小写） */
  private readonly columnsPromises = new Map<string, Promise<SqlColumnMeta[] | null>>();
  /** 外键清单缓存（键：目录/模式/表名小写） */
  private readonly relationsPromises = new Map<string, Promise<SqlForeignKeyMeta[] | null>>();

  constructor(provider: SqlCatalogProvider) {
    this.provider = provider;
  }

  /**
   * 加载库/模式清单。
   *
   * @returns 清单；加载失败返回 null
   */
  loadNamespaces(): Promise<SqlNamespace[] | null> {
    if (!this.namespacesPromise) {
      this.namespacesPromise = this.provider.namespaces().catch(() => null);
    }
    return this.namespacesPromise;
  }

  /**
   * 加载指定命名空间下的表清单。
   *
   * @param namespace 命名空间；不传表示当前上下文
   * @returns 表清单；加载失败返回 null
   */
  loadTables(namespace?: SqlNamespace | null): Promise<SqlTableMeta[] | null> {
    const key = namespace ? `${namespace.catalog ?? ""}|${namespace.schema ?? ""}|${namespace.name}` : "";
    let cached = this.tablesPromises.get(key);
    if (!cached) {
      cached = this.provider.tables(namespace).catch(() => null);
      this.tablesPromises.set(key, cached);
    }
    return cached;
  }

  /**
   * 加载指定表的列清单。
   *
   * @param table 表引用
   * @returns 列清单；加载失败返回 null
   */
  loadColumns(table: SqlTableRef): Promise<SqlColumnMeta[] | null> {
    const key = `${table.catalog ?? ""}|${table.schema ?? ""}|${table.name.toLowerCase()}`;
    let cached = this.columnsPromises.get(key);
    if (!cached) {
      cached = this.provider.columns(table).catch(() => null);
      this.columnsPromises.set(key, cached);
    }
    return cached;
  }

  /**
   * 加载指定表的外键清单；提供者未实现外键能力时返回 null。
   *
   * @param table 表引用
   * @returns 外键清单；不支持或加载失败返回 null
   */
  loadRelations(table: SqlTableRef): Promise<SqlForeignKeyMeta[] | null> {
    if (!this.provider.relations) {
      return Promise.resolve(null);
    }
    const key = `${table.catalog ?? ""}|${table.schema ?? ""}|${table.name.toLowerCase()}`;
    let cached = this.relationsPromises.get(key);
    if (!cached) {
      cached = this.provider.relations(table).catch(() => null);
      this.relationsPromises.set(key, cached);
    }
    return cached;
  }
}
