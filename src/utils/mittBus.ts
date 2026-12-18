import mitt from "mitt";
import type { Result } from "@/api/interface";
import type { AxiosError } from "axios";

type Events = {
  openThemeDrawer: void;
  tokenInvalid: string | undefined; //token失效
  apiResultError: Result; //接口请求报错（http状态码是200，只是body里的code字段不是200或401）
  apiUnknownError: AxiosError; //接口请求报错（网络异常或者http状态码不是200）
  refreshIframe: string; //刷新iframe
  updateVersion: undefined; //前端需要更新版本
  deptChange: undefined; //部门信息变动
  roleChange: undefined; //角色信息变动
  postChange: undefined; //岗位信息变动
  resChange: undefined; //资源信息变动
  userChange: undefined; //用户信息变动
  menuChange: undefined; //菜单信息变动
  postStoreChange: undefined; //岗位信息变动
  deptStoreChange: undefined; //部门信息变动
  dyApiChange: undefined; //动态接口信息变动
  refreshCurrentPage: undefined; //刷新页面
  dyPageChange: undefined;
  noticeChange: undefined; //公告消息变动
  mustChangePwd: undefined; //需要强制修改密码（后端606，弹强制改密框）
};
const mittBus = mitt<Events>();

export default mittBus;
