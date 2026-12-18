import type { PersistenceOptions } from "pinia-plugin-persistedstate";
import { PERSIST_PREFIX } from "@/config";

/**
 * @description pinia 持久化参数配置
 * @param {String} key 存储到持久化的 name
 * @return persist
 * */
const piniaPersistConfig = (key: string): PersistenceOptions => {
  const persist: PersistenceOptions = {
    // getter 延迟取前缀：store 模块在 install（应用 PERSIST_PREFIX 覆盖）之前求值
    get key() {
      return PERSIST_PREFIX + key;
    },
    storage: localStorage
    // storage: sessionStorage,
  };
  return persist;
};

export default piniaPersistConfig;
