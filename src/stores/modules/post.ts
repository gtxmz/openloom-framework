import { defineStore } from "pinia";
import type { PostState } from "@/stores/interface";
import { postApi } from "@/api/modules/platform/post";
import mittBus from "@/utils/mittBus";
import piniaPersistConfig from "@/stores/helper/persist";

export const usePostStore = defineStore("openloom-post", {
  state: (): PostState => ({
    simplePostList: []
  }),
  getters: {
    getSimplePostList: state => state.simplePostList
  },
  actions: {
    setSimplePostList(list: SimpleTreeType[]) {
      this.simplePostList = list;
    },
    loadSimplePostList(compId?: string) {
      postApi()
        .getSimpleTree(compId)
        .then(res => {
          this.setSimplePostList(res.data);
          mittBus.emit("postStoreChange");
        });
    }
  },
  persist: piniaPersistConfig("post")
});
