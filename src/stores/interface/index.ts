export type LayoutType = "vertical" | "columns";

export type AssemblySizeType = "large" | "default" | "small";

export type LanguageType = "zh" | "en" | null;

/* GlobalState */
export interface GlobalState {
  layout: LayoutType;
  assemblySize: AssemblySizeType;
  maximize: boolean;
  primary: string;
  isDark: boolean;
  isGrey: boolean;
  isWeak: boolean;
  //asideInverted: boolean;
  //headerInverted: boolean;
  isCollapse: boolean;
  // 侧边栏菜单宽度（展开状态，可拖拽调节）
  menuWidth: number;
  accordion: boolean;
  //watermark: boolean;
  // breadcrumb: boolean;
  // breadcrumbIcon: boolean;
  // tabs: boolean;
  tabsIcon: boolean;
  footer: boolean;
  title: string;
  // 公司/租户名称（参数配置开启显示时由 /auth/getTitle 下发，为空表示不显示）
  companyName: string;
}

/* UserState */
export interface UserState {
  userInfo: UserInfo;
}

/* tabsMenuProps */
export interface TabsMenuProps {
  icon: string;
  title: string;
  path: string;
  name: string;
  close: boolean;
  isKeepAlive: boolean;
  isAffix: boolean;
}
export interface iframeUrl {
  url: string;
  path: string;
}
/* TabsState */
export interface TabsState {
  tabsMenuList: TabsMenuProps[];
  iframeUrlList: iframeUrl[];
}

/* AuthState */
export interface AuthState {
  authButtonList: string[];
  authMenuList: Menu.MenuOptions[];
  allList: Menu.MenuOptions[];
  isSuperAdmin: boolean;
  //isAdmin: boolean;
}

/* KeepAliveState */
export interface KeepAliveState {
  keepAliveName: string[];
}

export interface PostState {
  simplePostList: SimpleTreeType[];
}

export interface DeptState {
  simpleDeptList: SimpleTreeType[];
}
