import http from "@/api";
import type { PageResult } from "@/api/interface";

/* AI模型管理 */
export const aiModelApi = () => {
  return {
    getList: (params: ReqAiModelParams) => {
      return http.post<PageResult<AiModelVO>>("/aiModel/list", params);
    },
    getById: (id: string) => {
      return http.post<AiModel>("/aiModel/get", { id });
    },
    getLabelValueList: (type?: AiModelType) => {
      return http.post<LabelValue[]>("/aiModel/labelValueList", type ? { type } : {});
    },
    //测试连通性（apiKey为空且id非空时取库内已存密钥）
    test: (model: AiModel) => {
      return http.post("/aiModel/test", model);
    },
    add: (model: AiModel) => {
      return http.post("/aiModel/add", model);
    },
    update: (model: AiModel) => {
      return http.post("/aiModel/update", model);
    },
    delete: (ids: string[]) => {
      return http.post("/aiModel/delete", ids);
    }
  };
};

/* AI知识库管理 */
export const aiKbApi = () => {
  return {
    getList: (params: ReqAiKbParams) => {
      return http.post<PageResult<AiKbVO>>("/aiKb/list", params);
    },
    getById: (id: string) => {
      return http.post<AiKb>("/aiKb/get", { id });
    },
    getLabelValueList: () => {
      return http.post<LabelValue[]>("/aiKb/labelValueList");
    },
    add: (kb: AiKb) => {
      return http.post("/aiKb/add", kb);
    },
    update: (kb: AiKb) => {
      return http.post("/aiKb/update", kb);
    },
    delete: (ids: string[]) => {
      return http.post("/aiKb/delete", ids);
    }
  };
};

/* AI知识库文档 */
export const aiKbDocApi = () => {
  return {
    getList: (params: ReqAiKbDocParams) => {
      return http.post<PageResult<AiKbDoc>>("/aiKbDoc/list", params);
    },
    //上传文档（多文件，字段名kbId与files）
    upload: (kbId: string, files: File[]) => {
      const formData = new FormData();
      formData.append("kbId", kbId);
      files.forEach(file => formData.append("files", file));
      return http.post("/aiKbDoc/upload", formData);
    },
    //重新编码（重新解析、分块、向量化）
    reencode: (docId: string) => {
      return http.post("/aiKbDoc/reencode", { docId });
    },
    delete: (docIds: string[]) => {
      return http.post("/aiKbDoc/delete", docIds);
    },
    //文档抽取的图片列表（管理端预览）
    getImages: (docId: string) => {
      return http.post<AiChatReferenceImage[]>("/aiKbDoc/images", { docId });
    }
  };
};

/* AI应用管理 */
export const aiAppApi = () => {
  return {
    getList: (params: ReqAiAppParams) => {
      return http.post<PageResult<AiAppVO>>("/aiApp/list", params);
    },
    getById: (id: string) => {
      return http.post<AiApp>("/aiApp/get", { id });
    },
    //已发布应用下拉（供动态页面设计器选择）
    getPublishedList: () => {
      return http.post<LabelValue[]>("/aiApp/publishedList");
    },
    add: (app: AiApp) => {
      return http.post("/aiApp/add", app);
    },
    update: (app: AiApp) => {
      return http.post("/aiApp/update", app);
    },
    delete: (ids: string[]) => {
      return http.post("/aiApp/delete", ids);
    },
    //发布应用（发布后可在动态页面聊天组件中选用）
    publish: (id: string) => {
      return http.post("/aiApp/publish", { id });
    },
    //取消发布（回到草稿，不可再被聊天组件选用）
    unpublish: (id: string) => {
      return http.post("/aiApp/unpublish", { id });
    }
  };
};

/* AI聊天（用户侧会话与消息查询） */
export const aiChatApi = () => {
  return {
    //当前用户会话分页（仅登录用户自己的会话）
    getSessions: (params: ReqAiChatSessionParams) => {
      return http.post<PageResult<AiChatSession>>("/aiChat/sessions", params);
    },
    //会话消息列表（最近500条，按seq升序）
    getMessages: (sessionId: string) => {
      return http.post<AiChatMessage[]>("/aiChat/messages", { sessionId });
    },
    deleteSession: (sessionId: string) => {
      return http.post("/aiChat/deleteSession", { sessionId });
    },
    //管理端：应用下全部用户会话分页（回填发起用户姓名与消息条数）
    getRecordList: (params: ReqAiChatRecordParams) => {
      return http.post<PageResult<AiChatRecordSession>>("/aiChatRecord/list", params);
    },
    //管理端：应用下有聊天记录的人员分页（姓名模糊搜索）
    getRecordUsers: (params: ReqAiChatRecordUserParams) => {
      return http.post<PageResult<AiChatRecordUser>>("/aiChatRecord/users", params);
    },
    //管理端：会话消息列表（最近500条，按seq升序，不校验会话归属）
    getRecordMessages: (sessionId: string) => {
      return http.post<AiChatMessage[]>("/aiChatRecord/messages", { sessionId });
    },
    //管理端：删除会话（级联删除消息，不可恢复）
    deleteRecordSession: (sessionId: string) => {
      return http.post("/aiChatRecord/delete", { sessionId });
    }
  };
};
