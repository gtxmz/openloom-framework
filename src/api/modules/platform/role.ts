import http from "@/api";
import type { ReqRoleParams, ReqRoleUserParams, RoleBizPermNode, RoleGlobal, RoleStatus, RoleType, SimpleRoleType } from "@/typings/platform/role";

/**
 * 角色管理
 */
export const roleApi = () => {
  return {
    // 获取角色列表（字段较少）
    getSimpleRoleList: () => {
      return http.post<SimpleRoleType[]>("/role/simpleList");
    },
    //获取角色列表
    getRoleList: (params: ReqRoleParams) => {
      return http.post<RoleType[]>("/role/list", params);
    },
    deleteRoles: (ids: string[]) => {
      return http.post("/role/delete", ids);
    },
    changeStatus: (params: RoleStatus) => {
      return http.post("/role/changeStatus", params);
    },
    changeGlobal: (params: RoleGlobal) => {
      return http.post("/role/changeGlobal", params);
    },
    addOrUpdate: (role: RoleType) => {
      return http.post(`/role/addOrUpdate`, role);
    },
    // 模块-业务列表（模块平铺，供角色业务权限配置选择）
    getBizPermList: () => {
      return http.post<RoleBizPermNode[]>(`/role/bizPermList`);
    },
    getUserList: (params: ReqRoleUserParams) => {
      return http.post<UserType[]>(`/role/getUserList`, params);
    },
    deleteUsers: (roleId: string, userIds: string[]) => {
      return http.post(`/role/deleteUsers`, { roleId, userIds });
    },
    addUsers: (roleId: string, userIds: string[]) => {
      return http.post(`/role/addUsers`, { roleId, userIds });
    }
  };
};
