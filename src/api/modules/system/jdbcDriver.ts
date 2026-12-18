import http from "@/api";

export const jdbcDriverApi = () => {
  return {
    /** 全部数据库类型配置（上传选类型、列表类型筛选枚举） */
    getTypes: () => {
      return http.post<DataSourceConfig[]>("/master/jdbcDriver/types");
    },
    /** 驱动列表（非分页，支持类型、名称筛选） */
    getList: (params?: ReqJdbcDriverParams) => {
      return http.post<JdbcDriver[]>("/master/jdbcDriver/list", params);
    },
    /** 驱动详情（含文件清单） */
    detail: (id: string) => {
      return http.post<JdbcDriver>("/master/jdbcDriver/detail", { id });
    },
    /** 上传驱动 JAR（主包 + 依赖包，多文件），后端自动解析 Driver 实现类 */
    upload: (files: File[], configId: string, name: string, remark?: string) => {
      const formData = new FormData();
      files.forEach(file => formData.append("files", file));
      formData.append("configId", configId);
      formData.append("name", name);
      if (remark) formData.append("remark", remark);
      return http.post<JdbcDriver>("/master/jdbcDriver/upload", formData);
    },
    /** 修改元信息与默认驱动类（不支持替换文件） */
    update: (data: JdbcDriver) => {
      return http.post("/master/jdbcDriver/update", data);
    },
    /** 启用/停用（停用只影响新建数据源时的选择） */
    enable: (id: string, enable: boolean) => {
      return http.post("/master/jdbcDriver/enable", { id, enable });
    },
    /** 删除（被数据源引用时后端拒绝） */
    delete: (id: string) => {
      return http.post("/master/jdbcDriver/delete", { id });
    }
  };
};
