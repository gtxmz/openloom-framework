import http from "@/api";

const instance = {
  /** 仅文件夹使用（页面保存请走 saveDraft/publish） */
  addOrUpdate: (data: DynamicPage) => {
    return http.post(`/dyPage/addOrUpdate`, data);
  },
  /** 保存草稿：只写草稿与元数据，不改变当前生效内容 */
  saveDraft: (data: DynamicPage) => {
    return http.post<string>(`/dyPage/saveDraft`, data);
  },
  /** 发布：设计内容写入新版本并置为当前生效，清空草稿；返回是否实际产生了新版本。列表页仅传元数据（不传 schema，内容取草稿/当前生效版本） */
  publish: (data: Partial<DynamicPage> & Pick<DynamicPage, "name" | "isDir" | "sort" | "enable">) => {
    return http.post<boolean>(`/dyPage/publish`, data);
  },
  setEnable: (id: string, enable: boolean) => {
    return http.post(`/dyPage/setEnable`, { id, enable });
  },
  setShare: (id: string, shareable: boolean, shareLoginRequired: boolean) => {
    return http.post(`/dyPage/setShare`, { id, shareable, shareLoginRequired });
  },
  delete: (id: string) => {
    return http.post(`/dyPage/delete`, { id });
  },
  getById: (id: string) => {
    return http.post<DynamicPage>(`/dyPage/getById`, { id });
  },
  getTree: (params: any) => {
    return http.post<DynamicPage[]>(`/dyPage/getTree`, params);
  },
  getSchema: (id: string, config?: Record<string, any>) => {
    return http.post<string>(`/dyPage/getSchema`, { id }, config);
  },
  // 分享入口专用：后端强制校验页面分享开关，关闭时返回607
  getShareSchema: (id: string) => {
    return http.post<string>(`/dyPage/getShareSchema`, { id });
  },
  /** 分页查询版本历史（版本号倒序） */
  getVersions: (params: { id: string; pageNum: number; pageSize: number }) => {
    return http.post<VersionList<DynamicPageVersion>>(`/dyPage/getVersions`, params);
  },
  /** 恢复历史版本：切生效指针，不新增版本号；草稿保留 */
  restoreVersion: (id: string, version: number) => {
    return http.post(`/dyPage/restoreVersion`, { id, version });
  },
  /** 删除非当前生效版本 */
  deleteVersion: (id: string, version: number) => {
    return http.post(`/dyPage/deleteVersion`, { id, version });
  }
};

export const dyPageApi = () => instance;
