import * as vue from "vue";
import ElementPlus from "element-plus";
import * as Icons from "@element-plus/icons-vue";
import { router } from "@/routers";
import { useTabsStore } from "@/stores/modules/tabs";
import { useUserStore } from "@/stores/modules/user";
import * as vueRouter from "vue-router";
import pinia from "@/stores";
/*

const libs = {
  vue,
  'element-plus':ElementPlus,
  '@element-plus/icons-vue':Icons,
  '@/routers':router,
  '@/stores/modules/tabs':useTabsStore,
  '@/stores/modules/user':useUserStore,
  'vue-router': vueRouter,
  '@/stores':pinia,
};
window.___openloom__import__ = function(lib, name){
  if(Object.prototype.toString.call(libs[lib]) !== '[object Module]' && name === '*'){
    return libs[lib]
  }
  return (libs[lib] || {})[name]
};
*/
