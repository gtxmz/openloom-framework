import http from "@/api";

export const nodeApi = () => {
  return {
    getList: () => {
      return http.post<ClusterNode[]>("/master/node/list");
    },
    getCurrent: () => {
      return http.post<ClusterState>("/master/node/current");
    },
    getDetail: (nodeId: string) => {
      return http.post<ClusterNode>("/master/node/detail", { nodeId });
    },
    offline: (nodeId: string) => {
      return http.post("/master/node/offline", { nodeId });
    },
    drain: (nodeId: string, draining: boolean) => {
      return http.post("/master/node/drain", { nodeId, draining });
    }
  };
};
