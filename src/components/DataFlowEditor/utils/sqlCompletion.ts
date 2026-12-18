import * as monaco from "@/components/MonacoEditor/monaco";
import type { CompletionProviderConfig, DiagnosticsProviderConfig } from "@/components/MonacoEditor/index.vue";
import {
  createSqlLanguageService,
  maskTemplateParams,
  provideTemplateParams,
  type SqlCatalogProvider,
  type SqlLanguageService,
  type SqlTextModel,
  type TemplateParamRoot
} from "@/components/MonacoEditor/sql";
import { dataFlow } from "@/api/modules/system/dataFlow";

/** 表/视图清单会话缓存（键=数据源名，空=默认数据源） */
const tablesCache = new Map<string, Promise<DataFlowTableMeta[]>>();

/** 字段清单会话缓存（键=数据源名.表名小写） */
const columnsCache = new Map<string, Promise<DataFlowColumnMeta[]>>();

/** 按数据源 + 数据库类型缓存的语言服务（切换数据源时重建） */
const serviceCache = new Map<string, SqlLanguageService>();

/**
 * 清空表/字段补全缓存（数据源元数据变化或需要强制刷新时调用）。
 */
export const clearDataFlowSqlCache = () => {
  tablesCache.clear();
  columnsCache.clear();
  serviceCache.forEach(service => service.clearCache());
  serviceCache.clear();
};

const loadTables = (dsName?: string): Promise<DataFlowTableMeta[]> => {
  const key = dsName || "";
  let cached = tablesCache.get(key);
  if (!cached) {
    // 补全/诊断在输入过程中触发，元数据失败不应打断编辑（不弹全局错误）
    const request = dataFlow()
      .metaTables({ dsName })
      .then(res => res.data || [])
      .catch(() => {
        tablesCache.delete(key);
        return [] as DataFlowTableMeta[];
      });
    tablesCache.set(key, request);
    cached = request;
  }
  return cached;
};

const loadColumns = (dsName: string | undefined, table: string): Promise<DataFlowColumnMeta[]> => {
  const key = (dsName || "") + "." + table.toLowerCase();
  let cached = columnsCache.get(key);
  if (!cached) {
    const request = dataFlow()
      .metaColumns({ dsName, table })
      .then(res => res.data || [])
      .catch(() => {
        columnsCache.delete(key);
        return [] as DataFlowColumnMeta[];
      });
    columnsCache.set(key, request);
    cached = request;
  }
  return cached;
};

/** 元数据提供者：数据处理流按数据源默认命名空间取表/列（与动态接口同口径） */
const createCatalogProvider = (dsNameGetter: () => string | undefined): SqlCatalogProvider => ({
  namespaces: async () => [],
  tables: async () => {
    const tables = await loadTables(dsNameGetter());
    return tables.map(table => ({ name: table.name, comment: table.comment, tableType: table.tableType }));
  },
  columns: async table => {
    const columns = await loadColumns(dsNameGetter(), table.name);
    return columns.map(column => ({ name: column.name, typeName: column.typeName, remarks: column.remarks ?? undefined }));
  }
});

/**
 * 取当前页面对应的语言服务；数据源或数据库类型变化时重建，避免元数据与方言串用。
 *
 * @param dsNameGetter 数据源读取器
 * @param dbTypeGetter 数据库类型读取器
 * @returns 语言服务
 */
const serviceFor = (dsNameGetter: () => string | undefined, dbTypeGetter: () => string | undefined): SqlLanguageService => {
  const key = `${dsNameGetter() ?? ""}|${dbTypeGetter() ?? ""}`;
  let service = serviceCache.get(key);
  if (!service) {
    service = createSqlLanguageService({
      context: () => ({ dbType: dbTypeGetter(), catalog: null, schema: null }),
      catalog: createCatalogProvider(dsNameGetter)
    });
    serviceCache.set(key, service);
  }
  return service;
};

/** 数据处理流 SQL 补全/诊断所需上下文 */
export interface DataFlowSqlProviderOptions {
  /** 当前节点数据源读取器（空=默认数据源） */
  dsNameGetter: () => string | undefined;
  /** 当前数据源数据库类型读取器（DatabaseEnum 名） */
  dbTypeGetter: () => string | undefined;
  /** 已知上下文变量名读取器（模板参数提示用） */
  varsGetter: () => string[];
}

/**
 * 创建数据处理流 SQL 智能提示/诊断提供者：表/列按方言补全，`{{ }}` 提示已知变量。
 *
 * @param options 上下文读取器
 * @returns 补全与诊断配置
 */
export const createDataFlowSqlProviders = (options: DataFlowSqlProviderOptions): {
  completion: CompletionProviderConfig;
  diagnostics: DiagnosticsProviderConfig;
} => {
  const completion: CompletionProviderConfig = {
    triggerCharacters: [".", " ", ",", "(", "\"", "`", "[", "{"],
    provideCompletionItems: async (model, position) => {
      const roots: TemplateParamRoot[] = (options.varsGetter() ?? []).map(name => ({
        root: name,
        detail: "上下文变量",
        example: `{{ ${name} }}`,
        kind: "variable"
      }));
      const template = roots.length ? provideTemplateParams(model, position, { roots }) : null;
      if (template) {
        return {
          suggestions: template.suggestions.map(
            item =>
              ({
                label: item.label,
                kind:
                  item.kind === "variable"
                    ? monaco.languages.CompletionItemKind.Variable
                    : monaco.languages.CompletionItemKind.Property,
                insertText: item.insertText,
                insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                detail: item.detail,
                documentation: item.documentation ? { value: item.documentation } : undefined,
                range: template.range,
                sortText: item.sortText
              }) as monaco.languages.CompletionItem
          )
        };
      }
      const result = await serviceFor(options.dsNameGetter, options.dbTypeGetter).completionProvider.provideCompletionItems(
        model,
        position
      );
      return {
        suggestions: result.suggestions as unknown as monaco.languages.CompletionItem[],
        incomplete: result.incomplete
      };
    }
  };

  const diagnostics: DiagnosticsProviderConfig = {
    provideDiagnostics: (model, cursorOffset) => {
      const masked = maskTemplateParams(model.getValue());
      const maskedModel: SqlTextModel = {
        getValue: () => masked,
        getOffsetAt: position => model.getOffsetAt(position as monaco.Position),
        getPositionAt: offset => model.getPositionAt(offset),
        getWordUntilPosition: position => model.getWordUntilPosition(position as monaco.Position)
      };
      return serviceFor(options.dsNameGetter, options.dbTypeGetter).provideDiagnostics(maskedModel, cursorOffset);
    }
  };

  return { completion, diagnostics };
};
