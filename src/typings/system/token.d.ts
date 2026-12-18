declare interface Token {
  id?: string;
  token: string;
  userId: string;
  user: string;
  allowedIpList: string[];
  overdueTime?: string;
  enable: boolean;
  remark?: string;
}
