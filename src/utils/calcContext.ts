/**
 * 字段计算令牌上下文（试算令牌 / 差异确认令牌）。
 *
 * <p>写路径的差异确认靠请求头 {@code X-Calc-Trial} / {@code X-Calc-Confirm} 传递：表单页拿到试算结果后
 * 登记试算令牌，此后该页发出的写请求（提交/保存/直改）由 axios 请求拦截器统一带上；用户确认差异后
 * 登记确认令牌再重提。令牌只在「有值」时注入，未使用计算字段的页面行为完全不变。</p>
 */

/** 当前页面试算令牌（空表示未做试算，服务端不做差异比对） */
let trialToken: string | null = null;

/** 当前页面差异确认令牌（非空表示用户已确认本次差异，服务端按最终值落库） */
let confirmToken: string | null = null;

/**
 * 登记试算令牌
 *
 * @param token 试算接口返回的令牌（空=清除）
 */
export const setCalcTrialToken = (token?: string | null): void => {
  trialToken = token || null;
};

/** 读取试算令牌（axios 请求拦截器注入请求头用） */
export const getCalcTrialToken = (): string | null => trialToken;

/**
 * 登记差异确认令牌
 *
 * @param token 确认令牌（空=清除）
 */
export const setCalcConfirmToken = (token?: string | null): void => {
  confirmToken = token || null;
};

/** 读取差异确认令牌（axios 请求拦截器注入请求头用） */
export const getCalcConfirmToken = (): string | null => confirmToken;

/** 清空两个令牌（提交成功或切换单据时调用，避免污染后续请求） */
export const resetCalcTokens = (): void => {
  trialToken = null;
  confirmToken = null;
};
