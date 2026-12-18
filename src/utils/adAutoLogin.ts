import { getEnv } from "@/config/env";

export const adSSOLogin = (compId?: string) => {
  const apiUrl = getEnv("VITE_API_URL") ?? "";
  const adssoUrl = getEnv("VITE_ADSSO_URL") ?? "";
  let url = apiUrl.endsWith("/") || adssoUrl.startsWith("/") ? apiUrl + adssoUrl : apiUrl + "/" + adssoUrl;
  url = url.replaceAll("//", "/");
  // 指定租户时随跳转携带，保证进入的是登录页展示免密入口的那个租户
  if (compId) {
    url += (url.includes("?") ? "&" : "?") + "compId=" + encodeURIComponent(compId);
  }
  window.location.href = url; //跳转到域单点登录接口，如果登录成功，则该接口会写名为token的cookies并跳转到首页
};
