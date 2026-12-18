//开始获取浏览器指纹
import FingerprintJS from "@fingerprintjs/fingerprintjs";

const fpPromise = await FingerprintJS.load();
const result = await fpPromise.get();
const { fonts, languages, audio, ...components } = result.components;
//高熵值的指纹可以增加设备的识别率，但却会导致设备指纹频繁变化，实际上我们不需要那么精确的区分浏览器，真正期望区分的是设备
const extendedComponents = {
  ...components,
  foo: { value: "whatever" }
};
//最终计算出的指纹
export const fingerprintId = FingerprintJS.hashComponents(extendedComponents as any);
