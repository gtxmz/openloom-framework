declare interface ApiConfig {
  id?: string;
  code: string; //接口编码
  name: string; //接口名称
  remarks?: string; //备注
  url: string; //接口地址
  method: "GET" | "POST" | "PUT" | "DELETE" | "OPTIONS" | "HEAD" | "PATCH" | "TRACE"; //请求方法
  script?: string; //脚本，执行请求前调用，可以增加或修改请求内容
  headerMap?: Header; //要额外添加的请求头
  clientId: string; //接口对应的客户端id
  jsonPath?: string; //JsonPath表达式，用于判断接口调用是否成功
  resultAnalyzer?: string; //结果分析器，用于判定请求的响应是否符合预期，不符合就是请求失败
  interval?: number; //重试间隔（秒）仅异步调用会重试
  maxRetry?: number; //最大重试次数，仅异步调用会重试
  timeout?: number; //脚本执行超时（秒），留空按场景默认
  deletable: boolean; //是否可删除
}
declare interface ApiConfigDialogProps {
  form: ApiConfig;
  dialog: {
    show: boolean;
    mode: OpenDialogType;
  };
  clientList: SimpleApiClient[];
}
declare interface SimpleApiClient {
  id?: string;
  name: string;
}
declare interface ApiClient extends SimpleApiClient {
  headerMap?: Header;
  proxyServer?: string;
  proxyPort?: number;
  proxyUsername?: string;
  proxyPassword?: string;
  ignoreSsl: boolean;
  connectTimeout: number;
  writeTimeout: number;
  readTimeout: number;
  callTimeout: number;
}
declare interface ApiClientDialogProps {
  form: ApiClient;
  dialog: {
    show: boolean;
    mode: OpenDialogType;
  };
}
