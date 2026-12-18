declare interface ReqLoginForm {
  // 租户ID：登录页从 URL 参数 compId 读取，为空时由后端按默认租户登录
  compId?: string;
  account: string;
  password: string;
  mobile?: boolean;
  // 行为验证码校验通过后发放的一次性凭证（风控命中时必填）
  captchaToken?: string;
  // 登录令牌（TOTP）动态码（超管已绑定令牌时必填）
  totpCode?: string;
}

// 登录令牌（TOTP）绑定信息（对应后端 TotpBindVO，secret 仅本次返回，确认前不会落库）
declare interface TotpBindVO {
  // otpauth 标准链接（前端渲染为二维码供验证器扫描）
  uri: string;
  // Base32 编码的共享密钥（供无法扫码时手工录入）
  secret: string;
}

// 行为验证码生成结果（对应后端 CaptchaGenVO，图片为含 data URI 前缀的 base64）
declare interface CaptchaGenVO {
  id: string;
  type: string;
  backgroundImage: string;
  templateImage: string;
  backgroundImageWidth: number;
  backgroundImageHeight: number;
  templateImageWidth: number;
  templateImageHeight: number;
}

// 滑块轨迹单点（对应后端 ImageCaptchaTrack.Track）
declare interface CaptchaTrackPoint {
  x: number;
  y: number;
  t: number;
  type: "DOWN" | "MOVE" | "UP" | "CLICK";
}

// 滑块轨迹（对应后端 ImageCaptchaTrack，坐标为背景图像素空间）
declare interface CaptchaTrack {
  bgImageWidth: number;
  bgImageHeight: number;
  templateImageWidth: number;
  templateImageHeight: number;
  // 滑动开始/结束时间（epoch 毫秒）
  startTime: number;
  stopTime: number;
  left: number;
  top: number;
  trackList: CaptchaTrackPoint[];
}

declare interface SsoReqLoginForm {
  compId: string;
  username: string;
  token: string;
}

// adSSO 免密登录补验动态码请求（token 为后端下发的一次性待验证凭证 cookie 值）
declare interface ReqAdssoTotpForm {
  token: string;
  totpCode: string;
}

declare interface ResLogin {
  access_token: string;
}

declare interface ResAuthButtons {
  [key: string]: string[];
}

// 系统标题信息（对应后端 SystemTitleVO，companyName 为空表示不显示公司/租户名称）
declare interface SystemTitleInfo {
  title: string;
  companyName?: string | null;
  // 当前租户是否启用免密登录（免密登录地址与用户查询接口均已配置）
  adSsoEnabled?: boolean;
}

declare interface MenuPerms {
  isSuperAdmin: boolean;
  //isAdmin: boolean;
  menuList: Menu.MenuOptions[];
  btnList: string[];
}

declare interface LoginLog {
  id: string;
  userName: string;
  ip: string;
  browser: string;
  loginMethod: "PWD" | "SSO" | "AD_SSO" | "WORK_WX_SSO" | "REPORT_SSO" | "SIMULATE" | "RESTRICTED" | "LOGOUT";
  loginEvent: "LOGIN_SUCCESS" | "LOGIN_FAILED" | "LOGIN_LOCK" | "ACCOUNT_LOCK" | "LOGIN_UNLOCK" | "LOGIN_OUT";
  time: string;
  addr?: string;
  browserId?: string;
}

declare interface OnLineUser {
  token: string;
  name: string;
  loginType: "PC" | "MOBILE" | "SIMULATE" | "API" | "RESTRICTED";
  loginTime: string;
  lastOpTime: string;
  online: boolean;
  ip: string;
  ttl: number;
  browser: string;
}

declare interface LockedUser {
  account: string;
  userName: string;
  // 账号级累计锁（ACCOUNT）无IP，值为空
  ip: string;
  ttl: number;
  // 锁定类型：IP_ACCOUNT=账号+IP级锁，ACCOUNT=账号级累计锁
  lockType: "IP_ACCOUNT" | "ACCOUNT";
}
