// 请求响应参数（不包含data）
export interface Result {
  code: number;
  msg: string | null | undefined;
  title: string | null | undefined;
}

// 请求响应参数（包含data）
export interface ResultData<T = any> extends Result {
  data: T;
}

// 分页响应参数
export interface PageResult<T> {
  data: T[];
  pageNum: number;
  pageSize: number;
  total: number;
}

// 文件上传模块
export namespace Upload {
  export interface ResFileUrl {
    fileUrl: string;
  }
}
