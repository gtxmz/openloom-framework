declare interface MenuDialogProps {
  form: MenuProps;
  dialog: {
    show: boolean;
    mode: OpenDialogType;
  };
  menuTree: MenuProps[];
  /** 从操作列点击新增时上级目录是否锁定（不可修改） */
  parentLocked?: boolean;
}

declare interface SimpleMenu extends SimpleTreeType {
  platform: "PC" | "MOBILE";
  /** 上级菜单 id（getSimpleTree 返回，用于按平台重建树） */
  parentId?: string;
}

declare interface MenuProps {
  id?: string;
  parentId?: string; //
  title: string; //
  //MENU类型原显示为菜单，后改名为静态页面
  type: "MENU" | "DIR" | "BTN" | "FINE_REPORT" | "DYNAMIC_PAGE";
  platform: "PC" | "MOBILE";
  path?: string; //
  sort: number; //
  redirect?: string; //
  icon?: string; //
  component?: string | ComputedRef<string>; //
  dynamicPageId?: string; //动态页面的id
  url?: string; //
  reportUrl?: string;
  perms?: string; //
  isHide: boolean; //
  isKeepAlive: boolean; //
  isAffix: boolean; //
  isFull: boolean; //
  isIframe: boolean; //
  isSystem: boolean; //
  showUserInfo?: boolean; //
  global: boolean;
  children?: MenuProps[];
  disabled?: boolean; //后端无该字段，是为了兼容前端树形组件中节点是否可用而增加，由前端根据enable字段及其他条件计算得到
  enable: boolean;
  remark?: string;
}
