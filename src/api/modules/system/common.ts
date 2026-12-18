import http from "@/api";

export const common = () => {
  return {
    /** 申请业务数据草稿ID（创建模式文件上传用） */
    prepareDraft: (params: { businessId: string; modelId: string }) => {
      return http.post<string>("/common/prepareDraft", params);
    }
  };
};
