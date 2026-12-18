<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :pagination="true"
      :request-api="logApi().getLoginLog"
      :default-sort="{ prop: 'time', order: 'descending' }"
    />
  </div>
</template>
<script lang="tsx" setup>
import { logApi } from "@/api/modules/platform/log";
import ProTable from "@/components/ProTable/index.vue";
import { reactive, ref } from "vue";
import { ColumnProps } from "@/components/ProTable/interface";

const columns = reactive<ColumnProps<LoginLog>[]>([
  { type: "index", label: "序号", width: 60 },
  {
    prop: "userName",
    label: "用户",
    minWidth: 200,
    search: {
      el: "input"
    }
  },
  { prop: "ip", label: "IP", minWidth: 200, search: { el: "input" } },
  { prop: "addr", label: "地址", width: 200 },
  { prop: "browser", label: "浏览器标识", width: 250, search: { el: "input" } },
  {
    prop: "loginMethod",
    label: "登录方式",
    minWidth: 200,
    search: { el: "select" },
    enum: [
      { label: "账号密码登录", value: "PWD" },
      { label: "普通单点登录", value: "SSO" },
      { label: "域控单点登录", value: "AD_SSO" },
      { label: "企业微信单点登录", value: "WORK_WX_SSO" },
      { label: "帆软报表单点登录", value: "REPORT_SSO" },
      { label: "模拟登录", value: "SIMULATE" },
      { label: "受限待办免登", value: "RESTRICTED" },
      { label: "登出", value: "LOGOUT" }
    ]
  },
  {
    prop: "loginEvent",
    label: "事件类型",
    minWidth: 150,
    search: { el: "select" },
    enum: [
      { label: "登录成功", value: "LOGIN_SUCCESS" },
      { label: "登录失败", value: "LOGIN_FAILED" },
      { label: "账号锁定", value: "LOGIN_LOCK" },
      { label: "账号解锁", value: "LOGIN_UNLOCK" },
      { label: "退出登录", value: "LOGIN_OUT" }
    ]
  },
  { prop: "time", label: "时间", minWidth: 160, sortable: true, changeSortable: true }
]);
</script>
<style lang="scss" scoped></style>
