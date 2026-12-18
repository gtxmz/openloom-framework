import { defineStore } from "pinia";
import type { DeptState } from "@/stores/interface";
import { deptApi } from "@/api/modules/platform/dept";
import mittBus from "@/utils/mittBus";
import piniaPersistConfig from "@/stores/helper/persist";

export const useDeptStore = defineStore("openloom-dept", {
  state: (): DeptState => ({
    simpleDeptList: []
  }),
  getters: {
    getSimpleDeptList: state => state.simpleDeptList
  },
  actions: {
    setSimpleDeptList(list: SimpleTreeType[]) {
      this.simpleDeptList = list;
    },
    loadSimpleDeptList(compId?: string) {
      deptApi()
        .getSimpleTree(compId)
        .then(res => {
          this.setSimpleDeptList(res.data);
          mittBus.emit("deptStoreChange");
        });
    }
  },
  persist: piniaPersistConfig("dept")
});
