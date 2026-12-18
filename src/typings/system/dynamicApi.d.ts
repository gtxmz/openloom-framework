declare interface DynamicApi {
  id?: string;
  name: string;
  path: string;
  methods: string[];
  perms?: string[];
  remark?: string;
  apiType?: DyApiType; //接口类型（SCRIPT=Java脚本；TABLE=表绑定；SQL=手写SQL；DATA_FLOW=数据处理流），空值按脚本处理
  flow?: import("@/components/DataFlowEditor/types/meta").DfDefinition; //数据处理流定义（DATA_FLOW 类型：返回内容由画布上的「接口输出」节点决定）
  asyncEnabled?: boolean; //异步执行（DATA_FLOW 类型：触发后立即返回受理标识，结果查看运行记录）
  dsName?: string; //数据源名称（表绑定/手写SQL 类配置；空表示默认数据源）
  tableName?: string; //绑定表名（表绑定类必填）
  crudType?: DyApiCrudType; //CRUD 操作类型（表绑定类必填）
  tenantColumn?: string; //租户过滤列名（表绑定类可选；配置后查询/修改/删除自动附加当前请求租户条件）
  responseFields?: DyApiField[]; //启用字段清单（表绑定=前端勾选子集，裁剪返回列/限制写入列、未勾选列仍可过滤/排序；新增/修改类保存时后端自动剔除系统维护列（deleted/审计/租户），id 由系统生成；手写SQL=后端试运行推算；空=表绑定不启用裁剪）
  params?: DyApiParam[]; //入参定义（随草稿与版本快照保存；调试面板预填与 MCP 工具 inputSchema 同源）
  script: string; //脚本代码（脚本类=Java 代码；手写SQL 类=SQL 文本）
  enable: boolean;
  anonymous?: boolean; //是否允许匿名访问（默认否）：开启后未登录仅允许只读执行，写操作必须登录并按权限校验
  timeout?: number; //脚本执行超时（秒），留空按场景默认
  version?: number; //当前生效版本号（0=从未发布，运行时按不存在处理）
  latestVersion?: number; //最新版本号（展示口径：max(当前生效, 版本表现存最大)）
  hasDraft?: boolean; //是否有未发布草稿
  draftUpdateTime?: string; //草稿保存时间
  draftDefinition?: string; //未发布草稿设计定义（JSON字符串，getById 在有草稿时回填）
}

/** 动态接口历史版本行（设计定义快照） */
declare interface DynamicApiVersion {
  id: string;
  /** 所属接口ID */
  apiId: string;
  /** 版本号 */
  version: number;
  /** 发布人ID */
  createBy?: string;
  /** 发布人姓名（后端回填） */
  createByName?: string;
  /** 发布时间 */
  createTime?: string;
}

declare interface DynamicApiDialogProps {
  form: DynamicApi;
  mode: OpenDialogType;
  roleData: SimpleRoleType[];
  roleDataLoading: boolean;
}

declare type DyApiType = "SCRIPT" | "TABLE" | "SQL" | "DATA_FLOW"; //SCRIPT=Java脚本；TABLE=表绑定；SQL=手写SQL；DATA_FLOW=数据处理流

declare type DyApiCrudType = "LIST" | "DETAIL" | "ADD" | "UPDATE" | "DELETE"; //表绑定接口的 CRUD 操作类型

declare type DyApiParamType = "STRING" | "INTEGER" | "NUMBER" | "BOOLEAN" | "OBJECT" | "ARRAY"; //入参数据类型

declare type DyApiParamLocation = "QUERY" | "BODY" | "HEADER"; //入参传递位置（空按 QUERY 处理）

/** 动态接口入参定义（调用方传入的参数；与响应字段 DyApiField 区分） */
declare interface DyApiParam {
  name: string; //参数名（同一接口内唯一）
  type?: DyApiParamType; //数据类型（空按字符串处理）
  location?: DyApiParamLocation; //传递位置（空按 QUERY 处理）
  required?: boolean; //是否必填
  description?: string; //参数说明（写入 MCP 工具 inputSchema）
  defaultValue?: any; //默认值（类型需与 type 匹配）
  enums?: any[]; //可选值清单（仅标量类型可用）
  example?: any; //示例值（调试面板预填用，不参与执行）
  schema?: string; //OBJECT/ARRAY 的子结构 JSON Schema 片段（合法 JSON 对象原文）
}

declare interface DyApiField {
  name: string; //字段名（响应数据行中的键，均为数据库列名/查询别名原名）
  type?: string; //数据库物理类型名（如 varchar/bigint/timestamp）
  kind?: string; //平台语义列类型（PhysicalTypeMapper 映射产出，映射不出时为空）
  comment?: string; //字段说明（表绑定=列注释；手写SQL 取不到注释时为空）
  managed?: boolean; //写入是否由系统自动维护（id/deleted/审计列；新增/修改时不可勾选，查询返回列不受限；租户列按接口配置的 tenantColumn 判定，不在此标记内）
}

declare interface DyApiTableMeta {
  name: string; //表名/视图名（数据库原始大小写）
  comment?: string; //表注释（无注释时为空串）
  tableType?: string; //表类型（TABLE=物理表；VIEW=视图）
}

declare interface DyApiDebugParams {
  api: DynamicApi; //调试的接口草稿（未保存可调）
  method?: string; //模拟请求方法（GET/POST/PUT/DELETE，仅随请求描述）
  contentType?: string; //模拟内容类型（json/x-www-form-urlencoded/form-data/text）
  query?: Record<string, string>; //URL 查询参数
  header?: Record<string, string>; //请求头
  body?: string; //请求体文本
}

/** 动态接口草稿校验问题（AI 生成场景：只读校验，不落库） */
declare interface DyApiValidateIssue {
  level: "ERROR" | "WARNING" | "NOTE"; //ERROR=必须修复；WARNING=建议修复；NOTE=提示
  field?: string; //关联配置项（meta/name/path/script/tableName/flow 等）
  message?: string; //问题说明
  nodeId?: string; //关联节点ID（数据处理流类问题定位到具体节点；其它类型为空）
  code?: string; //问题分类（数据处理流类：PARSE/STRUCTURE/PROPERTY/VAR/EDGE_CONDITION/SUBFLOW/SCENE）
}

/** 动态接口草稿校验结果 */
declare interface DyApiValidateResult {
  ok: boolean; //无 ERROR 级问题即通过
  apiType?: DyApiType; //接口类型（空按脚本处理）
  issues: DyApiValidateIssue[]; //问题清单
  responseFields?: DyApiField[] | null; //表绑定类清洗后的启用字段清单（其他类型为空）
}

declare interface DyApiDebugResult {
  code: number; //业务状态码（200=执行成功；500=执行失败）
  title?: string; //状态标题（执行成功/执行失败）
  msg?: string; //失败时的异常消息
  elapsedMs: number; //服务端执行耗时（毫秒）
  data?: any; //执行结果（失败为 null）
}
