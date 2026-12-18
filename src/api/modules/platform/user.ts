import type { PageResult } from "@/api/interface";
import http from "@/api";
import { objectToUrlParams } from "@/utils";

/**
 * 用户管理模块
 */
export const userApi = () => {
  return {
    // 获取当前用户信息
    getUserInfo: () => {
      return http.post<UserInfo>("/user/info");
    },
    // 获取用户列表
    getUserList: (params: ReqUserParams) => {
      return http.post<PageResult<UserType>>(`/user/list`, params);
    },
    getSimpleUserPageList: (params: ReqUserParams, url?: string) => {
      return http.post<PageResult<SimpleUserType>>(url ? url : `/user/simplePageList`, params);
    },
    getSimpleUserList: (params: SimpleReqUserParams, url?: string) => {
      return http.post<SimpleUserType[]>(url ? url : `/user/simpleList`, params);
    },
    getUserListByIds: (ids: string[], compId: string) => {
      return http.post<UserType[]>(`/user/listByIds`, { ids, compId });
    },
    // 按账号批量查询用户简要信息（账号忽略大小写；工作流按账号回显等场景使用）
    getUsersByAccounts: (accounts: string[], compId?: string) => {
      return http.post<SimpleUserType[]>(`/user/listByAccounts`, { accounts, compId });
    },
    // 按ID查询用户简要信息（人员卡片用，compId省略由后端回落当前租户）
    getUsersByIds: (ids: string[]) => {
      return http.post<SimpleUserType[]>(`/user/listByIds`, { ids });
    },
    // 新增用户
    addUser: (params: { id: string }) => {
      return http.post(`/user/add`, params);
    },
    // 编辑用户
    editUser: (params: { id: string }) => {
      return http.post(`/user/update`, params);
    },
    // 更新用户状态
    updateStatus: (params: { id: string; enable: boolean }) => {
      return http.post(`/user/updateStatus`, params);
    },
    // 更新用户是否域用户
    updateAdUser: (params: { id: string; adUser: boolean }) => {
      return http.post(`/user/updateAdUser`, params);
    },
    // 解绑指定用户的登录令牌（TOTP）（仅超级管理员）
    unbindUserTotp: (userId: string) => {
      return http.post(`/user/unbindTotp`, { userId });
    },
    // 删除用户
    deleteUser: (params: { id: string }) => {
      return http.post(`/user/delete`, params);
    },
    batchDeleteUser: (params: string[]) => {
      return http.post(`/user/deleteList`, params);
    },
    // 修改自己的密码
    updatePwd: (params: { oldPwd: string; newPwd: string }) => {
      return http.post(`/user/updatePwd`, params);
    },
    // 重置用户密码
    resetUserPassWord: (params: { id: string }) => {
      return http.post(`/user/resetPwd`, params);
    },
    updateAvatar: (file: File | null) => {
      if (file) {
        let formData = new FormData();
        formData.append("file", file);
        return http.post(`/user/updateAvatar`, formData);
      } else {
        return http.post(`/user/updateAvatar`);
      }
    },
    uploadAvatar: (file: File) => {
      let formData = new FormData();
      formData.append("file", file);
      return http.post<string>(`/user/uploadAvatar`, formData);
    },
    //下载用户数据导入模板
    downloadUserTemplate: () => {
      return http.download(`/user/exportTemplate`);
    },
    // 导出用户数据
    exportUserInfoByNewWindow: (params: any) => {
      const urlParams = objectToUrlParams(params);
      window.open(`/api/user/export${urlParams.length > 0 ? "?" : ""}` + urlParams, "_blank");
    },
    // 导出用户数据
    exportUserInfo: (params: ReqUserParams) => {
      return http.download(`/user/export`, params);
    }
  };
};
