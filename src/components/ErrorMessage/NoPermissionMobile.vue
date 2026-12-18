<template>
  <div class="not-container">
    <div class="not-detail">
      <h2>无权限</h2>
      <h4>当前账号暂无移动端菜单权限，请联系系统管理员</h4>
      <van-button type="primary" @click="reload">重新加载</van-button>
    </div>
  </div>
</template>

<script setup lang="ts">
/** 重新加载页面以重新拉取菜单权限 */
const reload = () => {
  window.location.reload();
};
</script>

<style scoped lang="scss">
@use "./index-mobile.scss";
</style>
