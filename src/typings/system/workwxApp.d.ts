/** 企业微信自建应用（列表接口不返回应用密钥） */
declare interface WorkwxApp {
  id?: string;
  name: string;
  corpId: string;
  agentId: string;
  /** 应用密钥：新增必填，编辑留空表示不修改 */
  corpSecret?: string;
  sort: number;
  /** 是否默认应用（全局唯一） */
  fallback: boolean;
}
declare interface WorkwxAppDialogProps {
  form: WorkwxApp;
  dialog: {
    show: boolean;
    mode: OpenDialogType;
  };
}
