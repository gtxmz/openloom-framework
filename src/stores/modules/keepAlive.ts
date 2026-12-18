import { defineStore } from "pinia";
import type { KeepAliveState } from "@/stores/interface";
import piniaPersistConfig from "@/stores/helper/persist";

export const useKeepAliveStore = defineStore("openloom-keepAlive", {
  state: (): KeepAliveState => ({
    keepAliveName: []
  }),
  actions: {
    // Add KeepAliveName
    async addKeepAliveName(name: string) {
      !this.keepAliveName.includes(name) && this.keepAliveName.push(name);
    },
    // Remove KeepAliveName
    async removeKeepAliveName(name: string) {
      this.keepAliveName = this.keepAliveName.filter((item: string) => item !== name);
    },
    // Set KeepAliveName
    async setKeepAliveName(keepAliveName: string[] = []) {
      this.keepAliveName = keepAliveName;
    }
  },
  persist: piniaPersistConfig("keepAlive")
});
