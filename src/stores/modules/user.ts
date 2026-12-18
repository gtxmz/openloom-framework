import { defineStore } from "pinia";
import type { UserState } from "@/stores/interface";
import piniaPersistConfig from "@/stores/helper/persist";

export const useUserStore = defineStore("openloom-user", {
  state: (): UserState => ({
    userInfo: {
      userName: "",
      name: "",
      avatar: ""
    }
  }),
  getters: {},
  actions: {
    // Set setUserInfo
    setUserInfo(userInfo: UserInfo) {
      this.userInfo = userInfo;
    },
    getUserInfo() {
      return this.userInfo;
    }
  },
  persist: piniaPersistConfig("user")
});
