/**
 * @description：请求配置
 */
export enum ResultEnum {
  SUCCESS = 200,
  ERROR = 500,
  OVERDUE = 401,
  TIMEOUT = 120000,
  UPDATE = 600,
  // 需要行为验证码（登录风控命中）：属"必须处理的成功旁支"，非失败分支，不走全局弹错
  CAPTCHA = 601,
  // 验证码校验失败：由滑块组件自行展示失败横幅，不走全局弹错
  CAPTCHA_FAIL = 602,
  // 超管已绑定登录令牌（TOTP）：密码校验通过后需补充动态码，属"必须处理的成功旁支"，不走全局弹错
  NEED_TOTP = 603,
  // 登录令牌动态码校验失败：由动态码输入框自行展示失败提示，不走全局弹错
  TOTP_FAIL = 604,
  // adSSO 免密登录待验证凭证已过期：由登录页关闭动态码框并提示，不走全局弹错
  ADSSO_TOTP_TOKEN_INVALID = 605,
  // 密码为管理员设置的初始/重置密码或系统默认密码：需先修改密码，由强制改密框（不可关闭）处理，不走全局弹错
  NEED_CHANGE_PWD = 606,
  // 分享已关闭：由分享壳展示专用占位，不走全局弹错
  SHARE_CLOSED = 607,
  // 计算值与试算结果不一致：由表单页弹差异确认框（确认后带确认令牌重提），不走全局弹错
  CALC_DIFF = 611,
  TYPE = "success"
}

/**
 * @description：请求方法
 */
export enum RequestEnum {
  GET = "GET",
  POST = "POST",
  PATCH = "PATCH",
  PUT = "PUT",
  DELETE = "DELETE"
}

/**
 * @description：常用的 contentTyp 类型
 */
export enum ContentTypeEnum {
  // json
  JSON = "application/json;charset=UTF-8",
  // text
  TEXT = "text/plain;charset=UTF-8",
  // form-data 一般配合qs
  FORM_URLENCODED = "application/x-www-form-urlencoded;charset=UTF-8",
  // form-data 上传
  FORM_DATA = "multipart/form-data;charset=UTF-8"
}
