import http from "@/api";
import type { CustomAxiosRequestConfig } from "@/api";
import type { PageResult } from "@/api/interface";

export const dyApi = () => {
  return {
    getById: (id: string) => {
      return http.get<DynamicApi>(`/dyApi/getById?id=${id}`);
    },
    getList: (param: any) => {
      return http.post<PageResult<DynamicApi>>("/dyApi/list", param);
    },
    /** 保存草稿：元数据即时保存，设计定义只进草稿，不改变当前生效版本 */
    saveDraft: (data: DynamicApi) => {
      return http.post<string>("/dyApi/saveDraft", data);
    },
    /** 发布：完整校验后设计定义写入新版本并置为当前生效；返回是否实际产生了新版本。metaOnly=true 时仅同步元数据，设计内容取草稿/当前生效版本（列表页发布用） */
    publish: (
      data: Partial<DynamicApi> & Pick<DynamicApi, "name" | "path" | "methods" | "enable"> & { metaOnly?: boolean }
    ) => {
      return http.post<boolean>("/dyApi/publish", data);
    },
    /** 分页查询版本历史（版本号倒序） */
    getVersions: (params: { id: string; pageNum: number; pageSize: number }) => {
      return http.post<VersionList<DynamicApiVersion>>("/dyApi/getVersions", params);
    },
    /** 恢复历史版本：切生效指针并重建脚本缓存，不新增版本号；草稿保留 */
    restoreVersion: (id: string, version: number) => {
      return http.post("/dyApi/restoreVersion", { id, version });
    },
    /** 删除非当前生效版本 */
    deleteVersion: (id: string, version: number) => {
      return http.post("/dyApi/deleteVersion", { id, version });
    },
    delete: (id: string) => {
      return http.post("/dyApi/delete", { id });
    },
    //调试执行接口草稿（未保存可调；multipart 提交——__payload__ 承载参数描述，文本 query 键值平铺为表单字段、文件按字段名上传，与真实请求同构）
    debug: (params: DyApiDebugParams, files?: { key: string; file: File }[]) => {
      const formData = new FormData();
      formData.append("__payload__", JSON.stringify(params));
      Object.entries(params.query || {}).forEach(([key, value]) => formData.append(key, value));
      (files || []).forEach(item => formData.append(item.key, item.file));
      return http.post<DyApiDebugResult>("/dyApi/debug", formData);
    },
    //推算响应字段（表绑定=表列元数据；手写SQL=示例参数真实查询的结果集元数据）
    inferFields: (params: DyApiDebugParams) => {
      return http.post<DyApiField[]>("/dyApi/inferFields", params);
    },
    //数据源的表/视图清单（dsName 为空=默认数据源）；silent 供补全/诊断等后台场景使用，失败不弹全局错误
    metaTables: (dsName?: string, options?: Pick<CustomAxiosRequestConfig, "silent">) => {
      return http.post<DyApiTableMeta[]>("/dyApi/metaTables", { dsName }, options as CustomAxiosRequestConfig);
    },
    //表/视图的列元数据（字段提示、租户列选择用）；silent 同上
    metaColumns: (dsName: string | undefined, table: string, options?: Pick<CustomAxiosRequestConfig, "silent">) => {
      return http.post<DyApiField[]>("/dyApi/metaColumns", { dsName, table }, options as CustomAxiosRequestConfig);
    },
    //按接口路径取已存储的响应字段结构（动态页面设计器用）
    responseFields: (path: string) => {
      return http.post<DyApiField[]>("/dyApi/responseFields", { path });
    },
    //校验草稿配置（AI 生成用：复用保存/发布同一套校验，只读、不落库）
    validateDraft: (data: DynamicApi) => {
      return http.post<DyApiValidateResult>("/dyApi/validateDraft", data);
    }
  };
};
