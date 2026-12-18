import { reactive } from "vue";
import { deepClone } from "@/utils/dataUtil";

export function useResettableReactive<T extends object>(
  value: T,
  del: boolean = true, //重置时是否删除新增的属性，默认删除
  clone: Function = deepClone
): [T, Function] {
  const state = reactive(clone(value)) as T;
  const reset = () => {
    if (del) {
      Object.keys(state).forEach(key => delete state[key]);
    }
    Object.assign(state, clone(value));
  };
  return [state, reset] as const;
}
