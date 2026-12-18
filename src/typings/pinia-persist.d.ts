import type { StateTree } from "pinia";
import type { PersistenceOptions } from "pinia-plugin-persistedstate";

/**
 * 解决@/stores/modules下ts文件的报错：TS2769: No overload matches this call
 */
declare module "pinia" {
  interface DefineStoreOptionsBase<S extends StateTree, Store> {
    persist?: boolean | PersistenceOptions<S> | PersistenceOptions<S>[];
  }
}
