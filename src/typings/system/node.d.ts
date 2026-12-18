/** 集群节点主从角色 */
declare type ClusterNodeRole = "LEADER" | "FOLLOWER";

/** 集群节点状态：在线 / 排空中（停止接新任务） / 离线 */
declare type ClusterNodeStatus = "ONLINE" | "DRAINING" | "OFFLINE";

/** 集群节点视图（对齐后端 NodeInfo） */
declare interface ClusterNode {
  nodeId: string;
  host: string;
  port: number;
  advertiseUrl?: string;
  role: ClusterNodeRole;
  epoch: number;
  status: ClusterNodeStatus;
  heartbeatTime?: string;
  startTime?: string;
  version?: string;
}

/** 当前节点运行态（对齐后端 ClusterState） */
declare interface ClusterState {
  nodeId: string;
  leader: boolean;
  epoch: number;
  leaderNodeId?: string;
  leaderAdvertiseUrl?: string;
}
