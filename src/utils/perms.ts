import { useAuthStore } from "@/stores/modules/auth";

export const hasPerms = (value: string | string[]): boolean => {
  const authStore = useAuthStore();
  const btnList = authStore.authButtonList ?? [];
  if (btnList.includes("*") || authStore.isSuperAdmin) {
    return true;
  }
  if (value instanceof Array) {
    return value.every(item => btnList.includes(item));
  } else {
    return btnList.includes(value);
  }
};
export const getFlatList = (list: SimpleTreeType[]) => {
  if (!list) {
    return [];
  }
  return list.flatMap(item => [item, ...(item.children ? getFlatList(item.children) : [])]);
};

export const PERMS = {
  /**
   * 岗位相关
   **/
  POST_LIST: "system:post:list",
  POST_EDIT: "system:post:edit", //添加或更新岗位
  POST_DELETE: "system:post:delete", //删除岗位
  /**
   * 部门相关
   **/
  DEPT_LIST: "system:dept:list", //查询部门列表
  DEPT_EDIT: "system:dept:edit", //添加或更新部门
  DEPT_DELETE: "system:dept:delete", //删除部门
  /**
   * 角色相关
   **/
  ROLE_LIST: "system:role:list", //查询角色列表
  ROLE_EDIT: "system:role:edit", //编辑角色（新增或更新）
  ROLE_DELETE: "system:role:delete", //删除角色
  /**
   * 菜单相关
   **/
  MENU_LIST: "system:menu:list",
  /**
   * 用户相关
   **/
  USER_LIST: "system:user:list",
  USER_ADD: "system:user:add", //新增用户
  USER_UPDATE: "system:user:update", //更新用户
  USER_DELETE: "system:user:delete", //删除用户
  USER_IMPORT: "system:user:import", //导入用户
  USER_EXPORT: "system:user:export", //导出用户
  USER_RESET_PWD: "system:user:resetPwd", //重置密码
  USER_SIMULATE_LOGIN: "system:user:simulateLogin", //模拟登录
  USER_ONLINE_KICK: "system:user:onlineKick", //踢出在线用户
  USER_UNLOCK: "system:user:unlock", //解锁用户
  /**
   * 资源相关
   **/
  RES_LIST: "system:res:list", //新增资源
  RES_EDIT: "system:res:edit", //更新资源
  RES_DELETE: "system:res:delete", //删除资源
  /**
   * 日志相关
   */
  LOG_OP_LIST: "system:oplog:list",
  LOG_OP_CLEAR: "system:oplog:clear",
  LOG_REQ_LIST: "system:reqlog:list",
  LOG_REQ_CLEAR: "system:reqlog:clear",
  LOG_REQ_API_CONFIG: "system:reqlog:apiconfig",
  LOG_REQ_RE_PUSH: "system:reqlog:repush",
  LOG_ACCESS_LIST: "system:accesslog:list",
  LOG_ACCESS_CLEAR: "system:accesslog:clear",
  LOG_ACCESS_CHANGE_STATUS: "system:accesslog:changeStatus",
  LOG_ERROR_LIST: "system:errorlog:list",
  LOG_WORKWX_LIST: "system:workwxlog:list",
  /**
   * 权限相关
   */
  PERM_USER_MENU: "system:perm:userMenu", //查看用户对应的菜单权限
  PERM_MENU_USER: "system:perm:menuUser", //查看菜单对应的用户
  PERM_MENU_OPERATE: "system:perm:menuOperate", //操作菜单权限
  PERM_USER_RES: "system:perm:userRes", //查看用户对应的资源权限
  PERM_RES_USER: "system:perm:resUser", //查看资源对应的用户
  PERM_RES_OPERATE: "system:perm:resOperate", //操作资源权限
  PERM_USER_BIZ: "system:perm:userBiz", //查看用户对应的业务数据权限
  PERM_BIZ_USER: "system:perm:bizUser", //查看业务数据对应的用户
  PERM_EXPORT: "system:perm:export", //权限导出
  /**
   * 参数配置相关
   */
  CONFIG_LIST: "system:config:list",
  CONFIG_REFRESH_CACHE: "system:config:refreshCache",
  /**
   * 外部接口相关
   */
  API_CONFIG_LIST: "system:apiConfig:list",
  API_CONFIG_EDIT: "system:apiConfig:edit",
  API_CONFIG_DELETE: "system:apiConfig:delete",
  API_CONFIG_CLIENT_EDIT: "system:apiConfig:clientEdit",
  API_CONFIG_CLIENT_DELETE: "system:apiConfig:clientDelete",
  /**
   * 访问限制相关
   */
  AR_LIST: "system:ar:list",
  AR_EDIT: "system:ar:edit",
  AR_DELETE: "system:ar:delete",
  /**
   * 文件管理相关
   */
  FILE_LIST: "system:file:list",
  FILE_DOWNLOAD: "system:file:download",
  /**
   * 企业微信应用相关
   */
  WORKWX_APP_LIST: "system:workwxApp:list",
  WORKWX_APP_EDIT: "system:workwxApp:edit",
  WORKWX_APP_DELETE: "system:workwxApp:delete",
  /**
   * 插件管理相关（接口仅超管可用，权限码仅控制菜单按钮展示）
   */
  PLUGIN_LIST: "system:plugin:list",
  PLUGIN_UPLOAD: "system:plugin:upload",
  PLUGIN_ENABLE: "system:plugin:enable",
  PLUGIN_UNINSTALL: "system:plugin:uninstall",
  /**
   * 公告消息相关
   */
  NOTICE_LIST: "system:notice:list", //查询公告消息列表
  NOTICE_EDIT: "system:notice:edit", //添加或更新公告消息
  NOTICE_DELETE: "system:notice:delete", //删除公告消息
  /**
   * AI能力相关
   */
  AI_MODEL_LIST: "system:aiModel:list", //查询AI模型列表
  AI_MODEL_EDIT: "system:aiModel:edit", //添加或更新AI模型
  AI_MODEL_DELETE: "system:aiModel:delete", //删除AI模型
  AI_KB_LIST: "system:aiKb:list", //查询AI知识库列表
  AI_KB_EDIT: "system:aiKb:edit", //添加或更新AI知识库
  AI_KB_DELETE: "system:aiKb:delete", //删除AI知识库
  AI_KB_DOC_LIST: "system:aiKbDoc:list", //查询知识库文档列表
  AI_KB_DOC_EDIT: "system:aiKbDoc:edit", //上传/重新编码知识库文档
  AI_KB_DOC_DELETE: "system:aiKbDoc:delete", //删除知识库文档
  AI_APP_LIST: "system:aiApp:list", //查询AI应用列表
  AI_APP_EDIT: "system:aiApp:edit", //添加或更新AI应用
  AI_APP_DELETE: "system:aiApp:delete", //删除AI应用
  AI_APP_PUBLISH: "system:aiApp:publish", //发布AI应用
  AI_CHAT_LIST: "system:aiChat:list", //查询AI应用聊天记录
  AI_CHAT_DELETE: "system:aiChat:delete", //删除AI应用聊天记录
  /**
   * 业务查询方案相关（业务设计 - 读取设置）
   */
  BIZ_QUERY_PLAN_VIEW: "system:bizQueryPlan:view", //查看读取设置
  BIZ_QUERY_PLAN_EDIT: "system:bizQueryPlan:edit", //查询方案新增/修改/删除
  /**
   * 业务查询脚本相关（业务设计 - 查询脚本）
   */
  BIZ_QUERY_SCRIPT_DEV: "system:bizQueryScript:dev", //查询脚本新增/修改/删除
  BIZ_QUERY_SCRIPT_PUBLISH: "system:bizQueryScript:publish", //查询脚本发布/回滚
  BIZ_QUERY_SCRIPT_DEBUG: "system:bizQueryScript:debug", //查询脚本试运行
  /**
   * 表结构同步相关（系统管理 - 表结构同步）
   */
  SCHEMA_SYNC_SCAN: "system:schemaSync:scan", //扫描差异
  SCHEMA_SYNC_EXECUTE: "system:schemaSync:execute", //执行同步
  /**
   * 定时任务相关（定时任务管理仅超管可用，前端按钮仍按权限码控制展示）
   */
  TASK_LIST: "system:task:list", //查看任务/日志
  TASK_LOG_CLEAR: "system:task:log:clear" //清空任务日志
};

/**
 * 业务数据权限点类型（平台不存在无流程直接编辑/删除：flowEdit=发起编辑流程、delete=发起删除流程）
 */
export type BizPermType = "page" | "get" | "start" | "flowEdit" | "delete";

/**
 * 业务数据权限点展示文案（权限资源树/角色业务权限列共用）
 */
export const BIZ_PERM_LABELS: Record<BizPermType, string> = {
  page: "列表",
  get: "详情",
  start: "发起",
  flowEdit: "编辑",
  delete: "删除"
};

/**
 * 业务数据权限点顺序（左侧树第三层节点、角色权限列统一顺序）
 */
export const BIZ_PERM_TYPES: BizPermType[] = ["page", "get", "start", "flowEdit", "delete"];

/**
 * 生成业务数据动态权限码（按业务粒度授权：page=业务列表查询、get=表单详情查看、start=发起流程、
 * flowEdit=发起编辑流程、delete=发起删除流程）
 *
 * @param businessId 业务ID
 * @param type 权限点类型
 * @returns 动态权限码字面串
 */
export const bizDataPerm = (businessId: string | number, type: BizPermType) =>
  `biz:data:${businessId}:${type}`;
