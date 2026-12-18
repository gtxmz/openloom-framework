import { Message } from "@/utils/message.ts";

/**
 * @description 全局代码错误捕捉
 * */
const errorHandler = async (error: any) => {
  // 过滤 HTTP 请求错误
  if (error.status || error.status === 0 || error.code) return false;
  const errorMap: { [key: string]: string } = {
    InternalError: "Javascript引擎内部错误",
    ReferenceError: "未找到对象",
    TypeError: "使用了错误的类型或对象",
    RangeError: "使用内置对象时，参数超范围",
    SyntaxError: "语法错误",
    EvalError: "错误的使用了Eval",
    URIError: "URI错误",
    JSError: "JavaScript错误"
  };
  const errorName = errorMap[error.name] || "未知错误";
  Message.notify("error", error.message || String(error), errorName, 3000);
};

export default errorHandler;
