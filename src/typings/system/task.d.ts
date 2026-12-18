declare interface ReqTaskParams extends ReqPage {
  name?: string;
  enable?: boolean;
}

declare interface Task {
  id?: string;
  name: string;
  description?: string;
  script: string;
  /** cron 表达式（非必填；为空时任务强制停用，仅支持手动立即执行一次） */
  cronExpression?: string;
  timeout?: number; //脚本执行超时（秒），留空按场景默认
  enable: boolean;
  lastRunTime?: string;
  nextRunTime?: string;
  concurrent: boolean;
  /** 调度语义：CLUSTER_SINGLE=全集群单次；ALL_NODES=每节点各一次；LEADER_ONLY=仅主节点 */
  scheduleMode?: TaskScheduleMode;
  runOnce: boolean;
  userId?: string;
  compId?: string;
  user?: string;
  company?: string;
  /** 当前脚本版本号（仅脚本内容变化时 +1；存量任务为 0） */
  version?: number;
  /** 任务类型：SCRIPT=脚本任务（缺省）；DATA_FLOW=数据处理流任务 */
  taskType?: TaskType;
  /** 数据处理流定义（JSON 字符串，taskType=DATA_FLOW 时必填；随任务保存即生效） */
  flowDefinition?: string;
  /** 调度时区（如 Asia/Shanghai，空回退 Asia/Shanghai） */
  zone?: string;
}

declare type TaskType = "SCRIPT" | "DATA_FLOW";

/** 调度语义：全集群单次 / 每节点各一次 / 仅主节点 */
declare type TaskScheduleMode = "CLUSTER_SINGLE" | "ALL_NODES" | "LEADER_ONLY";

/** 计划执行记录查询参数 */
declare interface ReqTaskFireParams extends ReqPage {
  jobKey?: string;
  taskId?: string;
  status?: TaskFireStatus;
  triggerType?: TaskFireTriggerType;
  scheduleMode?: TaskScheduleMode;
  /** 计划触发时刻闭区间 [开始, 结束] */
  fireTime?: string[];
}

declare type TaskFireStatus = "PENDING" | "CLAIMED" | "RUNNING" | "SUCCESS" | "FAILED" | "SKIPPED" | "MISSED" | "RETRY" | "STALE";

declare type TaskFireTriggerType = "CRON" | "MANUAL" | "RETRY" | "MISFIRE" | "REPLAY";

/** 计划执行记录（计划 vs 实际） */
declare interface TaskFire {
  id: string;
  jobKey: string;
  taskId?: string;
  fireTime: string;
  nodeScope: string;
  scheduleMode: TaskScheduleMode;
  triggerType: TaskFireTriggerType;
  status: TaskFireStatus;
  nodeId?: string;
  attempts?: number;
  maxAttempts?: number;
  nextRetryTime?: string;
  finishTime?: string;
  error?: string;
  resultRef?: string;
}

/** 任务脚本历史版本行 */
declare interface TaskVersion {
  id: string;
  /** 所属任务ID */
  taskId: string;
  /** 版本号 */
  version: number;
  /** 该版本的脚本内容 */
  script?: string;
  /** 保存人ID */
  createBy?: string;
  /** 保存人姓名（后端回填） */
  createByName?: string;
  /** 保存时间 */
  createTime?: string;
}

declare interface TaskDialogProps {
  form: Task;
  dialog: {
    show: boolean;
    mode: OpenDialogType;
  };
}
declare interface TaskLog {
  id: string;
  taskId?: string;
  nodeId?: number;
  name: string;
  success?: boolean; //为空则说明还在执行中
  stackTrace: string;
  time: string;
  cost?: string | number; //为空则说明还在执行中
  user: string;
  method: string;
  machineIp: string;
}
