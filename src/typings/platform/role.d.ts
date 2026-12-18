declare interface SimpleRoleType {
  id: string;
  code: string;
  name: string;
  global: boolean;
  menuList?: string[];
  resList?: string[];
  remark?: string;
}

declare interface RoleBizPerm {
  businessId: string;
  perms: string[];
}

declare interface RoleBizPermBusiness {
  id: string;
  name: string;
}

declare interface RoleBizPermNode {
  id: string;
  name: string;
  businesses?: RoleBizPermBusiness[];
}

declare interface RoleType extends SimpleRoleType {
  enable: boolean;
  sort: number;
  resIncludeSubList?: string[];
  bizPermList?: RoleBizPerm[];
}

declare interface RoleDialogProps {
  form: RoleType;
  dialog: {
    show: boolean;
    mode: OpenDialogType;
  };
  menuData?: SimpleMenu[];
  menuDataLoading?: boolean;
  resData?: SimpleTreeType[];
  resDataLoading?: boolean;
}

declare interface RoleGlobal {
  id: string;
  global: boolean;
}

declare interface RoleStatus {
  id: string;
  enable: boolean;
}

export interface ReqRoleParams extends ReqPage {
  code: string;
  name: string;
  status: number;
  global: boolean;
}

export interface ReqRoleUserParams extends ReqPage {
  roleId: string;
  account?: string;
  name?: string;
  email?: string;
  phone?: string;
  gender?: "MAN" | "WOMAN" | "UNKNOWN";
  enable?: boolean;
  overdueTime?: string[];
}
