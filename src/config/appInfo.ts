// 构建版本号：业务应用构建时经 vite define 注入 __APP_INFO__.versionNumber（构建时间戳），
// install 阶段通过 options.versionNumber 注入本模块。
// 用途：请求头 codeVersion（后端配合做版本更新提醒）+ 路由守卫版本比对
let versionNumber = 0;

export const setAppVersionNumber = (v?: number) => {
  versionNumber = v ?? 0;
};

export const getAppVersionNumber = () => versionNumber;
