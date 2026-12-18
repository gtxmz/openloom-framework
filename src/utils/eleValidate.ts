// ? Element 常用表单校验规则

/**
 *  @rule 手机号
 */
export function checkPhoneNumber(rule: any, value: any, callback: any) {
  const regexp = /^(((13[0-9])|(15[0-9])|(16[0-9])|(17[3-8])|(18[0-9])|(19[0-9])|(14[5-7]))+\d{8})$/;
  if (!value) return callback(new Error("手机号不能为空"));
  if (!regexp.test(value)) {
    return callback(new Error("请输入正确的手机号码"));
  } else {
    return callback();
  }
}

/**
 * 身份证/护照号校验：外籍人员无大陆身份证，护照号（如新加坡 K3571390N、中国 E12345678）须放行
 * - 大陆身份证：15 位数字，或 18 位（前 17 位数字 + 末位数字或 X/x）
 * - 护照：5~15 位字母数字组合且至少含 1 位字母（覆盖各国常见护照编码，上限 15 避免把 18 位身份证输错误判为护照）
 */
export function checkIdCard(rule: any, value: any, callback: any) {
  if (!value) {
    return callback();
  }
  const idCard = /(^\d{15}$)|(^\d{17}(\d|X|x)$)/;
  const passport = /^(?=.*[A-Za-z])[A-Za-z0-9]{5,15}$/;
  if (!idCard.test(value) && !passport.test(value)) {
    return callback(new Error("请输入正确的身份证号或护照号"));
  } else {
    return callback();
  }
}
