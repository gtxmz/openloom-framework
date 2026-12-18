import { Message } from "@/utils/message.ts";

/**
 * @description hex颜色转rgb颜色
 * @param str 颜色值字符串
 * @returns 返回处理后的颜色值
 */
export function hexToRgb(str: string) {
  let hexs: RegExpMatchArray | null = null;
  const reg = /^#?[0-9A-Fa-f]{6}$/;
  if (!reg.test(str)) {
    Message.warning("请输入正确的hex颜色值");
    return null;
  }
  str = str.replace("#", "");
  hexs = str.match(/../g);
  if (hexs === null) {
    return null;
  }
  for (let i = 0; i < 3; i++) hexs[i] = String(parseInt(hexs[i], 16));
  return hexs;
}

/**
 * @description rgb颜色转Hex颜色
 * @param r 代表红色
 * @param g 代表绿色
 * @param b 代表蓝色
 * @returns 返回处理后的颜色值
 */
export function rgbToHex(r: any, g: any, b: any) {
  const reg = /^\d{1,3}$/;
  if (!reg.test(r) || !reg.test(g) || !reg.test(b)) {
    Message.warning("输入错误的rgb颜色值");
    return null;
  }
  const hexs = [r.toString(16), g.toString(16), b.toString(16)];
  for (let i = 0; i < 3; i++) if (hexs[i].length === 1) hexs[i] = `0${hexs[i]}`;
  return `#${hexs.join("")}`;
}

/**
 * @description 加深颜色值
 * @param color 颜色值字符串
 * @param level 加深的程度，限0-1之间
 * @returns 返回处理后的颜色值
 */
export function getDarkColor(color: string, level: number) {
  const reg = /^#?[0-9A-Fa-f]{6}$/;
  if (!reg.test(color)) {
    Message.warning("输入错误的hex颜色值");
    return null;
  }
  const rgb = hexToRgb(color);
  if (rgb === null) {
    Message.warning("hexToRgb失败");
    return null;
  }
  if ("close" in rgb) return rgb;
  // 注意：必须传数字给 rgbToHex，若用 String() 包裹后 toString(16) 会失效，生成无效 hex
  const r = Math.round(20.5 * level + Number(rgb[0]) * (1 - level));
  const g = Math.round(20.5 * level + Number(rgb[1]) * (1 - level));
  const b = Math.round(20.5 * level + Number(rgb[2]) * (1 - level));
  return rgbToHex(r, g, b);
}

/**
 * @description 变浅颜色值
 * @param  color 颜色值字符串
 * @param  level 加深的程度，限0-1之间
 * @returns  返回处理后的颜色值
 */
export function getLightColor(color: string, level: number) {
  const reg = /^#?[0-9A-Fa-f]{6}$/;
  if (!reg.test(color)) {
    Message.warning("输入错误的hex颜色值");
    return null;
  }
  const rgb = hexToRgb(color);
  if (rgb === null) {
    Message.warning("hexToRgb失败");
    return null;
  }
  // 注意：必须传数字给 rgbToHex，若用 String() 包裹后 toString(16) 会失效，生成无效 hex
  const r = Math.round(255 * level + parseInt(rgb[0]) * (1 - level));
  const g = Math.round(255 * level + parseInt(rgb[1]) * (1 - level));
  const b = Math.round(255 * level + parseInt(rgb[2]) * (1 - level));
  return rgbToHex(r, g, b);
}
