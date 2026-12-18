/* Menu */
declare namespace Menu {
  interface MenuOptions {
    id: string;
    path: string;
    name: string;
    type: "MENU" | "DIR" | "BTN" | "FINE_REPORT" | "DYNAMIC_PAGE";
    component?: string | (() => Promise<unknown>);
    redirect?: string;
    meta: MetaProps;
    children?: MenuOptions[];
    allSource?: string[];
    title?: string;
  }

  interface MetaProps {
    icon: string;
    title: string;
    activeMenu?: string;
    url?: string;
    reportUrl?: string;
    dynamicPageId?: string;
    isIframe?: boolean;
    isHide: boolean;
    isFull: boolean;
    isAffix: boolean;
    isKeepAlive: boolean;
    showUserInfo?: boolean;
  }
}

/* FileType */
declare namespace File {
  type ImageMimeType =
    | "image/apng"
    | "image/bmp"
    | "image/gif"
    | "image/jpeg"
    | "image/pjpeg"
    | "image/png"
    | "image/svg+xml"
    | "image/tiff"
    | "image/webp"
    | "image/x-icon";

  type ExcelMimeType = "application/vnd.ms-excel" | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
}

/* 简单的树形结构数据 */
declare interface SimpleTreeType {
  id: string;
  /** 业务编码（部门/岗位等有编码的树返回，菜单等无编码的树不返回） */
  code?: string;
  name: string;
  disabled?: boolean;
  children?: SimpleTreeType[];
}

/* 简单的通用业务数据类型 */
declare interface BaseType {
  id: string;
  code: string;
  name: string;
}

/* Vite */
declare type Recordable<T = any> = Record<string, T>;

declare interface ViteEnv {
  VITE_USER_NODE_ENV: "development" | "production" | "test";
  //VITE_GLOB_APP_TITLE: string;
  VITE_PORT: number;
  VITE_OPEN: boolean;
  VITE_ROUTER_MODE: "hash" | "history";
  VITE_BUILD_COMPRESS: "gzip" | "brotli" | "gzip,brotli" | "none";
  VITE_BUILD_COMPRESS_DELETE_ORIGIN_FILE: boolean;
  VITE_PUBLIC_PATH: string;
  VITE_API_URL: string;
  VITE_PROXY: [string, string][];
  VITE_ADSSO_URL: string;
  VITE_COMPID: string;
  VITE_AD_AUTO_LOGIN: string;
  VITE_COOKIES_MSG_KEY: string;
  VITE_COOKIES_MSG_TYPE: string;
}

interface ImportMetaEnv extends ViteEnv {
  __: unknown;
}

/* __APP_INFO__ */
declare const __APP_INFO__: {
  pkg: {
    name: string;
    version: string;
    dependencies: Recordable<string>;
    devDependencies: Recordable<string>;
  };
  lastBuildTime: string;
  versionNumber: number;
};

declare interface TableSort {
  prop: string;
  asc: boolean;
}

// 分页请求参数
declare interface ReqPage {
  pageNum: number;
  pageSize: number;
  sort?: TableSort;
}

declare interface Page {
  pageSize: number;
  total: number;
  currentPage: number;
}

declare interface LabelValue {
  label: string;
  value: string | number;
}

declare type OpenDialogType = "add" | "update" | "view";

declare type OpenDialogTypeWithoutView = "add" | "update";

declare interface BaseTreeType {
  label: string;
  value: string | number;
  children: BaseTreeType[];
}

declare interface OptionType {
  label: string;
  value: string | number;
  disabled?: boolean;
}
