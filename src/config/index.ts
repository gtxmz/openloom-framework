// ? 全局默认配置项
// HOME_URL / DEFAULT_PRIMARY / FALLBACK_TITLE / PERSIST_PREFIX 支持业务经 createOpenloomApp
// options 运行时覆盖（install 阶段应用，见 install.ts），默认值保持 openloom 原行为

// 首页地址（默认）
export let HOME_URL: string = "/home/index";

// 登录页地址（各项目保持一致，不提供覆盖）
export const LOGIN_URL: string = "/login";

// 默认主题颜色：包构建无法感知业务 MODE，默认取生产值；
// 未在 options 覆盖时，install 会按业务 MODE（production=#2C5EBB，其余=#7764ED）设定
export let DEFAULT_PRIMARY: string = "#2C5EBB";

// 后端标题未加载时的兜底标题
export let FALLBACK_TITLE: string = "Openloom";

// pinia 持久化 key 前缀：同源部署多个 openloom 系应用时可改前缀，避免 localStorage 相互覆盖
export let PERSIST_PREFIX: string = "openloom-";

// 路由白名单地址（本地存在的路由 staticRouter.ts 中）
export const ROUTER_WHITE_LIST: string[] = ["/500", "/page/**"];

// 高德地图 key
export const AMAP_MAP_KEY: string = "";

// 百度地图 key
export const BAIDU_MAP_KEY: string = "";

// 超级管理员权限标识
export const SUPER_ADMIN: string = "superAdmin";

// 登录态标记 cookie 名（与后端 Cookies.LOGIN_FLAG 字面量对齐）：
// token 会话 cookie 为 HttpOnly 后 JS 读不到，前端登录态判断改读本标记（值恒为"1"，不含敏感信息）
export const LOGIN_FLAG_COOKIE: string = "openloom_loginFlag";

// adSSO 免密登录待验证凭证 cookie 名（与后端 Constants.ADSSO_TOTP_COOKIE 字面量对齐）：
// 域身份验证通过但账号已绑定令牌且开启登录验证时由后端下发（非 HttpOnly，登录页读出后提交动态码）
export const ADSSO_TOTP_COOKIE: string = "adssoTotpToken";

export const setHomeUrl = (v: string) => {
  HOME_URL = v;
};
export const setDefaultPrimary = (v: string) => {
  DEFAULT_PRIMARY = v;
};
export const setFallbackTitle = (v: string) => {
  FALLBACK_TITLE = v;
};
export const setPersistPrefix = (v: string) => {
  PERSIST_PREFIX = v;
};
