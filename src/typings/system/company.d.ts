declare interface SimpleCompany {
  id?: string;
  code: string;
  name: string;
  sort: number;
  enable: boolean;
}

declare interface Company extends SimpleCompany {
  domainServer?: string; //公司/租户对应的域控地址（IP或能解析成IP的域名）
  domainServerPort?: number; //域服务器端口
  domainName?: string; //公司/租户的域账号前缀
  domainUserName?: string; //用于实现域环境免密登录功能的域账户（普通权限即可）
  domainUserPwd?: string; //上述域账户对应的密码
  adssoUserInfoCode?: string; //adsso中查询用户信息的接口地址的code（用于域环境免密登录）
  adssoUrl?: string; //adsso免密登录地址
}

declare interface CompanyDialogProps {
  form: Company;
  dialog: {
    show: boolean;
    mode: OpenDialogType;
  };
}
