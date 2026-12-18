import Schema from "async-validator";

Schema.messages!.default = name => {
  return "该项验证错误";
};
Schema.messages!.required = name => {
  return "该项为必填项";
};
Schema.messages!.enum = (name, e) => {
  return "必须是以下字段: " + e;
};
Schema.messages!.whitespace = name => {
  return "不能为空白";
};

// types
Schema.messages!.types!.string = name => {
  return "类型必须是字符串";
};
Schema.messages!.types!.method = name => {
  return "类型必须是方法";
};
Schema.messages!.types!.array = name => {
  return "类型必须是数组";
};
Schema.messages!.types!.object = name => {
  return "类型必须是对象";
};
Schema.messages!.types!.number = name => {
  return "类型必须是数字";
};
Schema.messages!.types!.date = name => {
  return "类型必须是时间";
};
Schema.messages!.types!.boolean = name => {
  return "类型必须是布尔";
};
Schema.messages!.types!.integer = name => {
  return "类型必须是整型";
};
Schema.messages!.types!.float = name => {
  return "类型必须是浮点型";
};
Schema.messages!.types!.regexp = name => {
  return "没有通过验证";
};
Schema.messages!.types!.email = name => {
  return "必须是有效的 email";
};
Schema.messages!.types!.url = name => {
  return "必须是有效的 URL";
};
Schema.messages!.types!.hex = name => {
  return "请填写十六进制";
};

// string
Schema.messages!.string!.range = (name, m, max) => {
  return "该项为必填项";
};
Schema.messages!.string!.len = (name, l) => {
  return "长度必须为" + l;
};
Schema.messages!.string!.min = (name, m) => {
  return "最少为" + m + "个字符";
};
Schema.messages!.string!.max = (name, m) => {
  return "最多为" + m + "个字符";
};
Schema.messages!.string!.range = (name, min, max) => {
  return "需要在" + min + " - " + max + "个字符之间";
};
// number
Schema.messages!.number!.len = (name, l) => {
  return "长度必须为" + l;
};
Schema.messages!.number!.min = (name, m) => {
  return "最小为" + m;
};
Schema.messages!.number!.max = (name, m) => {
  return "最大为" + m;
};
Schema.messages!.number!.range = (name, min, max) => {
  return "需要在" + min + " - " + max + "之间";
};
