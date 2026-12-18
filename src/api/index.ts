import { getEnv } from "@/config/env";
import { getAppVersionNumber } from "@/config/appInfo";
import axios, {
  type AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
  type AxiosResponse,
  type InternalAxiosRequestConfig
} from "axios";
import { showFullScreenLoading, tryHideFullScreenLoading } from "@/components/Loading/fullScreen";
import type { ResultData } from "@/api/interface";
import { ResultEnum } from "@/enums/httpEnum";
import { AxiosCanceler } from "./helper/axiosCancel";
import { fingerprintId } from "@/utils/fingerprintUtil";
import { getSharePageId } from "@/utils/shareContext";
import { getCalcConfirmToken, getCalcTrialToken, setCalcConfirmToken } from "@/utils/calcContext";
import { formatCalcDiff, parseCalcDiff } from "./helper/calcDiff";
import { Message } from "@/utils/message";
import { isTodoSession, notifyTodoSessionExpired } from "@/utils/todoLogin";
import mittBus from "@/utils/mittBus";

export interface CustomAxiosRequestConfig extends InternalAxiosRequestConfig {
  loading?: boolean;
  cancel?: boolean;
  /** 差异确认后的重提标记：第二次仍不一致时不再弹框（最多确认一次） */
  calcConfirmed?: boolean;
  /** 静默请求：业务错误与网络错误不触发全局弹错，由调用方自行兜底（如编辑器后台分析） */
  silent?: boolean;
}

const config = {
  // 设置超时时间
  timeout: ResultEnum.TIMEOUT as number,
  // 跨域时候允许携带凭证
  withCredentials: true,
  loading: false
};

const axiosCanceler = new AxiosCanceler();

class RequestHttp {
  service: AxiosInstance;

  public constructor(config: AxiosRequestConfig) {
    // instantiation
    this.service = axios.create(config);

    /**
     * @description 请求拦截器，增加token、浏览器指纹
     * 客户端发送请求 -> [请求拦截器] -> 服务器
     */
    this.service.interceptors.request.use(
      (config: CustomAxiosRequestConfig) => {
        // 重复请求不需要取消，在 api 服务中通过指定的第三个参数: { cancel: false } 来控制
        config.cancel ??= false;
        config.cancel && axiosCanceler.addPending(config);
        // 当前请求不需要显示 loading，在 api 服务中通过指定的第三个参数: { loading: false } 来控制
        config.loading ??= true;
        config.loading && showFullScreenLoading();
        //请求头中自动增加指纹
        config.headers!["browserId"] = fingerprintId;
        //请求头中增加前端代码的版本（业务构建版本号，install 时注入）
        config.headers!["codeVersion"] = getAppVersionNumber();
        //分享页激活时注入分享页面ID：后端据此建立匿名分享上下文，组件JS经平台请求通道提交自动继承分享身份
        const sharePageId = getSharePageId();
        if (sharePageId) {
          config.headers!["sharePageId"] = sharePageId;
        }
        //字段计算令牌：仅在表单页做过试算/差异确认时有值，未使用计算字段的请求完全不受影响
        const calcTrialToken = getCalcTrialToken();
        if (calcTrialToken) {
          config.headers!["X-Calc-Trial"] = calcTrialToken;
        }
        const calcConfirmToken = getCalcConfirmToken();
        if (calcConfirmToken) {
          config.headers!["X-Calc-Confirm"] = calcConfirmToken;
        }
        return config;
      },
      (error: AxiosError) => {
        return Promise.reject(error);
      }
    );

    /**
     * @description 响应拦截器
     *  服务器换返回信息 -> [拦截统一处理] -> 客户端JS获取到信息
     */
    this.service.interceptors.response.use(
      (response: AxiosResponse & { config: CustomAxiosRequestConfig }) => {
        const { data, config } = response;
        axiosCanceler.removePending(config);
        config.loading && tryHideFullScreenLoading();
        // 登录失效
        if (data.code === ResultEnum.OVERDUE) {
          // 受限待办会话没有账密可重新登录：给出返回 OA 重新打开待办的指引，不走登录弹窗
          if (isTodoSession()) {
            notifyTodoSessionExpired();
            return Promise.reject(data);
          }
          mittBus.emit("tokenInvalid", config.url);
          return Promise.reject(data);
        }
        // 前端版本过低
        if (data.code === ResultEnum.UPDATE) {
          mittBus.emit("updateVersion");
          return Promise.reject(data);
        }
        // 需要行为验证码 / 验证码校验失败 / 需要登录令牌动态码 / 动态码校验失败 / adSSO 待验证凭证过期：放行给调用方处理（弹滑块/动态码框、展示失败横幅），不触发全局错误通知
        if (
          data.code === ResultEnum.CAPTCHA ||
          data.code === ResultEnum.CAPTCHA_FAIL ||
          data.code === ResultEnum.NEED_TOTP ||
          data.code === ResultEnum.TOTP_FAIL ||
          data.code === ResultEnum.ADSSO_TOTP_TOKEN_INVALID
        ) {
          return Promise.reject(data);
        }
        // 分享已关闭：由分享壳展示专用占位，不走全局弹错
        if (data.code === ResultEnum.SHARE_CLOSED) {
          return Promise.reject(data);
        }
        // 计算值与试算不一致：弹出差异确认，确认后带确认令牌自动重提（不走全局弹错，调用方无需处理）
        if (data.code === ResultEnum.CALC_DIFF) {
          return this.confirmAndRetryCalcDiff(response);
        }
        // 需强制修改密码：通知布局弹强制改密框（不可关闭），不走全局弹错
        if (data.code === ResultEnum.NEED_CHANGE_PWD) {
          mittBus.emit("mustChangePwd");
          return Promise.reject(data);
        }
        // 全局错误信息拦截（防止下载文件的时候返回数据流，没有 code 直接报错）
        if (data.code && data.code !== ResultEnum.SUCCESS) {
          if (!config.silent) {
            mittBus.emit("apiResultError", data);
          }
          return Promise.reject(data);
        }
        // 成功请求（在页面上除非特殊情况，否则不用处理失败逻辑）
        return data;
      },
      async (error: AxiosError) => {
        const config = error.config as CustomAxiosRequestConfig;
        if (config) {
          axiosCanceler.removePending(config);
          config.loading && tryHideFullScreenLoading();
        }
        if (!config?.silent) {
          mittBus.emit("apiUnknownError", error);
        }
        return Promise.reject(error);
      }
    );
  }

  /**
   * @description 计算值差异确认：611 响应先弹确认框，用户确认后带确认令牌原样重提一次
   *
   * 后端在写库之前完成重算与比对，611 时数据未落库，因此重提是安全的；
   * 确认令牌只在本方法的重提期间存在（finally 清除），不会影响后续其他提交。
   * 二次重提仍为 611 时长文本提示并终止，避免无限循环。
   */
  private async confirmAndRetryCalcDiff(
    response: AxiosResponse & { config: CustomAxiosRequestConfig }
  ): Promise<ResultData<any>> {
    const { data, config } = response;
    if (config.calcConfirmed === true) {
      Message.warning("计算值在确认后再次变化，请刷新后重新提交");
      return Promise.reject(data);
    }
    const payload = parseCalcDiff(data.msg);
    if (!payload) {
      return Promise.reject(data);
    }
    try {
      await Message.confirm(formatCalcDiff(payload), data.title || "计算值已变化", {
        confirmButtonText: "按最终值提交",
        cancelButtonText: "返回修改"
      });
    } catch {
      return Promise.reject(data);
    }
    setCalcConfirmToken(getCalcTrialToken() || "confirmed");
    try {
      const retryConfig = { ...config, calcConfirmed: true, loading: false } as AxiosRequestConfig;
      return (await this.service.request(retryConfig)) as unknown as ResultData<any>;
    } finally {
      setCalcConfirmToken(null);
    }
  }

  /**
   * @description 常用请求方法封装
   */
  get<T>(url: string, params?: object, _object = {}): Promise<ResultData<T>> {
    return this.service.get(url, { params, ..._object });
  }

  post<T>(url: string, params?: object | string, _object = {}): Promise<ResultData<T>> {
    return this.service.post(url, params, _object);
  }

  put<T>(url: string, params?: object, _object = {}): Promise<ResultData<T>> {
    return this.service.put(url, params, _object);
  }

  delete<T>(url: string, params?: any, _object = {}): Promise<ResultData<T>> {
    return this.service.delete(url, { params, ..._object });
  }

  download(url: string, params?: object, _object = {}): Promise<BlobPart> {
    return this.service.post(url, params, { ..._object, responseType: "blob" });
  }
}

// 模块可能在 install（env 注入）之前被静态导入，axios 实例延迟到首次使用时创建，
// 保证 baseURL 等取到业务运行时 env；默认导出为转发代理
let instance: RequestHttp | null = null;
const getInstance = () =>
  (instance ??= new RequestHttp({
    ...config,
    // 默认请求地址，可在业务 .env.** 文件中修改
    baseURL: getEnv("VITE_API_URL") as string
  }));

export default new Proxy({} as RequestHttp, {
  get(_, prop) {
    const inst = getInstance() as any;
    const val = inst[prop];
    return typeof val === "function" ? val.bind(inst) : val;
  }
});
