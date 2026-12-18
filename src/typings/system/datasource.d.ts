declare interface DataSource {
  id?: string;
  name: string; //数据连接名
  jdbcUrl: string;
  driverClassName: string;
  username?: string;
  password?: string;
  maxPoolSize?: number; //最大连接数
  enable: boolean; //是否启用
  dbType: string; //数据库类型
  configId?: string | null; //数据库类型配置ID（所选类型模板，内置数据源与历史数据为空）
  dbTypeName?: string; //数据库类型展示名（列表出参，同一方言可对应多个类型）
  driverId?: string | null; //自定义驱动ID（为空表示内置驱动）
  driverName?: string; //自定义驱动展示名（列表出参，驱动停用后仍返回用于回显）
  deleteThrow: boolean; //是否删除时抛出异常
  nameConversion: string; //字段名转换规则
  resultSizeLimit: number; //单次查询的结果集限制，避免OOM
  defaults?: boolean; //是否默认数据源
  buildIn?: boolean; //是否内置数据源
  untransaction: boolean; //事务排除，默认false
  idleConnections?: number; //空闲连接数
  activeConnections?: number; //活动连接数
  totalConnections?: number; //总连接数
  threadsAwaitingConnection?: number; //等待连接数
}

/* 某个数据库类型下启用的自定义驱动选项 */
declare interface DataSourceDriverOption {
  driverId: string;
  name: string;
  driverClassName: string;
  driverVersion?: string;
}

declare interface DataSourceConfig {
  id: string;
  dbType: string; //对应DataSource的dbType
  dbTypeName: string; //dbType给用户展示的名称
  driverClassName: string;
  jdbcUrlTemplate: string;
  builtInDriverAvailable?: boolean; //内置驱动类是否可加载（出参专用，true 时下拉提供「内置」选项）
  drivers?: DataSourceDriverOption[]; //该类型下启用的自定义驱动（出参专用）
}
