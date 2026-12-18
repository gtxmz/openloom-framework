import http from "@/api";

/** 在线组件 API */
export const onlineCompApi = () => {
  return {
    /** 列表查询 */
    getList: (param: ReqOnlineCompListParams) => {
      return http.post<OnlineComp[]>("/onlineComp/list", param);
    },
    /** 详情（含草稿源码与产物） */
    getById: (id: string) => {
      return http.post<OnlineComp>("/onlineComp/getById", { id });
    },
    /** 保存草稿（前端编译成功后提交源码 + 产物） */
    saveDraft: (data: OnlineComp) => {
      return http.post<string>("/onlineComp/saveDraft", data);
    },
    /** 发布（草稿冻结为新版本，返回新版本号；0=无变更） */
    publish: (id: string) => {
      return http.post<number>("/onlineComp/publish", { id });
    },
    /** 版本列表（分页） */
    getVersions: (param: { id: string; pageNum: number; pageSize: number }) => {
      return http.post<VersionList<OnlineCompVersion>>("/onlineComp/getVersions", param);
    },
    /** 版本内容（version 不传=当前草稿，无草稿取当前生效内容） */
    getVersionContent: (param: { id: string; version?: number }) => {
      return http.post<OnlineCompVersionContent>("/onlineComp/getVersionContent", param);
    },
    /** 恢复历史版本为当前生效内容（草稿保留不动） */
    restoreVersion: (id: string, version: number) => {
      return http.post("/onlineComp/restoreVersion", { id, version });
    },
    /** 删除历史版本（当前生效版本不可删） */
    deleteVersion: (id: string, version: number) => {
      return http.post("/onlineComp/deleteVersion", { id, version });
    },
    /** 引用检查（当前生效、草稿与历史版本） */
    getReferences: (id: string) => {
      return http.post<OnlineCompRefs>("/onlineComp/references", { id });
    },
    /** 启用/停用 */
    setEnable: (id: string, enable: boolean) => {
      return http.post("/onlineComp/setEnable", { id, enable });
    },
    /** 删除 */
    delete: (id: string) => {
      return http.post("/onlineComp/delete", { id });
    },
    /** 已发布物料元数据（设计器物料注册） */
    getMaterials: () => {
      return http.post<OnlineCompMaterial[]>("/onlineComp/materials");
    },
    /** 已发布产物（页面运行时） */
    getArtifact: (param: { code: string; platform: "pc" | "mobile" }) => {
      return http.post<OnlineCompArtifact>("/onlineComp/artifact", param);
    },
    /** 草稿产物（设计器预览草稿） */
    getDraftArtifact: (param: { code: string; platform: "pc" | "mobile" }) => {
      return http.post<OnlineCompArtifact>("/onlineComp/draftArtifact", param);
    }
  };
};
