declare interface PermUser {
  id: string;
  account: string;
  name: string;
  allSource: string[];
  disabled: boolean;
  menuId: string;
}

declare interface ResPermUser {
  id: string;
  account: string;
  name: string;
  allSource: string[];
  disabled: boolean;
}

// 业务数据权限行（人员→业务页签）
declare interface BizPermRow {
  userId: string;
  account: string;
  name: string;
  businessId: string;
  businessName: string;
  roleName: string;
  perms: string; // 逗号分隔：page/get/start/flowEdit/delete
  sourceName: string; // 授权来源链路
}

// 业务→用户聚合行（按用户去重一人一行，权限来源链路见 allSource）
declare interface BizPermUserRow {
  userId: string;
  account: string;
  name: string;
  businessId: string;
  businessName: string;
  allSource: string[];
  permLabels?: string; // 命中权限点文案（去重后「、」连接，如：列表、发起）
}

declare interface BizPermUserQuery extends ReqPage {
  userId: string;
  account?: string;
  name?: string;
}

declare interface BizPermBizQuery extends ReqPage {
  businessId?: string; // 业务ID（与 moduleId 二选一，都空=全部业务）
  moduleId?: string; // 模块ID（查该模块及全部子孙模块下的业务）
  permType?: string; // 权限点（page/get/start/flowEdit/delete）：按权限点精确反查人员
  account?: string;
  name?: string;
}

// 权限导出类型
declare type PermExportType = "USER_MENU" | "MENU_USER" | "USER_RES" | "RES_USER" | "USER_BIZ" | "BIZ_USER";

// 权限导出任务状态
declare interface PermExportTask {
  taskId: string;
  types: PermExportType[];
  status: "RUNNING" | "DONE" | "FAILED";
  currentType: PermExportType | null;
  processedRows: number; // 已处理的导出行数（总行数未知，不展示百分比进度）
  error: string | null;
  fileName?: string; // 完成后的文件名（不含路径）
  userId: string;
  userName?: string | null; // 发起人姓名（当前任务面板展示用）
}

// 权限导出历史记录（sys_perm_export_task 行，processedRows 为 Long 出参经 longAsString 转字符串）
declare interface PermExportRecord {
  id: string;
  userId: string;
  userName: string | null; // 发起人姓名（冗余存储）
  types: string; // 导出类型（逗号分隔）
  status: "RUNNING" | "DONE" | "FAILED";
  processedRows: string;
  fileName: string | null;
  error: string | null;
  createTime: string;
  updateTime: string | null;
}
