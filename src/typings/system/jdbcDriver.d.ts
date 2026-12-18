/* 自定义 JDBC 驱动的文件行 */
declare interface JdbcDriverFile {
  id?: string;
  fileName: string;
  fileSize?: string; //字节数（后端 Long 转字符串）
  sha256?: string;
  mainJar: boolean;
  sort: number;
}

/* 自定义 JDBC 驱动 */
declare interface JdbcDriver {
  id?: string;
  name: string; //同一数据库类型下唯一
  configId: string; //数据库类型配置ID
  dbType?: string; //数据库方言
  dbTypeName?: string; //数据库类型展示名
  driverClassName: string; //默认驱动类名
  classNames: string[]; //JAR 内解析出的 Driver 实现类
  driverVersion?: string; //MANIFEST 中的驱动版本
  fileCount?: number;
  totalSize?: string; //全部 JAR 合计字节数（后端 Long 转字符串）
  checksum?: string; //全部 JAR 的 SHA-256
  enable: boolean;
  remark?: string;
  createTime?: string;
  files?: JdbcDriverFile[]; //仅详情接口返回
}

/* 后端返回的驱动（id必填） */
declare type JdbcDriverVO = JdbcDriver & Required<Pick<JdbcDriver, "id">>;

/* 驱动列表查询参数 */
declare interface ReqJdbcDriverParams {
  configId?: string;
  name?: string;
}
