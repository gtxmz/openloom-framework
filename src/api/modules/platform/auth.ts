import http from "@/api";
import { isMobileBrowser } from "@/utils/browser.ts";

/**
 * 登录模块
 */
export const authApi = () => {
  return {
    heartbeat: () => {
      return http.post<string>("/auth/heartbeat");
    },
    login: (data: ReqLoginForm) => {
      return http.post<string>("/auth/login", data);
      //return http.post<Login.ResLogin>(PORT1 + `/login`, params, { loading: false }); // 正常 post json 请求  ==>  application/json
      // return http.post<Login.ResLogin>(PORT1 + `/login`, params, { loading: false }); // 控制当前请求不显示 loading
      // return http.post<Login.ResLogin>(PORT1 + `/login`, {}, { params }); // post 请求携带 query 参数  ==>  ?username=admin&password=123456
      // return http.post<Login.ResLogin>(PORT1 + `/login`, qs.stringify(params)); // post 请求携带表单参数  ==>  application/x-www-form-urlencoded
      // return http.get<Login.ResLogin>(PORT1 + `/login?${qs.stringify(params, { arrayFormat: "repeat" })}`); // get 请求可以携带数组等复杂参数
    },
    // 获取系统标题信息（compId 用于登录页展示当前选中租户的名称，登录后可不传）
    getTitle: (compId?: string) => {
      return http.post<SystemTitleInfo>("/auth/getTitle", { compId }, { loading: false });
    },
    getRandomKey: () => {
      return http.post("/auth/getRandomKey");
    },
    getMenuPerms: () => {
      return http.post<MenuPerms>("/perm/getMenuPerms", { platform: isMobileBrowser() ? "MOBILE" : "PC" });
    },
    logout: () => {
      return http.post("/auth/signOut");
    },
    getReportSsoUrl: (url: string) => {
      return http.post<string>("/auth/reportSsoUrl", { url });
    },
    getSimulateLoginUrl: (userId: string) => {
      return http.post<string>("/auth/getSimulateLoginUrl", { userId });
    },
    // 获取在线用户列表
    getOnLineUserList: params => {
      return http.post<OnLineUser[]>(`/auth/onlineList`, params);
    },
    kickOnLineUser: (tokens: string[]) => {
      return http.post(`/auth/onlineKick`, { tokens });
    },
    getLockedUserList: params => {
      return http.post<LockedUser[]>(`/auth/lockedUserList`, params);
    },
    unlockUser: (account: string, ip: string, lockType: "IP_ACCOUNT" | "ACCOUNT") => {
      return http.post(`/auth/unLockUser`, { account, ip, lockType });
    },
    // 生成滑块验证码（返回base64图片与尺寸，不含答案坐标）
    genCaptcha: () => {
      return http.post<CaptchaGenVO>(`/auth/captcha/gen`, {}, { loading: false });
    },
    // 校验滑块轨迹，通过后返回一次性凭证token
    checkCaptcha: (id: string, track: CaptchaTrack) => {
      return http.post<string>(`/auth/captcha/check`, { id, track }, { loading: false });
    },
    getAllowMobilePwdLogin: () => {
      return http.get<boolean>("/auth/getAllowMobilePwdLogin");
    },
    // 初始化登录令牌（TOTP）绑定：为当前登录账号生成二维码链接与密钥
    totpBindInit: () => {
      return http.post<TotpBindVO>(`/auth/totp/bindInit`);
    },
    // 确认登录令牌（TOTP）绑定：校验6位动态码，成功后默认开启登录验证
    totpBindConfirm: (totpCode: string) => {
      return http.post(`/auth/totp/bindConfirm`, { totpCode });
    },
    // 解绑登录令牌（TOTP）：校验动态码
    totpUnbind: (totpCode: string) => {
      return http.post(`/auth/totp/unbind`, { totpCode });
    },
    // 设置当前登录账号的登录验证开关：开启后登录需校验动态码（开启前必须已绑定令牌）
    totpLoginSwitch: (enabled: boolean) => {
      return http.post(`/auth/totp/loginSwitch`, { enabled });
    },
    // 校验当前登录账号的动态码（通用验证接口，供敏感操作二次验证使用）
    totpVerify: (totpCode: string) => {
      return http.post(`/auth/totp/verify`, { totpCode });
    },
    // adSSO 免密登录补验动态码：通过后完成正式登录（token 已由后端下发为 HttpOnly cookie）
    adssoTotpVerify: (data: ReqAdssoTotpForm) => {
      return http.post<void>("/auth/adssoTotpVerify", data);
    }
  };
};
