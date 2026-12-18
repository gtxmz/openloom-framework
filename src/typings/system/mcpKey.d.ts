/** MCP 密钥（列表与编辑回显共用；密钥只展示掩码） */
declare interface McpKey {
  id?: string; //密钥ID
  name: string; //密钥名称
  maskedKey?: string; //密钥掩码（前4+****+后4）
  userId?: string; //归属账号ID（租户/数据权限/审计锚点）
  user?: string; //归属账号展示名（账号(姓名)）
  serverCount?: number; //已授权服务数
  toolCount?: number; //已授权工具数
  grants?: string[]; //授权明细（服务名 / 工具名）
  toolIds?: string[]; //已授权工具ID清单（编辑回显）
  allowedIpList?: string[]; //允许的IP列表（空=不限）
  overdueTime?: string; //过期时间（空=长期有效）
  enable?: boolean; //是否启用
  remark?: string; //备注
  createTime?: string; //创建时间
  lastCallTime?: string; //最近调用时间
}

/** MCP 密钥列表查询条件 */
declare interface McpKeyQueryParams {
  name?: string; //密钥名称（模糊）
  user?: string; //归属账号关键字（账号或姓名）
  enable?: boolean; //是否启用
  pageNum?: number;
  pageSize?: number;
}

/** MCP 密钥保存参数（授权工具清单全量重写） */
declare interface McpKeySaveParams {
  id?: string; //密钥ID（空=新建）
  name: string; //密钥名称
  userId: string; //归属账号ID
  allowedIpList?: string[]; //允许的IP列表（空=不限）
  overdueTime?: string; //过期时间（空=长期有效）
  enable: boolean; //是否启用
  remark?: string; //备注
  toolIds: string[]; //授权工具ID清单（至少1个）
}

/** MCP 密钥保存结果（新建携带明文一次） */
declare interface McpKeySaveResult {
  id?: string; //密钥ID
  accessKey?: string; //密钥明文（仅新建返回）
}

/** MCP 密钥授权树：服务节点 */
declare interface McpKeyGrantServer {
  serverId: string; //服务ID
  serverKey: string; //服务键
  name: string; //服务名称
  tools?: McpKeyGrantTool[]; //服务下的工具清单
}

/** MCP 密钥授权树：工具节点 */
declare interface McpKeyGrantTool {
  id: string; //工具ID
  toolName: string; //工具名（服务内名称）
  externalName?: string; //对外工具名（服务前缀+工具名）
  published?: boolean; //绑定接口是否已发布（未发布不可授权）
}