/**
 * 表单自定义校验规则
 *
 * 负责三件事：
 * 1. 存量规则归一化（推断缺失的校验方式）；
 * 2. 运行时构建 async-validator 规则（含上下文注入与异步包装）；
 * 3. 自定义校验函数代码的语法预检（与运行时同一句式）。
 *
 * 本模块不依赖 Vue / Element Plus / Vant，便于单元测试在 node 环境直接运行。
 */

/** 校验方式：正则 / 自定义函数（二者互斥） */
export type CustomRuleType = "pattern" | "validator";

/** 单条自定义校验规则（schema.props.customRules 的元素） */
export interface CustomRule {
  /** 校验方式；存量数据可能缺失，读取时按已填值推断 */
  ruleType?: CustomRuleType;
  /** 正则表达式源码，仅 ruleType="pattern" 时生效 */
  pattern?: string;
  /** 自定义校验函数表达式源码，仅 ruleType="validator" 时生效 */
  validator?: string;
  /** 校验失败提示 */
  message?: string;
  /** 触发时机 */
  trigger?: "blur" | "change";
  /** 自定义函数超时（毫秒），0 表示不限；缺省取 VALIDATOR_TIMEOUT_DEFAULT */
  timeout?: number;
}

/** 自定义校验函数运行时可用的上下文 */
export interface CustomRuleContext {
  /** 整个表单数据 */
  formData?: Record<string, any>;
  /** 组件操作 api（getValue / setValue / callMethod 等） */
  api?: any;
  /** 调用已配置接口 */
  callApi?: (...args: any[]) => any;
  /** 当前字段名（schema.field） */
  field?: string;
  /** 动态行当前行数据（非动态行场景为空） */
  row?: Record<string, any>;
  /**
   * 带执行令牌的执行器。
   * api 对象仅在事件上下文内可用，异步校验需要用它在 await 前后维持令牌。
   */
  run?: <T>(fn: () => T | Promise<T>) => Promise<T>;
}

/** 自定义校验函数默认超时（毫秒） */
export const VALIDATOR_TIMEOUT_DEFAULT = 15000;

/** 自定义校验函数形参说明（弹窗左侧展示 + 代码预检共用） */
export const CUSTOM_RULE_CODE_PARAMS: Array<{ name: string; type: string; description: string }> = [
  { name: "rule", type: "object", description: "当前校验规则对象（含 message、trigger 等）" },
  { name: "value", type: "any", description: "当前字段的值，类型随控件类型变化" },
  {
    name: "callback",
    type: "(error?: Error) => void",
    description: "校验回调：无参调用表示通过，传入 new Error('原因') 表示失败"
  },
  { name: "formData", type: "Record<string, any>", description: "整个表单数据，用于跨字段校验（如两次密码一致）" },
  { name: "api", type: "ComponentAPI", description: "组件操作 api（getValue / setValue / callMethod 等）" },
  { name: "callApi", type: "Function", description: "调用已配置接口：callApi('接口ID', 参数) => Promise" },
  { name: "field", type: "string", description: "当前字段名，对应字段绑定配置" },
  { name: "row", type: "Record<string, any> | undefined", description: "动态行内当前行数据；非动态行时为空" }
];

/** 校验函数代码示例（弹窗左侧展示，可插入编辑器） */
export const CUSTOM_RULE_EXAMPLES: Array<{ title: string; code: string }> = [
  {
    title: "基础格式校验",
    code:
      "(rule, value, callback) => {\n" +
      "  if (!value || String(value).length < 6) {\n" +
      '    callback(new Error("长度不能少于 6 位"));\n' +
      "  } else {\n" +
      "    callback();\n" +
      "  }\n" +
      "}"
  },
  {
    title: "跨字段校验（两次密码一致）",
    code:
      "(rule, value, callback, formData) => {\n" +
      "  if (value !== formData.password) {\n" +
      '    callback(new Error("两次输入的密码不一致"));\n' +
      "  } else {\n" +
      "    callback();\n" +
      "  }\n" +
      "}"
  },
  {
    title: "异步接口校验（判重）",
    code:
      "async (rule, value, callback, formData, api, callApi) => {\n" +
      "  if (!value) return callback();\n" +
      '  // api_xxx 替换为实际配置的接口 ID\n' +
      '  const res = await callApi("api_xxx", { value });\n' +
      "  if (res) {\n" +
      '    callback(new Error("该值已被占用"));\n' +
      "  } else {\n" +
      "    callback();\n" +
      "  }\n" +
      "}"
  }
];

/** 可插入的代码片段（弹窗左侧「插入代码片段」下拉） */
export const CUSTOM_RULE_INSERT_SNIPPETS: Array<{ group: string; label: string; snippet: string }> = [
  { group: "校验结果", label: "校验通过 callback()", snippet: "callback();" },
  { group: "校验结果", label: "校验失败 callback(new Error())", snippet: 'callback(new Error("错误原因"));' },
  { group: "表单上下文", label: "读取其他字段值", snippet: "formData.字段名" },
  { group: "表单上下文", label: "读取当前字段名", snippet: "field" },
  { group: "动态行", label: "读取当前行字段值", snippet: "row?.字段名" },
  { group: "接口调用", label: "调用已配置接口", snippet: 'await callApi("接口ID", { value })' }
];

/** 常用正则预设（含命中样例，测试据此校验可编译且可用） */
export const REGEX_PRESETS: Array<{ label: string; value: string; sample: string }> = [
  { label: "手机号", value: "^1[3-9]\\d{9}$", sample: "13800138000" },
  { label: "邮箱", value: "^[\\w.%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$", sample: "demo@example.com" },
  {
    label: "身份证号",
    value: "^[1-9]\\d{5}(18|19|20)\\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\\d|3[01])\\d{3}[\\dXx]$",
    sample: "110101199003074512"
  },
  { label: "网址", value: "^https?://[\\w.-]+(?::\\d+)?(?:/[^\\s]*)?$", sample: "https://example.com/a?id=1" },
  { label: "中文姓名", value: "^[\\u4e00-\\u9fa5·]{2,20}$", sample: "张三" },
  { label: "邮政编码", value: "^[1-9]\\d{5}$", sample: "100000" },
  { label: "整数", value: "^-?\\d+$", sample: "-42" },
  { label: "金额（最多两位小数）", value: "^\\d+(\\.\\d{1,2})?$", sample: "123.45" },
  { label: "密码强度（字母+数字）", value: "^(?=.*[A-Za-z])(?=.*\\d)[A-Za-z\\d\\W_]{8,20}$", sample: "abc12345" }
];

/** 校验函数形参名（预检与运行时共用的单一事实源） */
const CUSTOM_RULE_PARAM_NAMES = CUSTOM_RULE_CODE_PARAMS.map(param => param.name);

/** 校验函数代码前缀（预检与运行时同句式，保证「预检通过 = 运行时能编译」） */
const VALIDATOR_EXPRESSION_PREFIX = "return (";

/**
 * 推断单条规则的校验方式
 *
 * 存量数据没有 ruleType 时按已填值推断：有函数优先函数（历史上函数会屏蔽正则），
 * 只有正则时按正则处理，二者都没有时按正则处理（空规则由构建阶段跳过）。
 * @param rule 单条规则
 */
export function resolveCustomRuleType(rule: CustomRule): CustomRuleType {
  if (rule.ruleType === "pattern" || rule.ruleType === "validator") return rule.ruleType;
  if (rule.validator) return "validator";
  return "pattern";
}

/**
 * 归一化单条规则：补齐 ruleType，不改动原对象
 * @param rule 单条规则
 */
export function normalizeCustomRule(rule: Record<string, any>): Record<string, any> {
  return { ...rule, ruleType: resolveCustomRuleType(rule as CustomRule) };
}

/**
 * 归一化整份规则列表（支持数组与旧 JSON 字符串形态）
 * @param raw schema.props.customRules 原始值
 */
export function normalizeCustomRuleList(raw: unknown): CustomRule[] {
  let list: unknown[] | null = null;
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      // JSON 解析失败按无规则处理
    }
  }
  if (!list) return [];
  return list
    .filter((rule): rule is Record<string, any> => !!rule && typeof rule === "object")
    .map(rule => normalizeCustomRule(rule) as CustomRule);
}

/**
 * 编译校验函数代码，返回可执行函数
 *
 * 句式与 validateValidatorCode 完全一致：`new Function(...形参, "return (代码);")`。
 * 用户代码中未声明的上下文变量（formData / api 等）通过外层形参提供。
 * @param code 函数表达式源码
 * @param args 形参取值（rule / value / callback / formData / api / callApi / field / row）
 */
export function compileValidator(code: string, args: any[]): (...params: any[]) => any {
  const factory = new Function(...CUSTOM_RULE_PARAM_NAMES, `${VALIDATOR_EXPRESSION_PREFIX}${code});`) as (
    ...params: any[]
  ) => unknown;
  const fn = factory(...args);
  if (typeof fn !== "function") {
    throw new Error("自定义校验必须返回函数表达式，如 (rule, value, callback) => { ... }");
  }
  return fn as (...params: any[]) => any;
}

/**
 * 校验函数代码的语法预检（只编译不执行）
 * @param code 函数表达式源码
 * @returns 语法错误信息；通过时返回 null
 */
export function validateValidatorCode(code: string): string | null {
  const source = (code || "").trim();
  if (!source) return null;
  try {
    new Function(...CUSTOM_RULE_PARAM_NAMES, `${VALIDATOR_EXPRESSION_PREFIX}${source});`);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/** 解析规则超时：显式 0 表示不限，非法值回退默认 */
function resolveTimeout(rule: CustomRule): number {
  const raw = Number(rule.timeout);
  if (raw === 0) return 0;
  return raw > 0 ? raw : VALIDATOR_TIMEOUT_DEFAULT;
}

/**
 * 把用户函数包装成 async-validator 可用的 validator
 *
 * 要点：
 * - 同时支持 callback 风格与返回值风格（true / false / 字符串 / Error）；
 * - 用户返回 Promise 时内部消化，不向 async-validator 返回 Promise，避免回调触发两次；
 * - callback 只调用一次，同步抛错与异步 reject 一律转为校验失败；
 * - 默认超时 VALIDATOR_TIMEOUT_DEFAULT，避免 Promise 不 settle 时表单永久挂起。
 */
function createValidatorRunner(fn: (...params: any[]) => any, rule: CustomRule, ctx: CustomRuleContext) {
  const timeout = resolveTimeout(rule);
  return (r: any, v: any, cb: (error?: any) => void) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | 0 = 0;
    /** 统一的收敛入口：保证只回调一次，并清理超时定时器 */
    const settle = (invoke: () => void) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      invoke();
    };
    /** 失败（或用户显式传入空值）走这里：无错误时保持无参回调 */
    const done = (error?: any) =>
      settle(() => {
        if (error == null) cb();
        else cb(error instanceof Error ? error : new Error(String(error)));
      });
    /** 成功（返回值风格）：与原实现一致，以 undefined 单参回调 */
    const succeed = () => settle(() => cb(undefined));
    const finish = (result: any) => {
      if (result === undefined || result === true) succeed();
      else if (result === false) done(rule.message || "校验失败");
      else if (typeof result === "string") done(new Error(result));
      else if (result instanceof Error) done(result);
      else succeed();
    };
    if (timeout > 0) {
      timer = setTimeout(() => done(new Error(rule.message || "校验超时")), timeout);
    }
    const formData = ctx.formData || {};
    const args = [r, v, done, formData, ctx.api, ctx.callApi, ctx.field || "", ctx.row];
    let result: any;
    try {
      result = ctx.run ? ctx.run(() => fn(...args)) : fn(...args);
    } catch (error) {
      done(error);
      return;
    }
    if (result && typeof (result as Promise<any>).then === "function") {
      (result as Promise<any>).then(finish, error => done(error));
    } else {
      finish(result);
    }
  };
}

/**
 * 构建 async-validator 规则列表
 * @param customRulesRaw schema.props.customRules 原始值（数组或旧 JSON 字符串）
 * @param ctx 运行时上下文（表单数据 / 组件 api / 动态行等）
 */
export function buildCustomValidationRules(customRulesRaw: unknown, ctx: CustomRuleContext = {}): any[] {
  const list = normalizeCustomRuleList(customRulesRaw);
  const rules: any[] = [];
  for (const rule of list) {
    const ruleType = resolveCustomRuleType(rule);
    const parsedRule: any = {};
    if (ruleType === "validator") {
      const code = String(rule.validator || "").trim();
      if (!code) {
        // 函数为空时按正则兜底（切换方式后未填写的临时状态）
        if (!rule.pattern) continue;
        try {
          parsedRule.pattern = new RegExp(String(rule.pattern));
        } catch (error) {
          console.warn("[customRule] 正则表达式无效，已忽略该规则：", rule.pattern, error);
          continue;
        }
      } else {
        try {
          parsedRule.validator = createValidatorRunner(
            compileValidator(code, [rule, undefined, undefined, ctx.formData || {}, ctx.api, ctx.callApi, ctx.field || "", ctx.row]),
            rule,
            ctx
          );
        } catch (error) {
          console.warn("[customRule] 自定义校验函数无法编译，已忽略该规则：", code, error);
          // 旧数据两侧都填时回退正则，避免函数写错把正则一起废掉
          if (!rule.pattern) continue;
          try {
            parsedRule.pattern = new RegExp(String(rule.pattern));
          } catch (patternError) {
            console.warn("[customRule] 正则表达式无效，已忽略该规则：", rule.pattern, patternError);
            continue;
          }
        }
      }
    } else {
      if (!rule.pattern) continue;
      try {
        parsedRule.pattern = new RegExp(String(rule.pattern));
      } catch (error) {
        console.warn("[customRule] 正则表达式无效，已忽略该规则：", rule.pattern, error);
        continue;
      }
    }
    if (rule.message) parsedRule.message = rule.message;
    parsedRule.trigger = rule.trigger || "blur";
    rules.push(parsedRule);
  }
  return rules;
}
