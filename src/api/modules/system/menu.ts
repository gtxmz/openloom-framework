import http from "@/api";

export const menuApi = () => {
  return {
    getSimpleTree: (param?: any) => {
      return http.post<SimpleMenu[]>("/menu/getSimpleTree", param);
    },
    getTree: (param?: any) => {
      return http.post<MenuProps[]>("/menu/getTree", param);
    },
    /** 查询指定层级下现有菜单的最大排序值（parentId 为空表示顶级） */
    getMaxSort: (platform: MenuProps["platform"], parentId?: string) => {
      return http.post<number>("/menu/getMaxSort", { platform, parentId: parentId || undefined });
    },
    addOrUpdate: (menu: MenuProps) => {
      return http.post("/menu/addOrUpdate", menu);
    },
    delete: (id: string) => {
      return http.post("/menu/delete", { id: id });
    },
    changeStatus: (id: string, enable: boolean) => {
      return http.post("/menu/changeStatus", { id, enable });
    }
  };
};
