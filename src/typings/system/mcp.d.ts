/** MCP 服务（管理端编辑与列表共用） */
declare interface McpServer {
  id?: string; //服务ID
  serverKey: string; //服务键（URL 路径段，客户端接入地址 /api/mcp/{serverKey}）
  name: string; //服务名称
  remark?: string; //备注说明
  enable: boolean; //是否启用
  aiEnabled?: boolean; //是否对内供给平台 AI（默认否）
  toolNamePrefix?: string; //工具名前缀（空=不加前缀）
  toolCount?: number; //已挂载工具数（列表展示）
  tokenCount?: number; //已授权密钥数（列表展示）
  createTime?: string; //创建时间
  updateTime?: string; //更新时间
}

/** MCP 工具挂载（绑定动态接口） */
declare interface McpTool {
  id?: string; //工具ID
  serverId?: string; //所属 MCP 服务ID
  apiId?: string; //绑定的动态接口ID
  toolName: string; //工具名（服务内唯一；对外名称=服务前缀+工具名）
  title?: string; //工具标题
  description?: string; //工具说明（供模型判断何时调用）
  readonly?: boolean; //是否只读（默认是；写操作需显式关闭）
  maxRows?: number; //单次调用最大返回行数（默认 100）
  timeout?: number; //调用超时秒数（空=取接口配置与平台上限的较小值）
  sort?: number; //排序号
  enable?: boolean; //是否启用
  apiName?: string; //绑定接口名称（列表展示）
  apiPath?: string; //绑定接口路径（列表展示）
  apiType?: DyApiType; //绑定接口类型（列表展示）
  apiCrudType?: DyApiCrudType; //绑定接口读写类型（列表展示与编辑回显；仅 TABLE+LIST 时最大行数生效）
  apiVersion?: number; //绑定接口当前生效版本（0=未发布，工具不可见）
  apiOrigin?: "HTTP" | "MCP"; //绑定接口来源（HTTP=动态接口；MCP=MCP 服务内建接口）
  apiDraft?: DynamicApi; //内联接口定义（新建/更新 MCP 内建接口时提交；为空表示只绑定已有动态接口）
  apiPerms?: string[]; //绑定接口要求的权限点
  externalName?: string; //对外工具名（服务前缀+工具名）
  inputSchema?: Record<string, any>; //入参 JSON Schema（由接口入参定义生成）
  createTime?: string; //创建时间
}

/** MCP 工具视图（对齐协议 tools/list 的单个工具结构） */
declare interface McpToolView {
  name: string; //工具对外名称（含服务前缀）
  title?: string; //工具标题
  description?: string; //工具说明
  inputSchema?: Record<string, any>; //入参 JSON Schema
  serverKey?: string; //所属服务键
  readonly?: boolean; //是否只读
}

/** MCP 工具试调参数 */
declare interface McpToolCallParams {
  serverKey: string; //服务键
  toolName: string; //工具对外名称
  arguments?: Record<string, any>; //工具参数（对齐协议 arguments 对象）
}

/** MCP 工具调用结果（失败不抛异常，携带错误码） */
declare interface McpToolCallResult {
  ok: boolean; //是否执行成功
  text: string; //结果文本（成功为结果JSON，失败为错误说明）
  rowCount?: number; //返回行数（列表结果才有）
  errorCode?: number; //失败错误码
}

/** MCP 在线会话（最近活跃语义：超时无请求即消失） */
declare interface McpSession {
  sessionId: string; //会话标识（Mcp-Session-Id）
  serverKey: string; //服务键
  transport: string; //传输方式：streamable-http / sse
  protocolVersion?: string; //客户端声明的协议版本
  keyId?: string; //调用所用密钥ID
  userId?: string; //归属用户ID
  clientName?: string; //客户端名称
  clientVersion?: string; //客户端版本
  ip?: string; //调用方IP
  firstActive?: string; //首次活跃时间
  lastActive?: string; //最近活跃时间
  connected?: boolean; //是否持有活跃的 SSE 推送长连接
  keyName?: string; //密钥名称
  maskedKey?: string; //密钥掩码
  user?: string; //归属用户展示名
}

/** MCP 工具调用日志（列表行） */
declare interface McpCallLog {
  id: string; //日志ID
  serverKey: string; //服务键
  toolName: string; //工具名（对外名称）
  apiId?: string; //绑定的动态接口ID
  keyId?: string; //调用所用密钥ID
  userId?: string; //归属用户ID
  user?: string; //归属用户展示名
  traceId?: string; //调用链路标识
  costMs?: number; //执行耗时（毫秒）
  ok?: boolean; //是否成功
  errorCode?: number; //失败错误码
  rowCount?: number; //返回行数
  argsDigest?: string; //参数摘要
  ip?: string; //调用方IP
  sessionId?: string; //会话标识
  clientName?: string; //客户端名称
  clientVersion?: string; //客户端版本
  errorMessage?: string; //失败消息
  argsSize?: number; //参数字节数
  argsInPayload?: boolean; //参数是否已转存为正文文件
  createTime?: string; //调用时间
}

/** MCP 调用日志查询参数 */
declare interface McpCallLogQueryParams {
  serverKey?: string; //服务键（精确）
  toolName?: string; //工具名（模糊）
  ok?: boolean; //是否成功
  traceId?: string; //调用链路标识（精确）
  sessionId?: string; //会话标识（精确）
  keyId?: string; //密钥ID（精确）
  clientName?: string; //客户端名称（模糊）
  time?: string[]; //时间区间（起、止）
  pageNum?: number; //页码
  pageSize?: number; //每页条数
}