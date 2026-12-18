declare interface SimpleUserType extends DefaultRow {
  id: string;
  account: string;
  name: string;
  gender: "MAN" | "WOMAN" | "UNKNOWN";
  postNames: string[];
  deptNames: string[];
}

declare interface UserType extends SimpleUserType {
  roles: string[];
  posts: string[];
  mainPost?: string; //主岗位，当岗位有多个时需要指定
  depts: string[];
  personType: string; //人员类型（字典 user_person_type：INTERNAL 内部员工等）
  phone?: string;
  email?: string;
  password?: string;
  enable: boolean;
  overdueTime?: string;
  describe?: string;
  compAdmin: boolean;
  aduser: boolean;
  idCard?: string;
  avatar?: string;
  totpBound?: boolean; //是否已绑定登录令牌（TOTP）
  parentUserId?: string; //上级用户ID，为空表示已到顶（如董事长）
  approvalLevel?: number; //审批等级，数值越大级别越高（0~999）
}

declare interface UserInfo {
  userName: string; //用户账号
  name: string; //用户名称
  avatar?: string;
  deptName?: string;
  postName?: string;
  compAdmin?: boolean; //是否公司/租户管理员（超管恒为true）
  totpBound?: boolean; //是否已绑定登录令牌（TOTP）
  totpLoginEnabled?: boolean; //登录时是否校验令牌动态码（未绑定时为空）
  mustChangePwd?: boolean; //密码为管理员设置的初始/重置密码或系统默认密码，登录后需强制修改
}

declare interface ReqUserParams extends ReqPage {
  ids?: string[];
  userName?: string;
  gender?: number;
  idCard?: string;
  email?: string;
  address?: string;
  createTime?: string[];
  status?: number;
  compId?: string;
  roleIds?: string[]; //按角色筛选（与部门/岗位筛选取交集；空=不限制）
}

declare interface SimpleReqUserParams {
  ids?: string[];
  userName?: string;
  gender?: number;
  idCard?: string;
  email?: string;
  address?: string;
  createTime?: string[];
  status?: number;
  compId?: string;
  deptId?: string;
  deptIds?: string[];
  postId?: string;
  postIds?: string[];
  allowDisabledUser?: boolean;
  includeSub?: boolean;
  roleIds?: string[]; //按角色筛选（与部门/岗位筛选取交集；空=不限制）
}

declare interface ResUserList extends DefaultRow {
  id: string;
  username: string;
  gender: number;
  user: { detail: { age: number } };
  idCard: string;
  email: string;
  address: string;
  createTime: string;
  status: number;
  avatar: string;
  photo: any[];
  children?: ResUserList[];
}

declare interface ResStatus {
  userLabel: string;
  userValue: number;
}

declare interface ResGender {
  genderLabel: string;
  genderValue: number;
}

declare interface ResDepartment {
  id: string;
  name: string;
  children?: ResDepartment[];
}

declare interface ResRole {
  id: string;
  name: string;
  children?: ResDepartment[];
}

declare interface UserDialogProps {
  form: UserType;
  dialog: {
    show: boolean;
    mode: OpenDialogType;
  };
  postData: SimpleTreeType[];
  postDataLoading: boolean;
  roleData: SimpleRoleType[];
  roleDataLoading: boolean;
  deptData?: SimpleTreeType[];
  deptDataLoading?: boolean;
}

declare interface UserSelectProps {
  list: UserType[];
  showDialog: boolean;
  limit: number;
}
