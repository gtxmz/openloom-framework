/**
 * 属性编辑控件共享纯函数（自 AttributePanel.vue 抽取，供 propEditors/ 下各控件与占位控件复用）
 *
 * 函数体自原文件逐字照抄，仅做最小必要的签名改造：
 * - resolveOptions：原读闭包 componentProps.value / designerStore.designerPlatform，改为 allProps / platform 参数
 * - getListValue / getObjectValue：原读闭包 componentProps.value[propName]，改为 allProps / name 参数
 * - getJsonString：原优先返回面板局部输入状态（jsonInputValues），纯函数只处理已提交的属性值（详见函数注释）
 * - onJsonChange（内含 designerStore.updateComponentProps 写回）→ 去写回的纯函数 parseJsonValue，写回由控件负责（详见函数注释）
 */

import type { PropConfigItem, PlatformType, DesignerPlatform } from "../../../types";

/** 解析 select / radio / checkbox 选项：支持函数式 options，并按设计器平台过滤（all=仅无 platform 的通用项；pc/mobile=通用项+含该平台的项） */
export function resolveOptions(
  config: PropConfigItem,
  allProps: Record<string, any>,
  platform: DesignerPlatform
): Array<{ label: string; value: any; platform?: Array<PlatformType>; disabled?: boolean }> {
  let options: Array<{ label: string; value: any; platform?: Array<PlatformType>; disabled?: boolean }>;
  if (typeof config.options === "function") {
    options = config.options(allProps);
  } else {
    options = config.options ?? [];
  }
  // 按设计器平台过滤选项（规则与属性过滤一致）：
  // - "all": 只显示无 platform 的通用选项
  // - "pc"/"mobile": 显示通用 + platform 包含对应平台的选项
  if (platform === "all") {
    return options.filter(o => !o.platform);
  }
  return options.filter(o => !o.platform || o.platform.includes(platform));
}

/** 解析 number / slider 的 min/max（支持函数动态计算） */
export function resolveNumber(
  val: number | ((props: Record<string, any>) => number) | undefined,
  props: Record<string, any>
): number | undefined {
  if (typeof val === "function") return val(props);
  return val;
}

/**
 * 取值并转为 JSON 文本（用于 json / series-config 的预览区）
 *
 * 注意：原 AttributePanel.getJsonString 会优先返回面板局部输入状态（jsonInputValues[name]），
 * 避免用户输入非法 JSON 期间内容被覆盖；该状态属于交互态、不在本纯函数签名内，本函数只处理已提交的属性值。
 * 控件如需还原原行为，应先判断自身持有的本地输入状态，未命中再调用本函数。
 */
export function getJsonString(allProps: Record<string, any>, name: string): string {
  const val = allProps[name];
  if (val === undefined || val === null) return "";
  // 如果值已经是字符串（如 defaultSchema 中存储的 JSON 字符串），直接返回
  if (typeof val === "string") return val;
  try {
    return JSON.stringify(val, null, 2);
  } catch {
    return String(val);
  }
}

/** 把 JSON 解析的原始错误信息转成中文提示 */
export function translateJsonError(raw: string): string {
  // Unexpected end of JSON input
  if (raw.includes("Unexpected end of JSON input")) return "JSON 数据不完整，请检查括号是否闭合";
  // Unterminated string
  const unterminated = raw.match(/Unterminated string.*position (\d+)/);
  if (unterminated) return `位置 ${unterminated[1]} 处字符串未闭合（缺少引号）`;
  // Expected property name or '}'
  const expectProp = raw.match(/Expected property name.*position (\d+)/);
  if (expectProp) return `位置 ${expectProp[1]} 处缺少属性名或 '}'`;
  // Expected double-quoted property name
  const expectDq = raw.match(/Expected double-quoted property name.*position (\d+)/);
  if (expectDq) return `位置 ${expectDq[1]} 处属性名必须用双引号包裹`;
  // Expected ',' or '}' after property value
  const expectBrace = raw.match(/Expected ',' or '}' after property value.*position (\d+)/);
  if (expectBrace) return `位置 ${expectBrace[1]} 处属性值后缺少 ',' 或 '}'`;
  // Expected ',' or ']' after array element
  const expectBracket = raw.match(/Expected ',' or ']' after array element.*position (\d+)/);
  if (expectBracket) return `位置 ${expectBracket[1]} 处数组元素后缺少 ',' 或 ']'`;
  // Unexpected token
  const unexpected = raw.match(/Unexpected token (.+?) in JSON at position (\d+)/);
  if (unexpected) return `位置 ${unexpected[2]} 处出现非法字符 '${unexpected[1]}'`;
  // Unexpected non-whitespace character after JSON
  if (raw.includes("Unexpected non-whitespace character after JSON")) return "JSON 数据后面有多余的字符";
  // 未匹配到中文翻译时，显示原始英文错误信息
  return raw || "JSON 格式错误";
}

/**
 * 解析 JSON 文本（原 onJsonChange 中"解析"部分的去写回纯函数版）：
 * 成功返回 { ok: true, value }，失败返回 { ok: false, error }（错误信息已中文化）。
 * 原实现内的 designerStore.updateComponentProps 写回已剥离，由控件负责，控件需按原语义还原以下细节：
 *
 * 1. 空字符串 / 纯空白：原实现按"清除"处理——属性写回 ""，并清除本地输入状态与错误信息，且不产生错误提示。
 *    本函数对空 / 纯空白返回 { ok: true, value: "" }；
 *    控件应将 "" 写回属性并清除本地状态与错误，不得把该情况当作解析失败展示错误。
 * 2. 解析成功：控件应把 value 写回 config.name 属性（等价原 updateComponentProps(compId, { [name]: parsed })），
 *    并清除本地输入状态与错误信息（等价原 delete jsonInputValues[name] / jsonErrors[name]）。
 * 3. 解析失败：原实现不更新 schema（不覆盖原值）、保留用户输入内容供继续编辑，仅把中文错误记入 jsonErrors。
 *    控件对应行为：不写回属性、保留输入文本，并把返回的 error 存为错误信息用于展示。
 */
export function parseJsonValue(text: string): { ok: true; value: any } | { ok: false; error: string } {
  // 空字符串或纯空白视为清除规则，存储为空字符串
  if (!text.trim()) {
    return { ok: true, value: "" };
  }
  try {
    const parsed = JSON.parse(text);
    return { ok: true, value: parsed };
  } catch (e: any) {
    return { ok: false, error: translateJsonError(e.message || "") };
  }
}

/** 读取列表型属性值，兼容存成 JSON 字符串的旧数据（返回数组；空/非法时返回 []） */
export function getListValue(allProps: Record<string, any>, name: string): any[] {
  const val = allProps[name];
  if (Array.isArray(val)) return val;
  if (typeof val === "string" && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // 非法 JSON 忽略
    }
  }
  return [];
}

/** 读取对象型属性值，兼容存成 JSON 字符串的旧数据（返回对象；空/非法时返回 {}） */
export function getObjectValue(allProps: Record<string, any>, name: string): Record<string, any> {
  const val = allProps[name];
  if (val && typeof val === "object" && !Array.isArray(val)) return val;
  if (typeof val === "string" && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch {
      // 非法 JSON 忽略
    }
  }
  return {};
}
