/** ==================== 系统监控类型定义 ==================== */
/** 注意：均为全局类型声明（declare），与后端 /monitor 的返回结构保持一致。 */
/** 数值口径：字节数等 BigDecimal 字段到达前端为数字；Long 字段（pid/timeMillis）受全局 longAsString 影响可能是字符串，使用前统一 Number() 转换。 */

/** 内存池明细（堆各代 / 元空间 / 代码缓存 / 压缩类空间） */
declare interface MonitorMemoryPool {
  /** 内存池名称 */
  name?: string;
  /** 内存池类型：HEAP / NON_HEAP */
  type?: string;
  /** 已用（bytes） */
  used?: number;
  /** 已提交（bytes） */
  committed?: number;
  /** 上限（bytes，-1 表示不限） */
  max?: number;
}

/** GC 收集器明细 */
declare interface MonitorGc {
  /** 收集器名称 */
  name?: string;
  /** 累计收集次数 */
  count?: number;
  /** 累计收集耗时（毫秒） */
  time?: number;
  /** 是否老年代/Full收集器（G1 Old、PS MarkSweep、CMS、分代ZGC Old 等） */
  old?: boolean;
}

/** 磁盘挂载点明细 */
declare interface MonitorDisk {
  /** 挂载点/盘符 */
  name?: string;
  /** 卷标 */
  label?: string;
  /** 文件系统类型 */
  type?: string;
  /** 总容量（bytes） */
  total?: number;
  /** 已用（bytes） */
  used?: number;
  /** 使用率（%） */
  usage?: number;
  /** 该磁盘数据的采集时刻（磁盘按分钟异步采集，与其它指标的5秒节奏不同） */
  time?: string;
}

/** 系统静态信息 */
declare interface MonitorSystemInfo {
  /** 操作系统名称 */
  osName?: string;
  /** 操作系统版本 */
  osVersion?: string;
  /** 系统架构 */
  osArch?: string;
  /** 机器名 */
  hostName?: string;
  /** IP（多网卡逗号分隔） */
  ip?: string;
  /** 逻辑核数 */
  cpuCores?: number;
  /** 物理内存总量（bytes） */
  totalMemory?: number;
  /** 交换区总量（bytes） */
  totalSwap?: number;
  /** 开机时间（epoch毫秒） */
  bootTime?: string | number;
  /** 已运行时长（毫秒） */
  uptime?: string | number;
}

/** JVM 静态信息 */
declare interface MonitorJvmInfo {
  /** Java 版本 */
  javaVersion?: string;
  /** Java 厂商 */
  javaVendor?: string;
  /** JVM 名称 */
  jvmName?: string;
  /** JVM 版本 */
  jvmVersion?: string;
  /** JVM 启动时间（epoch毫秒） */
  startTime?: string | number;
  /** 直接缓冲已用（bytes） */
  directBufferUsed?: number;
  /** 直接缓冲容量（bytes） */
  directBufferCapacity?: number;
  /** 映射缓冲已用（bytes） */
  mappedBufferUsed?: number;
  /** 映射缓冲容量（bytes） */
  mappedBufferCapacity?: number;
}

/** 快照明细：每核CPU、内存池、GC收集器、磁盘挂载点、系统/JVM静态信息 */
declare interface MonitorDetail {
  /** 每核CPU使用率（%） */
  cpuCores?: number[];
  /** 内存池明细 */
  memoryPools?: MonitorMemoryPool[];
  /** GC 收集器明细 */
  gcs?: MonitorGc[];
  /** 磁盘挂载点明细 */
  disks?: MonitorDisk[];
  /** 系统静态信息 */
  system?: MonitorSystemInfo;
  /** JVM 静态信息 */
  jvm?: MonitorJvmInfo;
  /** 磁盘数据的采集时刻（可能早于快照时间） */
  diskTime?: string;
}

/** 实时快照（仅选中节点携带 detail） */
declare interface MonitorSnapshot {
  /** 采集节点ID */
  nodeId?: number;
  /** 集群节点标识（sys_node.nodeId，单机或未注册时为空） */
  nodeKey?: string;
  /** 节点IP（多网卡逗号分隔） */
  nodeIp?: string;
  /** 机器名 */
  hostName?: string;
  /** 采样时间（ISO 格式） */
  time?: string;
  /** 采样时间戳（毫秒） */
  timeMillis?: string | number;
  /** 整机CPU使用率（%） */
  cpuUsage?: number;
  /** 逻辑核数 */
  cpuCores?: number;
  /** 1分钟负载（Windows或不可用时为空） */
  loadAvg?: number;
  /** 物理内存总量（bytes） */
  memTotal?: number;
  /** 物理内存已用（bytes） */
  memUsed?: number;
  /** 物理内存使用率（%） */
  memUsage?: number;
  /** 交换区总量（bytes） */
  swapTotal?: number;
  /** 交换区已用（bytes） */
  swapUsed?: number;
  /** 全部物理磁盘聚合总容量（bytes） */
  diskTotal?: number;
  /** 全部物理磁盘聚合已用（bytes） */
  diskUsed?: number;
  /** 全部物理磁盘聚合使用率（%） */
  diskUsage?: number;
  /** 本进程CPU使用率（%） */
  procCpu?: number;
  /** 本进程常驻内存（bytes） */
  procRss?: number;
  /** 本进程PID */
  pid?: string | number;
  /** 本进程启动时间 */
  procStartTime?: string;
  /** JVM堆已用（bytes） */
  heapUsed?: number;
  /** JVM堆上限（bytes） */
  heapMax?: number;
  /** JVM堆已提交（bytes） */
  heapCommitted?: number;
  /** JVM非堆已用（bytes） */
  nonHeapUsed?: number;
  /** 元空间已用（bytes） */
  metaspaceUsed?: number;
  /** 元空间上限（bytes，-1表示不限） */
  metaspaceMax?: number;
  /** 累计GC次数 */
  gcCount?: number;
  /** 累计GC耗时（毫秒） */
  gcTime?: number;
  /** 老年代/Full收集器累计GC次数 */
  oldGcCount?: number;
  /** 老年代/Full收集器累计GC耗时（毫秒） */
  oldGcTime?: number;
  /** JVM当前线程数 */
  threadCount?: number;
  /** JVM线程数峰值 */
  threadPeak?: number;
  /** JVM已加载类数 */
  classLoaded?: number;
  /** JVM运行时长（毫秒） */
  jvmUptime?: number;
  /** 明细 */
  detail?: MonitorDetail;
}

/** 实时接口出参 */
declare interface MonitorLive {
  /** 全部在线节点最新快照（仅选中节点携带 detail） */
  snapshots: MonitorSnapshot[];
  /** 默认选中节点ID */
  selectedNodeId?: number;
  /** 服务端当前时间（epoch毫秒），用于计算数据滞后 */
  serverTime?: number;
  /** 是否已开启系统监控采集 */
  enabled?: boolean;
}

/** 历史采样行（不含明细大文本） */
declare interface MonitorSample {
  /** 行ID */
  id?: string;
  /** 采集节点ID */
  nodeId?: number;
  /** 节点IP */
  nodeIp?: string;
  /** 机器名 */
  hostName?: string;
  /** 采样时间（yyyy-MM-dd HH:mm:ss） */
  time?: string;
  /** 整机CPU使用率（%） */
  cpuUsage?: number;
  /** 逻辑核数 */
  cpuCores?: number;
  /** 1分钟负载 */
  loadAvg?: number;
  /** 物理内存总量（bytes） */
  memTotal?: number;
  /** 物理内存已用（bytes） */
  memUsed?: number;
  /** 物理内存使用率（%） */
  memUsage?: number;
  /** 交换区总量（bytes） */
  swapTotal?: number;
  /** 交换区已用（bytes） */
  swapUsed?: number;
  /** 磁盘聚合总容量（bytes） */
  diskTotal?: number;
  /** 磁盘聚合已用（bytes） */
  diskUsed?: number;
  /** 磁盘聚合使用率（%） */
  diskUsage?: number;
  /** 本进程CPU使用率（%） */
  procCpu?: number;
  /** 本进程常驻内存（bytes） */
  procRss?: number;
  /** JVM堆已用（bytes） */
  heapUsed?: number;
  /** JVM堆上限（bytes） */
  heapMax?: number;
  /** JVM堆已提交（bytes） */
  heapCommitted?: number;
  /** JVM非堆已用（bytes） */
  nonHeapUsed?: number;
  /** 元空间已用（bytes） */
  metaspaceUsed?: number;
  /** 元空间上限（bytes） */
  metaspaceMax?: number;
  /** 累计GC次数 */
  gcCount?: number;
  /** 累计GC耗时（毫秒） */
  gcTime?: number;
  /** 老年代/Full收集器累计GC次数 */
  oldGcCount?: number;
  /** 老年代/Full收集器累计GC耗时（毫秒） */
  oldGcTime?: number;
  /** JVM当前线程数 */
  threadCount?: number;
  /** JVM线程数峰值 */
  threadPeak?: number;
  /** JVM已加载类数 */
  classLoaded?: number;
  /** JVM运行时长（毫秒） */
  jvmUptime?: number;
}

/** 历史采样分页结果 */
declare interface MonitorHistoryPage {
  /** 当前页数据 */
  data: MonitorSample[];
  /** 总行数 */
  total: number;
}

/** 历史曲线点（服务端按时间桶聚合） */
declare interface MonitorSeriesPoint {
  /** 采样时间（yyyy-MM-dd HH:mm:ss） */
  time?: string;
  /** 采样时间戳（毫秒） */
  timeMillis?: string | number;
  /** 整机CPU使用率（%） */
  cpuUsage?: number;
  /** 物理内存使用率（%） */
  memUsage?: number;
  /** 磁盘聚合使用率（%） */
  diskUsage?: number;
  /** JVM堆已用（bytes） */
  heapUsed?: number;
  /** JVM非堆已用（bytes） */
  nonHeapUsed?: number;
  /** 元空间已用（bytes） */
  metaspaceUsed?: number;
  /** 累计GC次数 */
  gcCount?: number;
  /** 累计GC耗时（毫秒） */
  gcTime?: number;
  /** 老年代/Full收集器累计GC次数 */
  oldGcCount?: number;
  /** 老年代/Full收集器累计GC耗时（毫秒） */
  oldGcTime?: number;
}

/** 实时快照查询参数 */
declare interface ReqMonitorLive {
  /** 选中的节点ID，为空表示本节点 */
  nodeId?: number;
}

/** 实时趋势回填查询参数 */
declare interface ReqMonitorTrend {
  /** 采集节点ID */
  nodeId: number;
  /** 回填分钟数（默认与上限均为30） */
  minutes?: number;
}

/** 历史采样查询参数 */
declare interface ReqMonitorHistory extends ReqPage {
  /** 采集节点ID */
  nodeId?: number;
  /** 时间范围（闭区间，yyyy-MM-dd HH:mm:ss） */
  time?: string[];
}

/** 历史曲线查询参数 */
declare interface ReqMonitorSeries {
  /** 采集节点ID（必填） */
  nodeId: number;
  /** 时间范围（闭区间，yyyy-MM-dd HH:mm:ss） */
  time: string[];
}
