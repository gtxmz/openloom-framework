import http from "@/api";
import type { PageResult } from "@/api/interface";

export const taskApi = () => {
  return {
    getList: (params: any) => {
      return http.post<PageResult<Task>>("/master/task/list", params);
    },
    getLogList: (params: any) => {
      return http.post<PageResult<TaskLog>>("/master/task/logList", params);
    },
    getBuildInList: () => {
      return http.post<Task[]>(`/master/task/buildInList`);
    },
    addOrUpdate: (task: Task) => {
      return http.post("/master/task/addOrUpdate", task);
    },
    runOnce: (id: string) => {
      return http.post("/master/task/runOnce", { id });
    },
    changeStatus: (id: string, enable: boolean) => {
      return http.post("/master/task/changeStatus", { id, enable });
    },
    changeConcurrent: (id: string, concurrent: boolean) => {
      return http.post("/master/task/changeConcurrent", { id, concurrent });
    },
    changeScheduleMode: (id: string, scheduleMode: TaskScheduleMode) => {
      return http.post("/master/task/changeScheduleMode", { id, scheduleMode });
    },
    fireList: (params: ReqTaskFireParams) => {
      return http.post<PageResult<TaskFire>>("/master/task/fireList", params);
    },
    replayFire: (fireId: string) => {
      return http.post("/master/task/replayFire", { fireId });
    },
    delete: (ids: string[]) => {
      return http.post("/master/task/delete", ids);
    },
    clearLog: () => {
      return http.post("/master/task/clearLog");
    },
    /** 查询脚本版本历史（最多保留最近 20 个版本） */
    getVersions: (taskId: string) => {
      return http.post<VersionList<TaskVersion>>("/master/task/versions", { taskId });
    },
    /** 恢复历史脚本：生成新版本并重新调度，任务配置不变 */
    restoreVersion: (taskId: string, version: number) => {
      return http.post("/master/task/restoreVersion", { taskId, version });
    }
  };
};
