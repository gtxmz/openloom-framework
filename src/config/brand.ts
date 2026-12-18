// 品牌资源运行时注入：业务经 createOpenloomApp({ brand: { logo, loginImage, homeImage } }) 传入
// 图片地址（import 静态资源得到的 URL 或 public 路径）：
// - logo：登录页与布局左上角共用一个图；
// - loginImage：PC 登录页左侧插图；
// - homeImage：首页欢迎插图。
// 未配置的项各处回退包内置默认图。
let logo = "";
let loginImage = "";
let homeImage = "";

export const setBrandAssets = (a?: { logo?: string; loginImage?: string; homeImage?: string }) => {
  logo = a?.logo ?? "";
  loginImage = a?.loginImage ?? "";
  homeImage = a?.homeImage ?? "";
};

export const getBrandLogo = () => logo;
export const getBrandLoginImage = () => loginImage;
export const getBrandHomeImage = () => homeImage;
