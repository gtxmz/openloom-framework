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
import { dyApi } from "@/api/modules/system/dyApi";

/** 表/视图清单会话缓存（键=数据源名，空=默认数据源） */
const tablesCache = new Map<string, Promise<DyApiTableMeta[]>>();

/** 字段清单会话缓存（键=数据源名.表名小写） */
const columnsCache = new Map<string, Promise<DyApiField[]>>();

/** 按数据源缓存的语言服务（数据源或数据库类型变化时重建） */
let cachedService: SqlLanguageService | null = null;
let cachedServiceKey = "";

/** 清空表/字段补全缓存（数据源切换或需要强制刷新时调用） */
export const clearSqlCompletionCache = () => {
  tablesCache.clear();
  columnsCache.clear();
  cachedService?.clearCache();
  cachedService = null;
  cachedServiceKey = "";
};

const loadTables = (dsName?: string): Promise<DyApiTableMeta[]> => {
  const key = dsName || "";
  let cached = tablesCache.get(key);
  if (!cached) {
    // 补全/诊断在后台触发，元数据失败不应打断编辑（不弹全局错误）
    const request = dyApi()
      .metaTables(dsName, { silent: true })
      .then(res => res.data || [])
      .catch(() => {
        tablesCache.delete(key);
        return [] as DyApiTableMeta[];
      });
    tablesCache.set(key, request);
    cached = request;
  }
  return cached;
};

const loadColumns = (dsName: string | undefined, table: string): Promise<DyApiField[]> => {
  const key = (dsName || "") + "." + table.toLowerCase();
  let cached = columnsCache.get(key);
  if (!cached) {
    // 同上：列元数据只服务于提示，失败静默降级
    const request = dyApi()
      .metaColumns(dsName, table, { silent: true })
      .then(res => res.data || [])
      .catch(() => {
        columnsCache.delete(key);
        return [] as DyApiField[];
      });
    columnsCache.set(key, request);
    cached = request;
  }
  return cached;
};

/** SQL 模板参数注入的根对象（与接口编辑页「脚本」页签的帮助说明一致） */
const TEMPLATE_PARAM_ROOTS: TemplateParamRoot[] = [
  { root: "query", placeholder: "name", detail: "URL 与表单参数", example: "{{ query.name }}" },
  { root: "jsonBody", placeholder: "name", detail: "JSON 请求体字段", example: "{{ jsonBody.name }}" },
  { root: "header", placeholder: "token", detail: "请求头", example: "{{ header.token }}" },
  { root: "compId", detail: "当前请求租户 ID（未登录为 null）", example: "{{ compId }}" }
];

/**
 * 创建元数据提供者：动态接口只有"数据源"一层，没有库/模式概念。
 *
 * @param dsNameGetter 当前编辑页所选数据源
 * @returns 元数据提供者
 */
const createCatalogProvider = (dsNameGetter: () => string | undefined): SqlCatalogProvider => ({
  namespaces: async () => [],
  tables: async () => {
    const tables = await loadTables(dsNameGetter());
    return tables.map(table => ({ name: table.name, comment: table.comment, tableType: table.tableType }));
  },
  columns: async table => {
    const columns = await loadColumns(dsNameGetter(), table.name);
    return columns.map(column => ({ name: column.name, typeName: column.type, remarks: column.comment }));
  }
});

/**
 * 取当前页面对应的语言服务；数据源或数据库类型变化时重建，避免元数据与方言串用。
 *
 * @param dsNameGetter 数据源读取器
 * @param dbTypeGetter 数据库类型读取器
 * @returns 语言服务
 */
const serviceFor = (
  dsNameGetter: () => string | undefined,
  dbTypeGetter: () => string | undefined
): SqlLanguageService => {
  const key = `${dsNameGetter() ?? ""}|${dbTypeGetter() ?? ""}`;
  if (!cachedService || key !== cachedServiceKey) {
    cachedService = createSqlLanguageService({
      context: () => ({ dbType: dbTypeGetter(), catalog: null, schema: null }),
      catalog: createCatalogProvider(dsNameGetter)
    });
    cachedServiceKey = key;
  }
  return cachedService;
};

/**
 * 光标位于未闭合的 `{{ }}` 内时，只提示模板参数（内核实现，动态接口与数据处理流共用）。
 *
 * @param model 编辑器模型
 * @param position 光标位置
 * @returns 补全结果；不在模板参数内返回 null
 */
const provideTemplateParamItems = (
  model: monaco.editor.ITextModel,
  position: monaco.Position
): monaco.languages.CompletionList | null => {
  const result = provideTemplateParams(model, position, { roots: TEMPLATE_PARAM_ROOTS });
  if (!result) {
    return null;
  }
  return {
    suggestions: result.suggestions.map(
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
          range: result.range,
          sortText: item.sortText
        }) as monaco.languages.CompletionItem
    )
  };
};

/**
 * 创建 SQL 智能提示提供者：模板参数走专用提示，其余由 SQL 语言服务按语法结构给候选。
 *
 * @param dsNameGetter 当前编辑页所选数据源（空=默认数据源），每次补全时实时读取
 * @param dbTypeGetter 当前数据源对应的数据库类型（DatabaseEnum 名）
 * @returns 可传入 MonacoEditor completionProvider 的配置
 */
export const createSqlCompletionProvider = (
  dsNameGetter: () => string | undefined,
  dbTypeGetter: () => string | undefined
): CompletionProviderConfig => ({
  triggerCharacters: [".", " ", ",", "(", "\"", "`", "[", "{"],
  provideCompletionItems: async (model, position) => {
    const template = provideTemplateParamItems(model, position);
    if (template) {
      return template;
    }
    const result = await serviceFor(dsNameGetter, dbTypeGetter).completionProvider.provideCompletionItems(
      model,
      position
    );
    return {
      suggestions: result.suggestions as unknown as monaco.languages.CompletionItem[],
      incomplete: result.incomplete
    };
  }
});

/**
 * 创建 SQL 诊断提供者（语法 + 表/列语义校验）。
 *
 * @param dsNameGetter 当前编辑页所选数据源
 * @param dbTypeGetter 当前编辑页数据库类型
 * @returns 可传入 MonacoEditor diagnosticsProvider 的配置
 */
export const createSqlDiagnosticsProvider = (
  dsNameGetter: () => string | undefined,
  dbTypeGetter: () => string | undefined
): DiagnosticsProviderConfig => ({
  provideDiagnostics: (model, cursorOffset) => {
    const masked = maskTemplateParams(model.getValue());
    const maskedModel: SqlTextModel = {
      getValue: () => masked,
      getOffsetAt: position => model.getOffsetAt(position as monaco.Position),
      getPositionAt: offset => model.getPositionAt(offset),
      getWordUntilPosition: position => model.getWordUntilPosition(position as monaco.Position)
    };
    return serviceFor(dsNameGetter, dbTypeGetter).provideDiagnostics(maskedModel, cursorOffset);
  }
});
