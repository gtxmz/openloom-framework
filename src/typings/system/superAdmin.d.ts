declare interface SysAdminItem {
  id: string;
  account: string; //账号
  name: string; //姓名
  totpBound?: boolean; //是否已绑定登录令牌（TOTP）
  totpLoginEnabled?: boolean; //登录时是否校验令牌动态码
}
