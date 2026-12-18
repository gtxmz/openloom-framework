/** 动态接口类型选项（SCRIPT=Java脚本；TABLE=表绑定；SQL=手写SQL；DATA_FLOW=数据处理流） */
export const DY_API_TYPE_OPTIONS: { label: string; value: DyApiType }[] = [
  { label: "脚本", value: "SCRIPT" },
  { label: "表绑定", value: "TABLE" },
  { label: "手写SQL", value: "SQL" },
  { label: "数据处理流", value: "DATA_FLOW" }
];

/** 动态接口类型显示名（空值按脚本处理） */
export const DY_API_TYPE_LABEL: Record<DyApiType, string> = {
  SCRIPT: "脚本",
  TABLE: "表绑定",
  SQL: "手写SQL",
  DATA_FLOW: "数据处理流"
};

/** 动态接口类型标签颜色（el-tag type） */
export const DY_API_TYPE_TAG: Record<DyApiType, "primary" | "success" | "info" | "warning" | "danger"> = {
  SCRIPT: "info",
  TABLE: "success",
  SQL: "warning",
  DATA_FLOW: "primary"
};

/**
 * 各接口类型的默认模板（页面切换类型、AI 场景补齐脚本时共用）
 * <p>脚本沙箱禁止直接使用 JDBC（java.sql/javax.sql）、文件与网络 IO、线程、反射等 JDK 危险能力；
 * 模板只演示请求参数读取与返回值构造。</p>
 */
export const DY_API_DEFAULT_SCRIPTS: Record<DyApiType, string> = {
  SCRIPT: `import java.util.Map;

// 可用上下文：
// header   请求头：header.get("xxx")
// body     请求体原文（String）；jsonBody 为解析后的 JSON（ONode）
// request  HttpServletRequest（仅 HTTP 调用；MCP 工具调用时为 null）
// context  请求上下文（Context）（仅 HTTP 调用；MCP 工具调用时为 null）
// args     MCP 工具参数（Map）（仅 MCP 工具调用；HTTP 调用时为 null）
// HTTP 调用取参：URL/表单参数 context.param("name")；JSON 请求体 jsonBody == null ? null : jsonBody.get("name").getString()
// MCP 工具调用取参：args.get("name")
// getString() 可按具体类型改为 getArray()（List<ONode>）、getBoolean()、getDouble()、getInt()、getFloat()、getLong()、getObject()、getDate()
// 除 getObject() 外均可传默认值，具体见 org.noear.snack4.ONode
// 脚本必须有返回值，可返回 Map / List / String 等可序列化对象

var name = args != null ? args.get("name") : context.param("name");
return Map.of("msg", "你好", "name", name == null ? "" : name);`,
  TABLE: "",
  DATA_FLOW: "",
  SQL: `-- 参数注入：{{ }} 内为 SnEL 表达式，执行时以参数绑定方式注入（不会拼接到 SQL 文本）
-- 可用上下文：query（URL 与表单参数）、jsonBody（JSON 请求体字段）、header（请求头）、compId（当前请求租户 ID，未登录为 null）
SELECT * FROM 表名
WHERE comp_id = {{ compId }}`
};

/** 表绑定接口的 CRUD 操作类型选项 */
export const DY_API_CRUD_OPTIONS: { label: string; value: DyApiCrudType }[] = [
  { label: "列表查询", value: "LIST" },
  { label: "详情查询", value: "DETAIL" },
  { label: "新增", value: "ADD" },
  { label: "修改", value: "UPDATE" },
  { label: "删除", value: "DELETE" }
];

/** 表绑定接口的 CRUD 操作类型显示名 */
export const DY_API_CRUD_LABEL: Record<DyApiCrudType, string> = {
  LIST: "列表查询",
  DETAIL: "详情查询",
  ADD: "新增",
  UPDATE: "修改",
  DELETE: "删除"
};

/** 表绑定接口响应字段的作用范围提示（按操作类型；勾选裁剪返回列/可写列，过滤与排序不受限；新增/修改时系统维护列不可勾选） */
export const DY_FIELD_SCOPE_TIP: Record<DyApiCrudType, string> = {
  LIST: "勾选字段为列表返回列；未勾选列仍可作为过滤/排序参数；id 列必须勾选",
  DETAIL: "勾选字段为详情返回列；未勾选列不返回；id 列必须勾选",
  ADD: "勾选字段为可写入字段，未勾选列写入会被拒绝；系统维护列（deleted/租户/审计）不可勾选、由系统自动维护；id 由系统生成，强制包含",
  UPDATE: "勾选字段为可更新字段，未勾选列写入会被拒绝；系统维护列（deleted/租户/审计）不可勾选、由系统自动维护；id 强制包含",
  DELETE: "删除按 id 执行，勾选不参与执行（保留清单便于切换操作类型）"
};

/** 调试面板与字段推算的请求内容类型选项（value 为后端 DyApiDebugDTO.contentType 口径） */
export const DY_API_CONTENT_TYPE_OPTIONS: { label: string; value: string }[] = [
  { label: "JSON", value: "json" },
  { label: "x-www-form-urlencoded", value: "x-www-form-urlencoded" },
  { label: "form-data", value: "form-data" },
  { label: "文本", value: "text" }
];

/** 入参数据类型选项（与后端 DyApiParamTypeEnum 一致） */
export const DY_API_PARAM_TYPE_OPTIONS: { label: string; value: DyApiParamType }[] = [
  { label: "字符串", value: "STRING" },
  { label: "整数", value: "INTEGER" },
  { label: "数字", value: "NUMBER" },
  { label: "布尔", value: "BOOLEAN" },
  { label: "对象", value: "OBJECT" },
  { label: "数组", value: "ARRAY" }
];

/** 入参数据类型显示名 */
export const DY_API_PARAM_TYPE_LABEL: Record<DyApiParamType, string> = {
  STRING: "字符串",
  INTEGER: "整数",
  NUMBER: "数字",
  BOOLEAN: "布尔",
  OBJECT: "对象",
  ARRAY: "数组"
};

/** 入参传递位置选项（与后端 DyApiParamLocationEnum 一致） */
export const DY_API_PARAM_LOCATION_OPTIONS: { label: string; value: DyApiParamLocation }[] = [
  { label: "Query", value: "QUERY" },
  { label: "Body", value: "BODY" },
  { label: "Header", value: "HEADER" }
];

/** 响应字段语义类型显示名（后端 DynamicColumnKind，映射不出时原样显示） */
export const DY_COLUMN_KIND_LABEL: Record<string, string> = {
  ID: "ID",
  INT: "整型",
  DECIMAL: "小数",
  STRING: "字符串",
  LONG_TEXT: "大文本",
  DATE: "日期",
  TIME: "时间",
  DATETIME: "日期时间",
  BOOLEAN: "布尔",
  AUTO: "自动"
};
