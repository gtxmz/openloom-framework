import JSEncrypt from "jsencrypt";
import { isBoolean } from "@/utils/is";
// 密钥对生成 http://web.chacuo.net/netrsakeypair
//RSA公钥，与服务端私钥为一对，与下方的私钥不是一对
const RSA_PUBLIC_KEY: string = `
  MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC79/8Kafh206zZOqxl2zNbpKBl
  g6TGlgfE/VtI4F7tGo/kKLUlNgvAJ893A2c71BdOCS6hXKoYwZbGIVabrIB1TWKN
  fE0YtLCKMAMmP/PKO68Iz2uEBstNG1ynmkXAF7M63juFKfkr/KlRE0iwOhr3Qj2z
  Ois1JxarPohWG2jWEwIDAQAB`;
//RSA私钥，与服务端公钥是一对，与本文中公钥不是一对
const RSA_PRIVATE_KEY: string = `
  MIICdwIBADANBgkqhkiG9w0BAQEFAASCAmEwggJdAgEAAoGBAN028E9MkKPkZqFu
  gtOCdYru4kogbHUZXlLfMMP6Tv5+kPcafP57BS+8xA44+InXxwIWXsNX3hBUyCiT
  qiRdKH7trzW7nArgu76OhT+6LBi7x2PgcN+x0Y0hUJzT54lUQhbDfZKtSJS+5xJA
  wZ3QNx/IyiyuBAt9rg0pTeHgrkJFAgMBAAECgYAFTYLXM8un0hrPtdl2/oKY0P8l
  rb9L007ah7UgjYiFOz14Xu8uHn7SVSESAjWbAEwp9aVR43JUS+P8bQXAF2eYD+oW
  gaEH0V69srtMEs7w5nReo+JZO8DTVNeNDx0MtAeL+wsc1svUFZkHNURDI/pShCNK
  zVn/fy47hl4BYPqmxQJBAPZCOQ5xBP4o3Y7doHrf1hopLLFZfF/2oOs0g7oAInsl
  EBUDRuAlNM+JGwxPtQyPcq5I/zeA4F4fR8MEzufTrCcCQQDl9xphTqMR5vOpSkgM
  x6nhIDyu2UiUKutJru9wk9Yh6bGvxCIZnhkkzCdkHRtnWQ1VhmbhcUStiMowwBJS
  ouWzAkEAqvrZ4LQKEmnPQ0WQCiBl6G4UMOL/3yU/H2+r0jYLutLF8sD+sdxDaaE5
  XXfuLdVfe7EFOsVJgzBWxAoPmpi2WwJBALVC3Xc/rYdp3DtfAoWYR43chBhpyiyH
  2+e7TJ4W2RzoABeD6ED6/eSkSpQ94SDH75uvEZ63UiPag0yDyK18GsMCQCZh2+bu
  6BVi9A6QsduLYiSI5fMcgCx5R+iO1EFxEKSzR+LcCn5fs9WCyv+ozacZjkkdEVc0
  Dbvu8kNF0eenW78=`;

// RSA加密
export function rsaEncrypt(txt: string) {
  const encrypt = new JSEncrypt();
  encrypt.setPublicKey(RSA_PUBLIC_KEY); // 设置公钥
  const result = encrypt.encrypt(txt); // 对数据进行加密
  return isBoolean(result) ? "" : result;
}

// RSA解密
export function rsaDecrypt(txt: string) {
  const encrypt = new JSEncrypt();
  encrypt.setPrivateKey(RSA_PRIVATE_KEY); // 设置私钥
  const result = encrypt.decrypt(txt); // 对数据进行解密
  return isBoolean(result) ? "" : result;
}
