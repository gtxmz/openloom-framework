/**
 * v-auth
 * 按钮权限指令
 */
import { useAuthStore } from "@/stores/modules/auth";
import type { Directive, DirectiveBinding } from "vue";

const checkPermission = (el: HTMLElement, binding: DirectiveBinding) => {
  const { value } = binding;
  const authStore = useAuthStore();
  const btnList = authStore.authButtonList ?? [];
  let hasPermission = false;
  if (value instanceof Array && value.length) {
    hasPermission = authStore.isSuperAdmin || value.every(item => btnList.includes(item));
  } else {
    hasPermission = btnList.includes(value) || authStore.isSuperAdmin;
  }
  if (!hasPermission) {
    el.style.display = "none";
  } else {
    el.style.display = "";
  }
};

const auth: Directive = {
  mounted(el: HTMLElement, binding: DirectiveBinding) {
    checkPermission(el, binding);
  },
  updated(el: HTMLElement, binding: DirectiveBinding) {
    checkPermission(el, binding);
  }
};

export default auth;
